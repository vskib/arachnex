-- ARACHNEX 0031: the developer can pin one announcement to the top of
-- everyone's bell. Needs 0020. Safe to run more than once.
--
-- A pinned announcement doesn't expire with the others. Pinning is an update,
-- so it doesn't send a push.

alter table public.announcements add column if not exists pinned_at timestamptz;

create or replace function public.set_announcement_pin(p_id uuid, p_pinned boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_developer();
  -- Serialise, so two pins at once can't both stick.
  perform pg_advisory_xact_lock(hashtext('arachnex-announcement-pin'));
  if coalesce(p_pinned, false) then
    if not exists (select 1 from public.announcements where id = p_id) then
      raise exception 'That announcement no longer exists' using errcode = 'AX422';
    end if;
    update public.announcements set pinned_at = null where pinned_at is not null and id <> p_id;
    update public.announcements set pinned_at = now() where id = p_id;
  else
    update public.announcements set pinned_at = null where id = p_id;
  end if;
end;
$$;

revoke all on function public.set_announcement_pin(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_announcement_pin(uuid, boolean) to authenticated;
