-- ARACHNEX 0011: safety threads. Safe to run more than once.
--
-- Before heading out, you tie a thread to a circle with a time. You let go of
-- it when you arrive. If the time passes first, the thread has "snapped" and
-- the circle's apps say so. Nothing has to run at that moment: a thread that
-- is still here after due_at is a snapped one, so it works even if the
-- person's phone is dead.
--
--   * one thread per person per circle, at most 24 hours ahead
--   * never holds a location
--   * the row is deleted when the thread is let go, so an open thread is the
--     only kind there is; the activity feed keeps what happened
--
-- Every change also writes an activity entry, and clients refetch threads on
-- those, so this table doesn't need to be in the Realtime publication.

create table if not exists public.safety_threads (
  id          uuid primary key default gen_random_uuid(),
  circle_id   uuid not null references public.circles (id) on delete cascade,
  created_by  uuid not null references public.profiles (id) on delete cascade,
  note        text,
  created_at  timestamptz not null default now(),
  due_at      timestamptz not null,
  -- Who said they'd check on this person after it snapped.
  checking_by uuid references public.profiles (id) on delete set null,
  constraint safety_threads_one_per_person unique (circle_id, created_by),
  constraint safety_threads_note_length check (note is null or char_length(note) between 1 and 60),
  constraint safety_threads_due_after_start check (due_at > created_at)
);

revoke all on public.safety_threads from anon, authenticated;
grant select on public.safety_threads to authenticated;
alter table public.safety_threads enable row level security;
drop policy if exists safety_threads_select_member on public.safety_threads;
create policy safety_threads_select_member on public.safety_threads
  for select to authenticated
  using (private.is_circle_member(circle_id));

alter table public.activity_logs drop constraint if exists activity_logs_event_type_valid;
alter table public.activity_logs add constraint activity_logs_event_type_valid check (event_type in (
  'circle_created', 'member_joined', 'member_left', 'member_removed', 'owner_changed',
  'sharing_enabled', 'sharing_paused', 'sharing_stopped', 'check_in',
  'sos_created', 'sos_acknowledged', 'sos_resolved', 'sos_cancelled',
  'thread_tied', 'thread_extended', 'thread_checking', 'thread_released'
));

-- ---------------------------------------------------------------------------
-- tie_thread. Takes minutes rather than a time, so a phone with the wrong
-- clock still gets the deadline its owner meant.
-- ---------------------------------------------------------------------------
create or replace function public.tie_thread(p_circle uuid, p_minutes int, p_note text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_uid();
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_due  timestamptz;
  v_id   uuid;
begin
  if not private.is_active_member(p_circle, v_uid) then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  if p_minutes is null or p_minutes not between 5 and 1440 then
    raise exception 'Pick a time between 5 minutes and 24 hours from now' using errcode = 'AX422';
  end if;
  if char_length(v_note) > 60 then
    raise exception 'Keep the place to 60 characters' using errcode = 'AX422';
  end if;
  if not exists (select 1 from public.circle_members
                  where circle_id = p_circle and status = 'active' and user_id <> v_uid) then
    raise exception 'No one else is in this circle yet, so there is nobody to tell' using errcode = 'AX409';
  end if;

  v_due := now() + make_interval(mins => p_minutes);
  insert into public.safety_threads (circle_id, created_by, note, due_at)
  values (p_circle, v_uid, v_note, v_due)
  on conflict (circle_id, created_by) do nothing
  returning id into v_id;
  if v_id is null then
    raise exception 'You already have a thread tied to this circle' using errcode = 'AX409';
  end if;

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'thread_tied',
          jsonb_strip_nulls(jsonb_build_object('due_at', v_due, 'note', v_note)));
  return v_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- extend_thread: more time, before or after it snapped. Only the person who
