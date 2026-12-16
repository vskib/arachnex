-- ARACHNEX 0019: written feedback with app ratings
--
-- Optional text saved with each person's rating. Only its author and the
-- developer (0020, list_app_feedback) can read it; the public landing-page
-- view never selects it.
--
-- Leaving p_feedback out (or null) keeps what was saved, so a star tap, or an
-- older app that doesn't know about feedback, never erases it. '' clears it.

alter table public.app_ratings add column if not exists feedback text;
alter table public.app_ratings drop constraint if exists app_ratings_feedback_length;
alter table public.app_ratings add constraint app_ratings_feedback_length
  check (feedback is null or char_length(feedback) between 1 and 500);

grant select (feedback) on public.app_ratings to authenticated;

drop function if exists public.save_app_rating(integer);

create or replace function public.save_app_rating(p_rating integer, p_feedback text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid      uuid := auth.uid();
  v_feedback text := nullif(btrim(coalesce(p_feedback, '')), '');
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = 'AX401';
  end if;

  if p_rating is null or p_rating not between 1 and 5 then
    raise exception 'Choose a rating from 1 to 5' using errcode = 'AX422';
  end if;

  if char_length(v_feedback) > 500 then
    raise exception 'Keep feedback to 500 characters' using errcode = 'AX422';
  end if;

  insert into public.app_ratings (user_id, rating, feedback)
  values (v_uid, p_rating, v_feedback)
  on conflict (user_id) do update
    set rating = excluded.rating,
        feedback = case when p_feedback is null then public.app_ratings.feedback else excluded.feedback end;
end;
$$;

revoke all on function public.save_app_rating(integer, text) from public, anon, authenticated;
grant execute on function public.save_app_rating(integer, text) to authenticated;
