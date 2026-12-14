-- ARACHNEX 0018: app-rating write RPC
--
-- PostgREST upserts can require the caller to have a RLS-visible row for the
-- update side.  Keep the ownership check and insert-or-update atomic in a
-- SECURITY DEFINER function, and derive the user exclusively from auth.uid().

create or replace function public.save_app_rating(p_rating integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'AX401';
  end if;

  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Choose a rating from 1 to 5' using errcode = 'AX422';
  end if;

  insert into public.app_ratings (user_id, rating)
  values (v_uid, p_rating)
  on conflict (user_id) do update
    set rating = excluded.rating;
end;
$$;

revoke all on function public.save_app_rating(integer) from public, anon, authenticated;
grant execute on function public.save_app_rating(integer) to authenticated;
