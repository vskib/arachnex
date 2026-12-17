-- ARACHNEX 0028: the safety thread PIN also covers a thread with ride details
-- (a plate number or photos), before it's late as well as after.
-- Safe to run more than once. Needs 0026 and 0027.
--
-- For someone with a PIN, such a thread needs it to be let go of or extended,
-- and its ride details become add-only: otherwise whoever has the phone could
-- remove the plate first and then let go. People without a PIN see no change.

create or replace function private.thread_needs_pin(p_thread uuid, p_owner uuid, p_due timestamptz)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.thread_pins where user_id = p_owner)
     and (p_due <= now() or exists (select 1 from public.thread_rides where thread_id = p_thread))
$$;
revoke all on function private.thread_needs_pin(uuid, uuid, timestamptz) from public;
-- The storage policy below runs as the person deleting.
grant execute on function private.thread_needs_pin(uuid, uuid, timestamptz) to authenticated;

create or replace function private.guard_snapped_thread()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.created_by = auth.uid()
     and coalesce(current_setting('arachnex.thread_unlocked', true), '') not in (old.id::text, 'arrival')
     and private.thread_needs_pin(old.id, old.created_by, old.due_at) then
    raise exception 'Let go of your safety thread with your PIN first' using errcode = 'AX423';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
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
  if exists (select 1 from public.safety_threads t
              where t.created_by = v_uid and private.thread_needs_pin(t.id, t.created_by, t.due_at)) then
    raise exception 'You can change your PIN after you’ve let go of your safety thread' using errcode = 'AX409';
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

drop function if exists private.has_snapped_thread(uuid);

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

  if v_thread.created_by = v_uid and p_pin is not null
     and private.thread_needs_pin(p_thread, v_uid, v_thread.due_at) then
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

  if p_pin is not null and private.thread_needs_pin(p_thread, v_uid, v_thread.due_at) then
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

create or replace function public.set_thread_ride(
  p_thread uuid, p_plate text default null, p_photos text[] default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_thread public.safety_threads;
  v_old    public.thread_rides;
  v_plate  text;
  v_photos text[];
begin
  select * into v_thread from public.safety_threads
   where id = p_thread and created_by = v_uid for update;
  if v_thread.id is null or not private.is_active_member(v_thread.circle_id, v_uid) then
    raise exception 'That thread has already been let go' using errcode = 'AX404';
  end if;

  select * into v_old from public.thread_rides where thread_id = p_thread;
  v_plate := case when p_plate is null then v_old.plate
                  else nullif(upper(btrim(p_plate)), '') end;
  v_photos := coalesce(p_photos, v_old.photos, '{}');

  if char_length(v_plate) > 20 then
    raise exception 'Keep the plate number to 20 characters' using errcode = 'AX422';
  end if;
  if cardinality(v_photos) > 3 then
    raise exception 'You can add up to 3 photos' using errcode = 'AX422';
  end if;
  if exists (
    select 1 from unnest(v_photos) as p
     where p is null
        or p !~ ('^' || v_uid::text || '/' || p_thread::text
                 || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
  ) then
    raise exception 'That photo doesn''t belong to this thread' using errcode = 'AX422';
  end if;

  if (v_thread.due_at <= now() or private.thread_needs_pin(p_thread, v_uid, v_thread.due_at))
     and ((v_old.plate is not null and v_plate is distinct from v_old.plate)
          or not (v_photos @> coalesce(v_old.photos, '{}'))) then
    raise exception 'Your circle may need these, so you can add to them but not change or remove them'
      using errcode = 'AX409';
  end if;

  if v_plate is null and cardinality(v_photos) = 0 then
    delete from public.thread_rides where thread_id = p_thread;
  else
    insert into public.thread_rides (thread_id, plate, photos)
    values (p_thread, v_plate, v_photos)
    on conflict (thread_id) do update
      set plate = excluded.plate, photos = excluded.photos, updated_at = now();
  end if;
end;
$$;

do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'Supabase Storage not present; skipping the ride-photos policy';
    return;
  end if;

  drop policy if exists arx_rides_delete_own on storage.objects;
  create policy arx_rides_delete_own on storage.objects
    for delete to authenticated
    using (
      bucket_id = 'ride-photos'
      and (storage.foldername(name))[1] = (select auth.uid())::text
      and not exists (select 1 from public.safety_threads t
                       where t.id::text = (storage.foldername(name))[2]
                         and (t.due_at <= now() or private.thread_needs_pin(t.id, t.created_by, t.due_at)))
    );
end;
$$;
