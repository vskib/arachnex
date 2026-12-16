-- ARACHNEX 0023: eight more borders to choose from. Needs 0008.
-- Safe to run more than once.

alter table public.profiles drop constraint if exists profiles_avatar_frame_valid;
alter table public.profiles add constraint profiles_avatar_frame_valid check (
  avatar_frame in (
    'plain', 'web', 'suit', 'midnight', 'burst', 'sense', 'legs', 'glitch',
    'dew', 'widow', 'eyes', 'cocoon', 'orb', 'venom', 'signal', 'halftone'
  )
);
