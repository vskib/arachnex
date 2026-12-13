-- ARACHNEX 0008: the border people choose for their circle on the map.
-- Safe to run more than once.
-- Existing policies already cover it: you can change only your own profile,
-- and only people you share a circle with can see it.

alter table public.profiles add column if not exists avatar_frame text not null default 'plain';

alter table public.profiles drop constraint if exists profiles_avatar_frame_valid;
alter table public.profiles add constraint profiles_avatar_frame_valid check (
  avatar_frame in ('plain', 'web', 'suit', 'midnight', 'burst', 'sense', 'legs', 'glitch')
);

grant update (avatar_frame) on public.profiles to authenticated;
