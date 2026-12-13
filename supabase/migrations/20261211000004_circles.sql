-- ARACHNEX 0004: circles, invitations, membership and sharing consent
--
-- Every write in this phase is a SECURITY DEFINER function that:
--   * takes the caller from auth.uid(), never from an argument,
--   * re-checks membership/role itself (doesn't trust the UI),
--   * does all related writes in one transaction,
--   * fails with a stable error code the client maps to a message:
--       AX401 not signed in        AX403 not allowed
--       AX404 not found            AX409 conflicting state
--       AX410 invitation expired   AX411 invitation revoked
--       AX412 invitation used up   AX422 invalid input
--       AX429 limit reached

-- ---------------------------------------------------------------------------
-- Schema change: make "paused" distinguishable from "off"
--   on     = enabled
--   paused = not enabled and paused_at is set (last location kept, hidden)
--   off    = not enabled and paused_at is null (no location stored)
-- ---------------------------------------------------------------------------
alter table public.location_shares add column paused_at timestamptz;
alter table public.location_shares
  add constraint location_shares_paused_only_when_disabled check (not (enabled and paused_at is not null));

-- Limits (small private groups; tune here)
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
  end
$$;

-- ---------------------------------------------------------------------------
-- Internal helpers
-- ---------------------------------------------------------------------------
create or replace function private.require_uid()
returns uuid
language plpgsql
stable
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'AX401';
  end if;
  return v_uid;
end;
$$;

create or replace function private.display_name_of(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$ select display_name from public.profiles where id = p_user $$;

-- 32 random bytes -> 43-char base64url string (no padding).
create or replace function private.new_invitation_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select rtrim(translate(encode(extensions.gen_random_bytes(32), 'base64'), '+/', '-_'), '=')
$$;

create or replace function private.hash_invitation_token(p_token text)
returns bytea
language plpgsql
immutable
set search_path = ''
as $$
begin
  -- Reject anything that isn't the exact token shape before hashing.
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{43}$' then
    raise exception 'Invitation not found' using errcode = 'AX404';
  end if;
  return extensions.digest(p_token, 'sha256');
end;
$$;

-- Turns a member's sharing off, removes their stored location and revokes
-- invitations they created. Used when someone leaves or is removed.
create or replace function private.detach_member(p_circle uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.location_shares
     set enabled = false, started_at = null, paused_at = null
   where circle_id = p_circle and user_id = p_user;
  delete from public.member_locations where circle_id = p_circle and user_id = p_user;
  update public.circle_invitations
     set status = 'revoked'
   where circle_id = p_circle and created_by = p_user and status = 'active';
end;
$$;

-- Validates an invitation row (already fetched) and raises the right error.
create or replace function private.assert_invitation_usable(p_inv public.circle_invitations)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_inv.id is null then
    raise exception 'Invitation not found' using errcode = 'AX404';
  elsif p_inv.status = 'revoked' then
    raise exception 'Invitation revoked' using errcode = 'AX411';
  elsif p_inv.status = 'exhausted' or p_inv.uses >= p_inv.max_uses then
    raise exception 'Invitation already used' using errcode = 'AX412';
  elsif p_inv.expires_at <= now() then
    raise exception 'Invitation expired' using errcode = 'AX410';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- create_circle
-- ---------------------------------------------------------------------------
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

-- ---------------------------------------------------------------------------
-- create_invitation: returns the plain token exactly once
-- ---------------------------------------------------------------------------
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
  if (select count(*) from public.circle_invitations
       where circle_id = p_circle and status = 'active' and expires_at > now())
     >= private.limits('active_invitations_per_circle') then
    raise exception 'Too many open invitations; revoke some first' using errcode = 'AX429';
  end if;

  v_token := private.new_invitation_token();
  v_expires := now() + make_interval(hours => p_expires_in_hours);

  insert into public.circle_invitations (circle_id, created_by, token_hash, expires_at, max_uses)
  values (p_circle, v_uid, private.hash_invitation_token(v_token), v_expires, p_max_uses)
  returning id into v_id;

  return jsonb_build_object('id', v_id, 'token', v_token, 'expires_at', v_expires, 'max_uses', p_max_uses);
end;
$$;

-- ---------------------------------------------------------------------------
-- preview_invitation: what the invitee sees before accepting
-- ---------------------------------------------------------------------------
create or replace function public.preview_invitation(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := private.require_uid();
  v_inv public.circle_invitations;
  v_circle public.circles;
  v_inviter public.profiles;
begin
  select * into v_inv from public.circle_invitations
   where token_hash = private.hash_invitation_token(p_token);
  if v_inv.id is null then
    raise exception 'Invitation not found' using errcode = 'AX404';
  end if;
  -- Someone already in the circle re-opening an old link just sees that.
  if not private.is_active_member(v_inv.circle_id, v_uid) then
    perform private.assert_invitation_usable(v_inv);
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

-- ---------------------------------------------------------------------------
-- accept_invitation: atomic. The invitation row is locked FOR UPDATE, so
-- concurrent accepts of a single-use link serialize and only one succeeds.
-- ---------------------------------------------------------------------------
create or replace function public.accept_invitation(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_inv    public.circle_invitations;
  v_member public.circle_members;
begin
  select * into v_inv from public.circle_invitations
   where token_hash = private.hash_invitation_token(p_token)
   for update;
  if v_inv.id is null then
    raise exception 'Invitation not found' using errcode = 'AX404';
  end if;

  select * into v_member from public.circle_members
   where circle_id = v_inv.circle_id and user_id = v_uid
   for update;

  -- Already in: succeed without consuming a use, whatever the link's state.
  if v_member.id is not null and v_member.status = 'active' then
    return jsonb_build_object('circle_id', v_inv.circle_id, 'already_member', true);
  end if;

  perform private.assert_invitation_usable(v_inv);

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
-- revoke_invitation
-- ---------------------------------------------------------------------------
create or replace function public.revoke_invitation(p_invitation uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_circle uuid;
begin
  perform private.require_uid();
  select circle_id into v_circle from public.circle_invitations where id = p_invitation for update;
  -- Same error whether it doesn't exist or isn't yours to see.
  if v_circle is null or not private.is_circle_admin(v_circle) then
    raise exception 'Invitation not found' using errcode = 'AX404';
  end if;
  update public.circle_invitations set status = 'revoked'
   where id = p_invitation and status = 'active';
end;
$$;

-- ---------------------------------------------------------------------------
-- remove_member: owner removes admins/members; admin removes members
-- ---------------------------------------------------------------------------
create or replace function public.remove_member(p_circle uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_actor  text;
  v_target public.circle_members;
begin
  if p_user = v_uid then
    raise exception 'Use leave_circle to leave' using errcode = 'AX409';
  end if;

  select role into v_actor from public.circle_members
   where circle_id = p_circle and user_id = v_uid and status = 'active';
  if v_actor is null then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;

  select * into v_target from public.circle_members
   where circle_id = p_circle and user_id = p_user and status = 'active'
   for update;
  if v_target.id is null then
    raise exception 'Member not found' using errcode = 'AX404';
  end if;

  if not (
    (v_actor = 'owner' and v_target.role in ('admin', 'member'))
    or (v_actor = 'admin' and v_target.role = 'member')
  ) then
    raise exception 'You can''t remove this member' using errcode = 'AX403';
  end if;

  update public.circle_members set status = 'removed' where id = v_target.id;
  perform private.detach_member(p_circle, p_user);

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'member_removed',
          jsonb_build_object('user_id', p_user, 'display_name', private.display_name_of(p_user)));
end;
$$;

-- ---------------------------------------------------------------------------
-- leave_circle. An owner can leave only as the last member, which deletes
-- the circle (there is no ownership transfer yet).
-- ---------------------------------------------------------------------------
create or replace function public.leave_circle(p_circle uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_member public.circle_members;
begin
  select * into v_member from public.circle_members
   where circle_id = p_circle and user_id = v_uid and status = 'active'
   for update;
  if v_member.id is null then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;

  if v_member.role = 'owner' then
    if exists (select 1 from public.circle_members
                where circle_id = p_circle and status = 'active' and user_id <> v_uid) then
      raise exception 'Owners can''t leave while others are in the circle' using errcode = 'AX409';
    end if;
    delete from public.circles where id = p_circle;
    return jsonb_build_object('circle_deleted', true);
  end if;

  update public.circle_members set status = 'left' where id = v_member.id;
  perform private.detach_member(p_circle, v_uid);

  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'member_left', jsonb_build_object('display_name', private.display_name_of(v_uid)));

  return jsonb_build_object('circle_deleted', false);
end;
$$;

-- ---------------------------------------------------------------------------
-- set_location_sharing(circle, 'on' | 'paused' | 'off')
-- ---------------------------------------------------------------------------
create or replace function public.set_location_sharing(p_circle uuid, p_mode text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := private.require_uid();
  v_share public.location_shares;
  v_prev  text;
begin
  if p_mode is null or p_mode not in ('on', 'paused', 'off') then
    raise exception 'Mode must be on, paused or off' using errcode = 'AX422';
  end if;
  if not private.is_active_member(p_circle, v_uid) then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;

  insert into public.location_shares (circle_id, user_id, enabled)
  values (p_circle, v_uid, false)
  on conflict (user_id, circle_id) do nothing;

  select * into v_share from public.location_shares
   where circle_id = p_circle and user_id = v_uid
   for update;

  v_prev := case when v_share.enabled then 'on' when v_share.paused_at is not null then 'paused' else 'off' end;
  if v_prev = p_mode then
    return p_mode; -- idempotent, no duplicate activity
  end if;

  if p_mode = 'on' then
    update public.location_shares
       set enabled = true, started_at = now(), paused_at = null
     where id = v_share.id;
  elsif p_mode = 'paused' then
    if v_prev = 'off' then
      raise exception 'Sharing is off; turn it on before pausing' using errcode = 'AX409';
    end if;
    update public.location_shares
       set enabled = false, paused_at = now()
     where id = v_share.id;
  else
    update public.location_shares
       set enabled = false, started_at = null, paused_at = null
     where id = v_share.id;
    delete from public.member_locations where circle_id = p_circle and user_id = v_uid;
  end if;

  insert into public.activity_logs (circle_id, actor_id, event_type)
  values (p_circle, v_uid, case p_mode
    when 'on' then 'sharing_enabled'
    when 'paused' then 'sharing_paused'
    else 'sharing_stopped' end);

  return p_mode;
end;
$$;

-- ---------------------------------------------------------------------------
-- Privileges. Supabase grants EXECUTE on public functions to anon by
-- default, so revoke explicitly; only signed-in users may call these.
-- ---------------------------------------------------------------------------
revoke all on function
  public.create_circle(text, text),
  public.create_invitation(uuid, integer, integer),
  public.preview_invitation(text),
  public.accept_invitation(text),
  public.revoke_invitation(uuid),
  public.remove_member(uuid, uuid),
  public.leave_circle(uuid),
  public.set_location_sharing(uuid, text)
from public, anon;

grant execute on function
  public.create_circle(text, text),
  public.create_invitation(uuid, integer, integer),
  public.preview_invitation(text),
  public.accept_invitation(text),
  public.revoke_invitation(uuid),
  public.remove_member(uuid, uuid),
  public.leave_circle(uuid),
  public.set_location_sharing(uuid, text)
to authenticated;

revoke all on function
  private.limits(text), private.require_uid(), private.display_name_of(uuid),
  private.new_invitation_token(), private.hash_invitation_token(text),
  private.detach_member(uuid, uuid), private.assert_invitation_usable(public.circle_invitations)
from public;
-- These run inside the SECURITY DEFINER functions above (as the owner),
-- so the authenticated role needs no direct access to them.
