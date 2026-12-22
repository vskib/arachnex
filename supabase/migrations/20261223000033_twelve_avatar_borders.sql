-- ARACHNEX 0033: add the twelve borders from the Brand New Day collection.
-- Safe to run more than once.

alter table public.profiles drop constraint if exists profiles_avatar_frame_valid;
alter table public.profiles add constraint profiles_avatar_frame_valid check (
  avatar_frame in (
    'plain', 'web', 'suit', 'midnight', 'burst', 'sense', 'legs', 'glitch',
    'dew', 'widow', 'eyes', 'cocoon', 'orb', 'venom', 'signal', 'halftone',
    'brand_new_day', 'anti_venom', 'mr_negative', 'jackpot', 'menace', 'overdrive',
    'screwball', 'spider_tracer', 'daily_bugle', 'freak', 'paper_doll', 'inner_demon'
  )
);
