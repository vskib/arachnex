-- ARACHNEX 0026: ride details on a safety thread (plate number and photos).
-- Safe to run more than once. Needs 0011.
--
-- Optional. The circle sees them as soon as they're added, and only while the
-- thread exists: once it's let go (by hand, on arrival, or because the person
-- left the circle) the row is gone and nobody else can read the photos. The
-- files themselves can't be deleted from SQL; the owner's app removes them
-- through the Storage API.
--
-- While a thread is snapped, what was given can't be taken back or changed,
-- only added to: whoever has the phone then may not be its owner.
--
-- Nothing here goes into activity_logs (which outlives the thread) or into
-- push messages (which pass through other companies' servers).

create table if not exists public.thread_rides (
  thread_id  uuid primary key references public.safety_threads (id) on delete cascade,
  plate      text,
  photos     text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint thread_rides_plate_length check (plate is null or char_length(plate) between 1 and 20),
  constraint thread_rides_photo_count check (cardinality(photos) <= 3)
);

revoke all on public.thread_rides from anon, authenticated;
grant select on public.thread_rides to authenticated;
alter table public.thread_rides enable row level security;

-- safety_threads has its own policy (members of the thread's circle), and it
-- applies inside this subquery: if you can see the thread, you see its ride.
drop policy if exists thread_rides_select_member on public.thread_rides;
create policy thread_rides_select_member on public.thread_rides
  for select to authenticated
  using (exists (select 1 from public.safety_threads t where t.id = thread_id));

-- ---------------------------------------------------------------------------
-- set_thread_ride: null leaves a field as it is; '' or '{}' clears it. So a
-- photo that finishes uploading late can't undo a plate typed meanwhile.
-- ---------------------------------------------------------------------------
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

  if v_thread.due_at <= now()
     and ((v_old.plate is not null and v_plate is distinct from v_old.plate)
          or not (v_photos @> coalesce(v_old.photos, '{}'))) then
    raise exception 'Your thread has snapped, so your circle may need these. You can add to them, but not change or remove them'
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

revoke all on function public.set_thread_ride(uuid, text, text[]) from public, anon;
grant execute on function public.set_thread_ride(uuid, text, text[]) to authenticated;

-- ---------------------------------------------------------------------------
-- The photos: a private bucket, files at <owner>/<thread>/<uuid>.jpg
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Supabase Storage not present; skipping the ride-photos bucket';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('ride-photos', 'ride-photos', false, 2097152, array['image/jpeg'])
  on conflict (id) do update
    set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

  -- Security definer: a policy can't query the table it protects.
  create or replace function private.ride_photo_count(p_owner text, p_thread text)
  returns integer
  language sql
  stable
  security definer
  set search_path = ''
  as $f$
    select count(*)::int from storage.objects
     where bucket_id = 'ride-photos' and name like p_owner || '/' || p_thread || '/%'
  $f$;
  revoke all on function private.ride_photo_count(text, text) from public;
  grant execute on function private.ride_photo_count(text, text) to authenticated;

  -- Your own files (also what lets you list and clean them up), or files of a
  -- thread you can currently see. Ids are compared as text: a cast would
  -- throw on an unexpected name.
  drop policy if exists arx_rides_select on storage.objects;
  create policy arx_rides_select on storage.objects
    for select to authenticated
    using (
      bucket_id = 'ride-photos'
      and (
        (storage.foldername(name))[1] = (select auth.uid())::text
        or exists (select 1 from public.safety_threads t
                    where t.id::text = (storage.foldername(name))[2]
                      and t.created_by::text = (storage.foldername(name))[1])
      )
    );

  drop policy if exists arx_rides_insert_own on storage.objects;
  create policy arx_rides_insert_own on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'ride-photos'
      and name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
      and (storage.foldername(name))[1] = (select auth.uid())::text
      and exists (select 1 from public.safety_threads t
                   where t.id::text = (storage.foldername(name))[2]
                     and t.created_by = (select auth.uid()))
      -- 3 kept, and room for a few retries that uploaded but didn't register.
      and private.ride_photo_count((storage.foldername(name))[1], (storage.foldername(name))[2]) < 6
    );

  -- Yours to delete, except while the thread it belongs to is snapped.
  drop policy if exists arx_rides_delete_own on storage.objects;
  create policy arx_rides_delete_own on storage.objects
    for delete to authenticated
    using (
      bucket_id = 'ride-photos'
      and (storage.foldername(name))[1] = (select auth.uid())::text
      and not exists (select 1 from public.safety_threads t
                       where t.id::text = (storage.foldername(name))[2]
                         and t.due_at <= now())
    );
end;
$$;
