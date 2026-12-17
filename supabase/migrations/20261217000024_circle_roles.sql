-- ARACHNEX: the owner can promote and demote admins, and hand the circle over.
--
-- Both functions lock the whole roster before reading any roles, so two
-- changes to the same circle happen one after the other.

alter table public.activity_logs drop constraint if exists activity_logs_event_type_valid;
alter table public.activity_logs add constraint activity_logs_event_type_valid check (event_type in (
  'circle_created', 'member_joined', 'member_left', 'member_removed', 'owner_changed', 'member_role_changed',
  'sharing_enabled', 'sharing_paused', 'sharing_stopped', 'check_in',
  'sos_created', 'sos_acknowledged', 'sos_resolved', 'sos_cancelled',
  'thread_tied', 'thread_extended', 'thread_checking', 'thread_released',
  'place_added', 'place_removed'
));

create or replace function public.set_member_role(p_circle uuid, p_user uuid, p_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_actor  text;
  v_target text;
begin
  perform 1 from public.circle_members where circle_id = p_circle order by id for update;

  select role into v_actor from public.circle_members
   where circle_id = p_circle and user_id = v_uid and status = 'active';
  if v_actor is null then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  if v_actor <> 'owner' then
    raise exception 'Only the owner can change roles' using errcode = 'AX403';
  end if;
  if p_role is null or p_role not in ('admin', 'member') then
    raise exception 'Choose admin or member' using errcode = 'AX422';
  end if;

  select role into v_target from public.circle_members
   where circle_id = p_circle and user_id = p_user and status = 'active';
  if v_target is null then
    raise exception 'Member not found' using errcode = 'AX404';
  end if;
  if v_target = 'owner' then
    raise exception 'Make someone else the owner first' using errcode = 'AX409';
  end if;

  if v_target = p_role then
    return;
  end if;

  update public.circle_members set role = p_role
   where circle_id = p_circle and user_id = p_user;

  -- Also what tells other phones to reload the roster.
  insert into public.activity_logs (circle_id, actor_id, event_type, metadata)
  values (p_circle, v_uid, 'member_role_changed',
          jsonb_build_object('user_id', p_user, 'display_name', private.display_name_of(p_user), 'role', p_role));

  -- Members can't invite, so links they made as an admin stop working.
  if p_role = 'member' then
    update public.circle_invitations set status = 'revoked'
     where circle_id = p_circle and created_by = p_user and status = 'active';
  end if;
end;
$$;

create or replace function public.transfer_ownership(p_circle uuid, p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := private.require_uid();
  v_actor text;
begin
  perform 1 from public.circle_members where circle_id = p_circle order by id for update;

  select role into v_actor from public.circle_members
   where circle_id = p_circle and user_id = v_uid and status = 'active';
  if v_actor is null then
    raise exception 'Circle not found' using errcode = 'AX404';
  end if;
  if v_actor <> 'owner' then
    raise exception 'Only the owner can hand over the circle' using errcode = 'AX403';
  end if;
  if p_user = v_uid then
    raise exception 'You already own this circle' using errcode = 'AX409';
  end if;
  if not exists (select 1 from public.circle_members
                  where circle_id = p_circle and user_id = p_user and status = 'active') then
    raise exception 'Member not found' using errcode = 'AX404';
  end if;

  -- The same lock create_circle takes, so the count can't change under us.
  perform pg_advisory_xact_lock(hashtextextended('arachnex:create_circle:' || p_user::text, 0));
  if (select count(*) from public.circle_members
       where user_id = p_user and role = 'owner' and status = 'active') >= private.limits('circles_owned') then
    raise exception 'They already own the maximum number of circles' using errcode = 'AX429';
  end if;

  -- Old owner first: only one active owner may exist at any moment.
  update public.circle_members set role = 'admin' where circle_id = p_circle and user_id = v_uid;
  update public.circle_members set role = 'owner' where circle_id = p_circle and user_id = p_user;

  -- No actor, like the handover in delete_account.
  insert into public.activity_logs (circle_id, event_type, metadata)
  values (p_circle, 'owner_changed',
          jsonb_build_object('user_id', p_user, 'display_name', private.display_name_of(p_user)));
end;
$$;

revoke all on function
  public.set_member_role(uuid, uuid, text),
  public.transfer_ownership(uuid, uuid)
from public, anon;
grant execute on function
  public.set_member_role(uuid, uuid, text),
  public.transfer_ownership(uuid, uuid)
to authenticated;
