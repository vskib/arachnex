-- ARACHNEX 0022: "running late" on a meet-up. Needs 0021. Safe to run more than once.

alter table public.meetup_responses add column if not exists late_minutes smallint;
alter table public.meetup_responses drop constraint if exists meetup_responses_late_valid;
alter table public.meetup_responses add constraint meetup_responses_late_valid
  check (late_minutes is null or late_minutes in (15, 30, 60));

-- Arriving, or changing the answer, ends being late.
create or replace function private.clear_meetup_late()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'going' then
    new.late_minutes := null;
  end if;
  return new;
end;
$$;
drop trigger if exists meetup_responses_clear_late on public.meetup_responses;
create trigger meetup_responses_clear_late
  before insert or update on public.meetup_responses
  for each row execute function private.clear_meetup_late();

-- Only ever the caller's own answer. Null means on time again. updated_at is
-- left alone: it is when they said they're going, which arrivals count from.
create or replace function public.set_meetup_late(p_meetup uuid, p_minutes integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid    uuid := private.require_uid();
  v_meetup public.meetups;
begin
  select * into v_meetup from public.meetups where id = p_meetup and meet_at > now() - interval '3 hours';
  if v_meetup.id is null or not private.is_active_member(v_meetup.circle_id, v_uid) then
    raise exception 'That meet-up is over or was cancelled' using errcode = 'AX404';
  end if;
  if p_minutes is not null and p_minutes not in (15, 30, 60) then
    raise exception 'Choose 15 minutes, 30 minutes or an hour' using errcode = 'AX422';
  end if;
  update public.meetup_responses set late_minutes = p_minutes
   where meetup_id = p_meetup and user_id = v_uid and status = 'going';
  if not found then
    raise exception 'Say you’re going first' using errcode = 'AX409';
  end if;
end;
$$;

revoke all on function private.clear_meetup_late() from public;
revoke all on function public.set_meetup_late(uuid, integer) from public, anon, authenticated;
grant execute on function public.set_meetup_late(uuid, integer) to authenticated;
