-- ARACHNEX 0017: public app ratings
--
-- Each account has at most one rating. The public landing-page view exposes
-- only a masked username, rating and timestamp; it never exposes user ids.

create table public.app_ratings (
  user_id    uuid primary key references public.profiles (id) on delete cascade,
  rating     smallint not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint app_ratings_rating_valid check (rating between 1 and 5)
);

create trigger app_ratings_touch_updated_at
  before update on public.app_ratings
  for each row execute function private.touch_updated_at();

alter table public.app_ratings enable row level security;

revoke all on public.app_ratings from anon, authenticated;
grant select (user_id, rating, created_at, updated_at) on public.app_ratings to authenticated;
grant insert (user_id, rating) on public.app_ratings to authenticated;
grant update (rating) on public.app_ratings to authenticated;

create policy app_ratings_select_own on public.app_ratings
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy app_ratings_insert_own on public.app_ratings
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy app_ratings_update_own on public.app_ratings
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create view public.app_ratings_public
with (security_invoker=false) as
select
  substring(p.username from 1 for 1)
    || repeat('*', greatest(char_length(p.username) - 2, 1))
    || substring(p.username from char_length(p.username) for 1) as masked_username,
  r.rating,
  r.updated_at
from public.app_ratings r
join public.profiles p on p.id = r.user_id;

revoke all on public.app_ratings_public from anon, authenticated;
grant select on public.app_ratings_public to anon, authenticated;
