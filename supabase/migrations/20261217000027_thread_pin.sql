-- ARACHNEX 0027: a PIN to let go of a late safety thread.
-- Safe to run more than once. Needs 0011 and 0015.
--
-- "I'm safe" is worth nothing if whoever took the phone can tap it. Someone
-- who has set a PIN needs it, once their thread has snapped, to let go of it
-- or to add time (which would un-snap it). Everything else that would take
-- the thread with it (leaving the circle, deleting the circle or the account)
-- is refused until they have let go.
--
-- Not changed: threads that aren't late yet, people with no PIN, whoever is
-- checking on them confirming they're safe (also the way out of a forgotten
-- PIN), an admin removing them, and letting go on arrival at a saved place.

create table if not exists private.thread_pins (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  pin_hash        text not null,
  failed_attempts int  not null default 0,
  locked_until    timestamptz
);
revoke all on private.thread_pins from public, anon, authenticated;

create or replace function private.has_snapped_thread(p_user uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (select 1 from public.safety_threads where created_by = p_user and due_at <= now())
$$;
revoke all on function private.has_snapped_thread(uuid) from public;

-- Checks a PIN (or, for a forgotten one, the account password) and counts
-- wrong tries. Returns null if right, otherwise how many tries are left.
--
-- A wrong answer must be RETURNED to the client, never raised: an exception
-- rolls back the transaction, and the count with it.
create or replace function private.try_thread_secret(p_user uuid, p_pin text, p_password text default null)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row   private.thread_pins;
  v_hash  text;
  v_right boolean;
  v_fails int;
begin
  select * into v_row from private.thread_pins where user_id = p_user for update;
  if v_row.locked_until > now() then
    raise exception 'Too many wrong tries. Try again in % minutes',
      ceil(extract(epoch from v_row.locked_until - now()) / 60)::int using errcode = 'AX429';
  end if;

  if p_password is not null then
    select encrypted_password into v_hash from auth.users where id = p_user;
    v_right := coalesce(v_hash <> '' and extensions.crypt(p_password, v_hash) = v_hash, false);
  else
    v_right := coalesce(extensions.crypt(p_pin, v_row.pin_hash) = v_row.pin_hash, false);
  end if;

  if v_right then
    update private.thread_pins set failed_attempts = 0, locked_until = null where user_id = p_user;
    return null;
  end if;

  -- A lock that has run out starts the count again.
  v_fails := case when v_row.locked_until is null then v_row.failed_attempts else 0 end + 1;
  update private.thread_pins
     set failed_attempts = v_fails,
         locked_until = case when v_fails >= 5 then now() + interval '15 minutes' end
   where user_id = p_user;
  return greatest(5 - v_fails, 0);
end;
$$;
revoke all on function private.try_thread_secret(uuid, text, text) from public;

-- ---------------------------------------------------------------------------
-- The lock itself. On the row, so it doesn't matter which function, trigger
-- or cascade is trying to remove or postpone the thread.
-- ---------------------------------------------------------------------------
create or replace function private.guard_snapped_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.due_at <= now()
     and old.created_by = auth.uid()
     and coalesce(current_setting('arachnex.thread_unlocked', true), '') not in (old.id::text, 'arrival')
     and exists (select 1 from private.thread_pins where user_id = old.created_by) then
    raise exception 'Your safety thread is late. Let go of it with your PIN first' using errcode = 'AX423';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;
revoke all on function private.guard_snapped_thread() from public;

drop trigger if exists safety_threads_guard_delete on public.safety_threads;
create trigger safety_threads_guard_delete
  before delete on public.safety_threads
  for each row execute function private.guard_snapped_thread();
drop trigger if exists safety_threads_guard_extend on public.safety_threads;
create trigger safety_threads_guard_extend
  before update of due_at on public.safety_threads
  for each row execute function private.guard_snapped_thread();

-- ---------------------------------------------------------------------------
-- Setting, changing and removing the PIN. p_new null removes it. Once there
-- is one, changing it takes the current PIN or the account password.
-- ---------------------------------------------------------------------------
create or replace function public.has_thread_pin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.thread_pins where user_id = auth.uid())
$$;

