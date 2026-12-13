-- ARACHNEX 0010: a short code for every invitation, next to its link.
-- Safe to run more than once.
--
-- The code is a second key to the same invitation, so expiry, uses and
-- cancelling apply to both. Like the link, only its SHA-256 is stored and it
-- is returned once. 8 characters are 40 random bits: easy to type, and too
-- many to guess through the API, which needs a signed-in account and only
-- matches invitations that are still open. Invitations made before this have no code.

alter table public.circle_invitations add column if not exists code_hash bytea;
alter table public.circle_invitations drop constraint if exists circle_invitations_code_hash_len;
alter table public.circle_invitations add constraint circle_invitations_code_hash_len
  check (octet_length(code_hash) = 32);
create unique index if not exists circle_invitations_code_hash_key on public.circle_invitations (code_hash);

-- Crockford base32: no I, L, O or U, so a code can't be misread. The app
-- turns a typed O into 0 and I or L into 1.
create or replace function private.new_invitation_code()
returns text
language sql
volatile
set search_path = ''
as $$
  select string_agg(substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ', (get_byte(r.b, i) & 31) + 1, 1), '' order by i)
    from (select extensions.gen_random_bytes(8) as b) r, generate_series(0, 7) i
$$;
revoke all on function private.new_invitation_code() from public;

-- The functions below are those of 0004, now also accepting a code.
create or replace function private.hash_invitation_token(p_token text)
returns bytea
language plpgsql
immutable
set search_path = ''
as $$
begin
  -- Reject anything that isn't exactly a link token or a code before hashing.
  if p_token is null or p_token !~ '^([A-Za-z0-9_-]{43}|[0-9A-HJKMNP-TV-Z]{8})$' then
    raise exception 'Invitation not found' using errcode = 'AX404';
  end if;
  return extensions.digest(p_token, 'sha256');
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
   where private.hash_invitation_token(p_token) in (token_hash, code_hash);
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
   where private.hash_invitation_token(p_token) in (token_hash, code_hash)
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