-- tied it. Anyone who was checking is let off, since they've been heard from.
-- ---------------------------------------------------------------------------
create or replace function public.extend_thread(p_thread uuid, p_minutes int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_thread public.safety_threads;
  v_due    timestamptz;
begin
  select * into v_thread from public.safety_threads where id = p_thread and created_by = v_uid for update;
  if v_thread.id is null then
    raise exception 'Thread not found' using errcode = 'AX404';
  end if;
  if p_minutes is null or p_minutes not between 5 and 240 then
    raise exception 'Add between 5 minutes and 4 hours' using errcode = 'AX422';
  end if;
  v_due := greatest(v_thread.due_at, now()) + make_interval(mins => p_minutes);
  if v_due > now() + interval '24 hours' then
    raise exception 'A thread can be at most 24 hours long' using errcode = 'AX422';
  end if;

  update public.safety_threads set due_at = v_due, checking_by = null where id = p_thread;
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_thread.circle_id, v_uid, 'thread_extended', jsonb_build_object('due_at', v_due));
end;
$$;

-- ---------------------------------------------------------------------------
-- check_on_thread: "I'll check on them", once it has snapped. One person at a
-- time, so it's clear who is doing it; someone else can take over.
-- user_id lets delete_account() find entries that name the person.
-- ---------------------------------------------------------------------------
create or replace function public.check_on_thread(p_thread uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_thread public.safety_threads;
begin
  select * into v_thread from public.safety_threads where id = p_thread for update;
  if v_thread.id is null or not private.is_active_member(v_thread.circle_id, v_uid) then
    raise exception 'Thread not found' using errcode = 'AX404';
  end if;
  if v_thread.created_by = v_uid then
    raise exception 'This is your own thread' using errcode = 'AX409';
  end if;
  if v_thread.due_at > now() then
    raise exception 'They still have time left' using errcode = 'AX409';
  end if;
  if v_thread.checking_by = v_uid then
    return;
  end if;

  update public.safety_threads set checking_by = v_uid where id = p_thread;
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_thread.circle_id, v_uid, 'thread_checking',
          jsonb_build_object('user_id', v_thread.created_by,
                             'display_name', private.display_name_of(v_thread.created_by)));
end;
$$;

-- ---------------------------------------------------------------------------
-- release_thread: the person who tied it, any time. After it snaps, also
-- whoever is checking on them: the phone may be dead with its owner safe.
-- ---------------------------------------------------------------------------
create or replace function public.release_thread(p_thread uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_thread public.safety_threads;
begin
  select * into v_thread from public.safety_threads where id = p_thread for update;
  if v_thread.id is null or not private.is_active_member(v_thread.circle_id, v_uid) then
    raise exception 'Thread not found' using errcode = 'AX404';
  end if;
  if v_thread.created_by <> v_uid
     and (v_thread.due_at > now() or v_thread.checking_by is distinct from v_uid) then
    raise exception 'Only the person checking on them can do this' using errcode = 'AX403';
  end if;

  delete from public.safety_threads where id = p_thread;
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_thread.circle_id, v_uid, 'thread_released',
          jsonb_build_object('user_id', v_thread.created_by,
                             'display_name', private.display_name_of(v_thread.created_by),
                             'late', v_thread.due_at <= now()));
end;
$$;

-- Leaving, being removed or deleting the account takes the thread along, and
-- frees anyone this person was checking on.
create or replace function private.drop_member_threads()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.safety_threads where circle_id = new.circle_id and created_by = new.user_id;
  update public.safety_threads set checking_by = null
   where circle_id = new.circle_id and checking_by = new.user_id;
  return null;
end;
$$;
revoke all on function private.drop_member_threads() from public;

drop trigger if exists circle_members_drop_threads on public.circle_members;
create trigger circle_members_drop_threads
  after update of status on public.circle_members
  for each row when (new.status <> 'active')
  execute function private.drop_member_threads();

revoke all on function
  public.tie_thread(uuid, int, text),
  public.extend_thread(uuid, int),
  public.check_on_thread(uuid),
  public.release_thread(uuid)
from public, anon;
grant execute on function
  public.tie_thread(uuid, int, text),
  public.extend_thread(uuid, int),
  public.check_on_thread(uuid),
  public.release_thread(uuid)
to authenticated;
