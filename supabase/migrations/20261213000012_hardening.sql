-- ARACHNEX 0012: security hardening. Safe to run more than once.
--
--   1. Realtime no longer broadcasts deletes
--   2. wrong invitation codes are counted, and guessing is cut off
--   3. someone who was removed can't come back on an older invitation
--   4. the circle, member and invitation limits hold under parallel requests
--   5. profile photos: only our own files, with our own names, and few of them

-- ---------------------------------------------------------------------------
-- 1. Realtime can't check RLS on a deleted row, so it sends every DELETE's
-- primary key to anyone listening. For member_locations that is (user_id,
-- circle_id): who is in which circle, and when they stopped sharing. The app
-- never needs deletes; what matters also writes an activity entry.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime set (publish = 'insert, update');
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 2. Invitation guessing. Only lookups that match nothing are counted, so
-- opening real invitations never uses up the allowance.
-- ---------------------------------------------------------------------------
create table if not exists private.invitation_misses (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  window_start timestamptz not null default now(),
  misses       integer not null default 0
);
revoke all on private.invitation_misses from public, anon, authenticated;
alter table private.invitation_misses enable row level security;

create or replace function private.limits(p_key text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case p_key
    when 'circles_owned' then 10
    when 'members_per_circle' then 50
    when 'active_invitations_per_circle' then 20
    when 'invitation_misses' then 10 -- per 15 minutes
    when 'avatar_files' then 10
  end
$$;

-- Parallel guesses by one person wait for each other here, so they can't all
-- read the count before any of them has raised it.
create or replace function private.assert_may_look_up_invitation(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('arachnex:invitation_lookup:' || p_user::text, 0));
  if exists (select 1 from private.invitation_misses
              where user_id = p_user
                and window_start > now() - interval '15 minutes'
                and misses >= private.limits('invitation_misses')) then
    raise exception 'Too many wrong codes. Wait 15 minutes and try again' using errcode = 'AX429';
  end if;
end;
$$;

-- Counts a miss and returns the "not found" answer. Raising an error would
-- roll the count back, so this sets the HTTP status instead: the API then
-- sends the same 404 and {code, message} as a raised AX404, and commits.
create or replace function private.invitation_miss(p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.invitation_misses as m (user_id, misses) values (p_user, 1)
  on conflict (user_id) do update set
    misses = case when m.window_start > now() - interval '15 minutes' then m.misses + 1 else 1 end,
    window_start = case when m.window_start > now() - interval '15 minutes' then m.window_start else now() end;
  perform set_config('response.status', '404', true);
  return jsonb_build_object('code', 'AX404', 'message', 'Invitation not found', 'details', null, 'hint', null);
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. When someone was removed, so older invitations can be refused.
-- ---------------------------------------------------------------------------
alter table public.circle_members add column if not exists removed_at timestamptz;
update public.circle_members set removed_at = now() where status = 'removed' and removed_at is null;

create or replace function private.stamp_member_removal()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.removed_at := case when new.status = 'removed' then now() end;
  return new;
end;
$$;

drop trigger if exists circle_members_stamp_removal on public.circle_members;
create trigger circle_members_stamp_removal
  before update of status on public.circle_members
  for each row when (old.status is distinct from new.status)
  execute function private.stamp_member_removal();

-- Reads as cancelled, which for this person it is.
create or replace function private.assert_not_removed_since(p_inv public.circle_invitations, p_user uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.circle_members
              where circle_id = p_inv.circle_id and user_id = p_user
                and status = 'removed' and removed_at > p_inv.created_at) then
    raise exception 'Invitation revoked' using errcode = 'AX411';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- 4. Held while a circle's members or invitations are counted and added to.
-- ---------------------------------------------------------------------------
create or replace function private.lock_circle_limits(p_circle uuid)
returns void
language sql
volatile
set search_path = ''
as $$ select pg_advisory_xact_lock(hashtextextended('arachnex:circle_limits:' || p_circle::text, 0)) $$;

-- The functions below are those of 0004 and 0010 with these checks added.
create or replace function public.create_circle(p_name text, p_description text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_name   text := btrim(coalesce(p_name, ''));
  v_desc   text := nullif(btrim(coalesce(p_description, '')), '');
  v_circle uuid;
begin
  if char_length(v_name) not between 1 and 60 then
    raise exception 'Circle name must be 1–60 characters' using errcode = 'AX422';
  end if;
  if v_desc is not null and char_length(v_desc) > 280 then
    raise exception 'Description must be at most 280 characters' using errcode = 'AX422';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('arachnex:create_circle:' || v_uid::text, 0));
  if (select count(*) from public.circle_members
       where user_id = v_uid and role = 'owner' and status = 'active') >= private.limits('circles_owned') then
    raise exception 'You own the maximum number of circles' using errcode = 'AX429';
  end if;

  insert into public.circles (name, description, created_by)
  values (v_name, v_desc, v_uid)
  returning id into v_circle;

  insert into public.circle_members (circle_id, user_id, role, status)
  values (v_circle, v_uid, 'owner', 'active');

  -- Consent row exists from the start, switched OFF.
  insert into public.location_shares (circle_id, user_id, enabled)
  values (v_circle, v_uid, false);

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_circle, v_uid, 'circle_created', jsonb_build_object('name', v_name));

  return v_circle;
end;
$$;

create or replace function public.create_invitation(
  p_circle uuid,
  p_expires_in_hours integer default 168,
  p_max_uses integer default 1
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := private.require_uid();
  v_token   text;
  v_code    text;
  v_id      uuid;
  v_expires timestamptz;
begin
  if not private.is_circle_admin(p_circle) then
    raise exception 'Only the circle owner or an admin can invite people' using errcode = 'AX403';
  end if;
  if p_expires_in_hours is null or p_expires_in_hours not between 1 and 720 then
    raise exception 'Expiry must be between 1 hour and 30 days' using errcode = 'AX422';
  end if;
  if p_max_uses is null or p_max_uses not between 1 and 50 then
    raise exception 'Uses must be between 1 and 50' using errcode = 'AX422';
  end if;
  perform private.lock_circle_limits(p_circle);
  if (select count(*) from public.circle_invitations
       where circle_id = p_circle and status = 'active' and expires_at > now())
     >= private.limits('active_invitations_per_circle') then
    raise exception 'Too many open invitations; revoke some first' using errcode = 'AX429';
  end if;

  v_token := private.new_invitation_token();
  v_code := private.new_invitation_code();
  v_expires := now() + make_interval(hours => p_expires_in_hours);

  insert into public.circle_invitations (circle_id, created_by, token_hash, code_hash, expires_at, max_uses)
  values (p_circle, v_uid, private.hash_invitation_token(v_token), private.hash_invitation_token(v_code),
          v_expires, p_max_uses)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'token', v_token, 'code', v_code,
                            'expires_at', v_expires, 'max_uses', p_max_uses);
end;
$$;

-- Volatile now: it may record a miss, which a read-only transaction can't.
create or replace function public.preview_invitation(p_token text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_hash bytea := private.hash_invitation_token(p_token);
  v_inv public.circle_invitations;
  v_circle public.circles;
  v_inviter public.profiles;
begin
  perform private.assert_may_look_up_invitation(v_uid);
  select * into v_inv from public.circle_invitations where v_hash in (token_hash, code_hash);
  if v_inv.id is null then
    return private.invitation_miss(v_uid);
  end if;
  -- Someone already in the circle re-opening an old link just sees that.
  if not private.is_active_member(v_inv.circle_id, v_uid) then
    perform private.assert_invitation_usable(v_inv);
    perform private.assert_not_removed_since(v_inv, v_uid);
  end if;

  select * into v_circle from public.circles where id = v_inv.circle_id;
  select * into v_inviter from public.profiles where id = v_inv.created_by;

  return jsonb_build_object(
    'circle_id', v_circle.id,
    'circle_name', v_circle.name,
    'inviter_display_name', v_inviter.display_name,
    'inviter_username', v_inviter.username,
    'member_count', (select count(*) from public.circle_members
                      where circle_id = v_circle.id and status = 'active'),
    'expires_at', v_inv.expires_at,
    'already_member', private.is_active_member(v_circle.id, v_uid)
  );
end;
$$;

create or replace function public.accept_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_hash   bytea := private.hash_invitation_token(p_token);
  v_inv    public.circle_invitations;
  v_member public.circle_members;
begin
  perform private.assert_may_look_up_invitation(v_uid);
  select * into v_inv from public.circle_invitations
   where v_hash in (token_hash, code_hash)
   for update;
  if v_inv.id is null then
    return private.invitation_miss(v_uid);
  end if;

  -- Two different invitations to one circle don't share a row lock.
  perform private.lock_circle_limits(v_inv.circle_id);
  select * into v_member from public.circle_members
   where circle_id = v_inv.circle_id and user_id = v_uid
   for update;

  -- Already in: succeed without consuming a use, whatever the link's state.
  if v_member.id is not null and v_member.status = 'active' then
    return jsonb_build_object('circle_id', v_inv.circle_id, 'already_member', true);
  end if;

  perform private.assert_invitation_usable(v_inv);
  perform private.assert_not_removed_since(v_inv, v_uid);

  if (select count(*) from public.circle_members
       where circle_id = v_inv.circle_id and status = 'active') >= private.limits('members_per_circle') then
    raise exception 'This circle is full' using errcode = 'AX429';
  end if;

  if v_member.id is not null then
    -- Rejoining after leaving or removal: fresh membership as a plain member.
    update public.circle_members
       set status = 'active', role = 'member', joined_at = now()
     where id = v_member.id;
  else
    insert into public.circle_members (circle_id, user_id, role, status)
    values (v_inv.circle_id, v_uid, 'member', 'active');
  end if;

  -- Joining never turns sharing on, and old consent never carries over.
  insert into public.location_shares (circle_id, user_id, enabled)
  values (v_inv.circle_id, v_uid, false)
  on conflict (user_id, circle_id)
  do update set enabled = false, started_at = null, paused_at = null;
  delete from public.member_locations where circle_id = v_inv.circle_id and user_id = v_uid;

  update public.circle_invitations
     set uses = uses + 1,
         status = case when uses + 1 >= max_uses then 'exhausted' else status end
   where id = v_inv.id;

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (v_inv.circle_id, v_uid, 'member_joined',
          jsonb_build_object('display_name', private.display_name_of(v_uid),
                             'invited_by', v_inv.created_by));

  return jsonb_build_object('circle_id', v_inv.circle_id, 'already_member', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- 5. Profile photos. avatar_url took any https address, so a member could
-- point it at their own server and see who opens the circle, and from where.
-- It must now be a file in that person's own folder. The app also checks the
-- host, which the database doesn't know.
-- ---------------------------------------------------------------------------
create or replace function private.is_avatar_path(p_path text, p_user uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    p_path ~ ('^' || p_user::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'), false)
$$;

-- The app only ever stored addresses of this form; anything else came from elsewhere.
update public.profiles set avatar_url = null
 where avatar_url is not null
   and not (avatar_url ~ '^https://[^/?#@]+/storage/v1/object/public/avatars/'
            and private.is_avatar_path(split_part(avatar_url, '/object/public/avatars/', 2), id));
alter table public.profiles drop constraint if exists profiles_avatar_own_file;
alter table public.profiles add constraint profiles_avatar_own_file check (
  avatar_url is null
  or (avatar_url ~ '^https://[^/?#@]+/storage/v1/object/public/avatars/'
      and private.is_avatar_path(split_part(avatar_url, '/object/public/avatars/', 2), id))
);

do $$
begin
  if to_regclass('storage.objects') is null then
    raise notice 'Supabase Storage not present; skipping the avatars policy';
    return;
  end if;

  -- Security definer: a policy can't query the table it protects.
  create or replace function private.my_avatar_count()
  returns integer
  language sql
  stable
  security definer
  set search_path = ''
  as $f$
    select count(*)::int from storage.objects
     where bucket_id = 'avatars' and name like (select auth.uid())::text || '/%'
  $f$;
  revoke all on function private.my_avatar_count() from public;
  grant execute on function private.my_avatar_count() to authenticated;

  drop policy if exists arx_avatars_insert_own on storage.objects;
  create policy arx_avatars_insert_own on storage.objects
    for insert to authenticated
    with check (
      bucket_id = 'avatars'
      and private.is_avatar_path(name, (select auth.uid()))
      and private.my_avatar_count() < private.limits('avatar_files')
    );
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges. Functions replaced above keep theirs. Policies and CHECKs run
-- as the caller, so the two helpers they use need a grant.
-- ---------------------------------------------------------------------------
revoke all on function
  private.assert_may_look_up_invitation(uuid),
  private.invitation_miss(uuid),
  private.stamp_member_removal(),
  private.assert_not_removed_since(public.circle_invitations, uuid),
  private.lock_circle_limits(uuid),
  private.is_avatar_path(text, uuid)
from public;
grant execute on function private.is_avatar_path(text, uuid), private.limits(text) to authenticated;
