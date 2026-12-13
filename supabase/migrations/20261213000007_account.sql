-- ARACHNEX 0007: notification settings, profile photos, account deletion

-- ---------------------------------------------------------------------------
-- user_settings: private to each user. (Not on profiles, which fellow
-- circle members can read.) SOS alerts deliberately have no off switch.
-- ---------------------------------------------------------------------------
create table public.user_settings (
  user_id               uuid primary key references public.profiles (id) on delete cascade,
  notify_members        boolean not null default true,
  notify_check_ins      boolean not null default true,
  notify_sharing        boolean not null default false,
  notifications_seen_at timestamptz,
  updated_at            timestamptz not null default now()
);
create trigger user_settings_touch_updated_at
  before update on public.user_settings
  for each row execute function private.touch_updated_at();

revoke all on public.user_settings from anon, authenticated;
grant select on public.user_settings to authenticated;
grant insert (user_id, notify_members, notify_check_ins, notify_sharing, notifications_seen_at),
      update (user_id, notify_members, notify_check_ins, notify_sharing, notifications_seen_at)
  on public.user_settings to authenticated;
alter table public.user_settings enable row level security;
create policy user_settings_own on public.user_settings
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- Profile photos: public-read bucket with unguessable file names
-- ({user id}/{random uuid}.jpg). No policy allows listing other people's
-- files; a photo's address is only learned from a profile you may read.
-- ---------------------------------------------------------------------------
do $$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'Supabase Storage not present; skipping the avatars bucket';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('avatars', 'avatars', true, 524288, array['image/jpeg'])
  on conflict (id) do update
    set public = excluded.public,
        file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  create policy arx_avatars_select_own on storage.objects
    for select to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
  create policy arx_avatars_insert_own on storage.objects
    for insert to authenticated
    with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
  create policy arx_avatars_delete_own on storage.objects
    for delete to authenticated
    using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
end;
$$;

-- ---------------------------------------------------------------------------
-- delete_account: permanent, in one transaction.
--   * a circle you own passes to its longest-standing admin, else its
--     longest-standing member; if you're alone in it, it is deleted
--   * your activity entries, and entries naming you, are deleted
--   * everything else (profile, memberships, consent, locations, alerts,
--     invitations, settings, sessions) goes with the auth user by cascade
-- The username must be retyped so it can't be triggered by a stray call.
-- ---------------------------------------------------------------------------
alter table public.activity_logs drop constraint activity_logs_event_type_valid;
alter table public.activity_logs add constraint activity_logs_event_type_valid check (event_type in (
  'circle_created', 'member_joined', 'member_left', 'member_removed', 'owner_changed',
  'sharing_enabled', 'sharing_paused', 'sharing_stopped', 'check_in',
  'sos_created', 'sos_acknowledged', 'sos_resolved', 'sos_cancelled'
));

create or replace function public.delete_account(p_confirm_username text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid       uuid := private.require_uid();
  v_name      text;
  v_circle    uuid;
  v_role      text;
  v_successor uuid;
begin
  select username into v_name from public.profiles where id = v_uid for update;
  if v_name is null then
    raise exception 'Account not found' using errcode = 'AX404';
  end if;
  if lower(btrim(coalesce(p_confirm_username, ''))) <> v_name then
    raise exception 'That doesn''t match your username' using errcode = 'AX422';
  end if;

  -- Before the new entries below, which must survive.
  delete from public.activity_logs
   where actor_id = v_uid
      or metadata ->> 'user_id' = v_uid::text
      or metadata ->> 'alert_id' in (select id::text from public.sos_alerts where created_by = v_uid);

  for v_circle, v_role in
    select circle_id, role from public.circle_members
     where user_id = v_uid and status = 'active' order by circle_id
  loop
    if v_role = 'owner' then
      -- Lock the roster so the successor can't leave at the same moment.
      perform 1 from public.circle_members where circle_id = v_circle order by id for update;
      v_successor := null;
      select user_id into v_successor from public.circle_members
       where circle_id = v_circle and status = 'active' and user_id <> v_uid
       order by (role = 'admin') desc, joined_at, id
       limit 1;
      if v_successor is null then
        delete from public.circles where id = v_circle;
        continue;
      end if;
      update public.circle_members set status = 'left', role = 'member'
       where circle_id = v_circle and user_id = v_uid;
      update public.circle_members set role = 'owner'
       where circle_id = v_circle and user_id = v_successor;
      insert into public.activity_logs (circle_id, event_type, metadata)
      values (v_circle, 'owner_changed',
              jsonb_build_object('user_id', v_successor, 'display_name', private.display_name_of(v_successor)));
    end if;
    insert into public.activity_logs (circle_id, event_type, metadata)
    values (v_circle, 'member_left', jsonb_build_object('account_deleted', true));
  end loop;

  delete from auth.users where id = v_uid;
end;
$$;
revoke all on function public.delete_account(text) from public, anon;
grant execute on function public.delete_account(text) to authenticated;