create or replace function public.set_thread_pin(
  p_new text, p_current text default null, p_password text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid  uuid := private.require_uid();
  v_left int;
begin
  if p_new is not null and p_new !~ '^[0-9]{4,6}$' then
    raise exception 'Use 4 to 6 numbers for your PIN' using errcode = 'AX422';
  end if;
  if private.has_snapped_thread(v_uid) then
    raise exception 'Your safety thread is late. You can change your PIN after you’ve let go of it' using errcode = 'AX409';
  end if;

  if exists (select 1 from private.thread_pins where user_id = v_uid) then
    if p_current is null and p_password is null then
      raise exception 'Enter your current PIN' using errcode = 'AX422';
    end if;
    v_left := private.try_thread_secret(v_uid, p_current, p_password);
    if v_left is not null then
      return jsonb_build_object('ok', false, 'tries_left', v_left);
    end if;
  end if;

  if p_new is null then
    delete from private.thread_pins where user_id = v_uid;
  else
    insert into private.thread_pins (user_id, pin_hash)
    values (v_uid, extensions.crypt(p_new, extensions.gen_salt('bf')))
    on conflict (user_id) do update
      set pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = null;
  end if;
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- release_thread and extend_thread: as in 0011, plus the PIN. Replaced, not
-- overloaded; p_pin has a default, so an app that doesn't send it still
-- reaches them (and is told a PIN is needed, if one is).
-- ---------------------------------------------------------------------------
drop function if exists public.release_thread(uuid);
create or replace function public.release_thread(p_thread uuid, p_pin text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_thread public.safety_threads;
  v_left   int;
begin
  select * into v_thread from public.safety_threads where id = p_thread for update;
  if v_thread.id is null or not private.is_active_member(v_thread.circle_id, v_uid) then
    raise exception 'Thread not found' using errcode = 'AX404';
  end if;
  if v_thread.created_by <> v_uid
     and (v_thread.due_at > now() or v_thread.checking_by is distinct from v_uid) then
    raise exception 'Only the person checking on them can do this' using errcode = 'AX403';
  end if;

  if v_thread.created_by = v_uid and v_thread.due_at <= now() and p_pin is not null
     and exists (select 1 from private.thread_pins where user_id = v_uid) then
    v_left := private.try_thread_secret(v_uid, p_pin);
    if v_left is not null then
      return jsonb_build_object('ok', false, 'tries_left', v_left);
    end if;
    perform set_config('arachnex.thread_unlocked', p_thread::text, true);
  end if;

  delete from public.safety_threads where id = p_thread;
  perform set_config('arachnex.thread_unlocked', '', true);
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_thread.circle_id, v_uid, 'thread_released',
          jsonb_build_object('user_id', v_thread.created_by,
                             'display_name', private.display_name_of(v_thread.created_by),
                             'late', v_thread.due_at <= now()));
  return jsonb_build_object('ok', true);
end;
$$;

drop function if exists public.extend_thread(uuid, int);
create or replace function public.extend_thread(p_thread uuid, p_minutes int, p_pin text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_thread public.safety_threads;
  v_due    timestamptz;
  v_left   int;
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

  if v_thread.due_at <= now() and p_pin is not null
     and exists (select 1 from private.thread_pins where user_id = v_uid) then
    v_left := private.try_thread_secret(v_uid, p_pin);
    if v_left is not null then
      return jsonb_build_object('ok', false, 'tries_left', v_left);
    end if;
    perform set_config('arachnex.thread_unlocked', p_thread::text, true);
  end if;

  update public.safety_threads set due_at = v_due, checking_by = null where id = p_thread;
  perform set_config('arachnex.thread_unlocked', '', true);
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_thread.circle_id, v_uid, 'thread_extended', jsonb_build_object('due_at', v_due));
  return jsonb_build_object('ok', true);
end;
$$;

-- ---------------------------------------------------------------------------
-- Letting go on arrival: as in 0015. It happens while saving the owner's own
-- location, so it has to be let through the lock, or a late thread would stop
-- their location from saving at all.
-- ---------------------------------------------------------------------------
create or replace function private.release_thread_on_arrival()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_thread public.safety_threads;
begin
  if coalesce(new.speed_mps, 0) > 8.4 then
    return null;
  end if;

  perform set_config('arachnex.thread_unlocked', 'arrival', true);
  delete from public.safety_threads t
   using public.places p
   where t.circle_id = new.circle_id and t.created_by = new.user_id and p.id = t.place_id
     and new.recorded_at >= t.created_at
     and exists (select 1 from public.location_shares s
                  where s.circle_id = new.circle_id and s.user_id = new.user_id and s.enabled)
     and private.is_inside_place(new.location, new.accuracy_m, p)
  returning t.* into v_thread;
  perform set_config('arachnex.thread_unlocked', '', true);

  if v_thread.id is not null then
    insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
    values (v_thread.circle_id, v_thread.created_by, 'thread_released',
            jsonb_build_object('user_id', v_thread.created_by,
                               'display_name', private.display_name_of(v_thread.created_by),
                               'late', v_thread.due_at <= now(),
                               'auto', true));
  end if;
  return null;
end;
$$;

revoke all on function
  public.has_thread_pin(), public.set_thread_pin(text, text, text),
  public.release_thread(uuid, text), public.extend_thread(uuid, int, text)
from public, anon;
grant execute on function
  public.has_thread_pin(), public.set_thread_pin(text, text, text),
  public.release_thread(uuid, text), public.extend_thread(uuid, int, text)
to authenticated;
