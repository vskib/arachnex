-- ARACHNEX RLS tests (pgTAP). Runs with `npx supabase test db` or
-- locally with `npm run test:db`. Everything is rolled back.
--
-- Cast:
--   alice  owner of Family
--   bob    member of Family, sharing ON, fresh location
--   erin   member of Family, sharing OFF (consent row exists), has a location row
--   dave   LEFT Family, sharing row still enabled, has a location row
--   frank  member of Family, sharing ON, but location is 25 h old (expired)
--   carol  outsider: owner of her own circle Outside, nothing in Family

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

-- ---------------------------------------------------------------------------
-- helpers
-- ---------------------------------------------------------------------------
create schema tests;
grant usage on schema tests to anon, authenticated;

create function tests.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;

-- Runs a statement as the current role and returns the number of rows it changed.
create function tests.affected(p_sql text) returns int language plpgsql as $$
declare n int;
begin
  execute p_sql;
  get diagnostics n = row_count;
  return n;
end $$;

create function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end $$;
grant execute on all functions in schema tests to anon, authenticated;

-- fixed ids
\set alice '''a0000000-0000-4000-8000-000000000001'''
\set bob   '''b0000000-0000-4000-8000-000000000002'''
\set carol '''c0000000-0000-4000-8000-000000000003'''
\set dave  '''d0000000-0000-4000-8000-000000000004'''
\set erin  '''e0000000-0000-4000-8000-000000000005'''
\set frank '''f0000000-0000-4000-8000-000000000006'''
\set family  '''11111111-1111-4111-8111-111111111111'''
\set outside '''22222222-2222-4222-8222-222222222222'''

-- ---------------------------------------------------------------------------
-- signup trigger
-- ---------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  (:alice, 'alice@example.test', '{"username":"alice","display_name":"Alice"}'),
  (:bob,   'bob@example.test',   '{"username":"bob","display_name":"Bob"}'),
  (:carol, 'carol@example.test', '{"username":"carol","display_name":"Carol"}'),
  (:dave,  'dave@example.test',  '{"username":"dave","display_name":"Dave"}'),
  (:erin,  'erin@example.test',  '{"username":"erin","display_name":"Erin"}'),
  (:frank, 'frank@example.test', '{"username":"Frank_9","display_name":"  Frank  "}');

select is((select count(*)::int from public.profiles), 6, 'signup trigger creates one profile per user');
select is((select username from public.profiles where id = :frank), 'frank_9', 'username is lowercased at signup');
select is((select display_name from public.profiles where id = :frank), 'Frank', 'display name is trimmed at signup');

select throws_ok(
  $$ insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'x@example.test', '{"username":"alice","display_name":"Dup"}') $$,
  '23505', null, 'duplicate username fails the whole signup');
select throws_ok(
  $$ insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'y@example.test', '{"username":"no spaces!","display_name":"Bad"}') $$,
  '23514', null, 'invalid username fails the whole signup');
select throws_ok(
  $$ insert into auth.users (id, email, raw_user_meta_data) values (gen_random_uuid(), 'z@example.test', '{}') $$,
  '23514', null, 'signup without a username is rejected');

-- ---------------------------------------------------------------------------
-- fixture data (as postgres, bypassing RLS)
-- ---------------------------------------------------------------------------
insert into public.circles (id, name, created_by) values
  (:family, 'Family', :alice),
  (:outside, 'Outside', :carol);

insert into public.circle_members (circle_id, user_id, role, status) values
  (:family, :alice, 'owner', 'active'),
  (:family, :bob,   'member', 'active'),
  (:family, :erin,  'member', 'active'),
  (:family, :dave,  'member', 'left'),
  (:family, :frank, 'member', 'active'),
  (:outside, :carol, 'owner', 'active');

insert into public.location_shares (circle_id, user_id, enabled, started_at) values
  (:family, :bob,   true,  now()),
  (:family, :erin,  false, null),
  (:family, :dave,  true,  now()),
  (:family, :frank, true,  now());

insert into public.member_locations (circle_id, user_id, location, accuracy_m, recorded_at, received_at) values
  (:family, :bob,   'SRID=4326;POINT(121.0244 14.5547)', 12, now(), now()),
  (:family, :erin,  'SRID=4326;POINT(121.0300 14.5600)', 20, now(), now()),
  (:family, :dave,  'SRID=4326;POINT(121.0400 14.5700)', 15, now(), now()),
  (:family, :frank, 'SRID=4326;POINT(121.0500 14.5800)', 10, now() - interval '25 hours', now() - interval '25 hours');

insert into public.circle_invitations (circle_id, created_by, token_hash, expires_at) values
  (:family, :alice, extensions.digest('test-token', 'sha256'), now() + interval '7 days');

insert into public.activity_logs (circle_id, actor_id, event_type) values
  (:family, :alice, 'circle_created'),
  (:outside, :carol, 'circle_created');

insert into public.sos_alerts (circle_id, created_by, latitude, longitude, location_received_at) values
  (:family, :bob, 14.5547, 121.0244, now());

-- ---------------------------------------------------------------------------
-- integrity constraints
-- ---------------------------------------------------------------------------
select throws_ok(
  format($$ insert into public.circle_members (circle_id, user_id, role) values (%L, %L, 'owner') $$, :family, :carol),
  '23505', null, 'a circle cannot have two active owners');
select throws_ok(
  format($$ insert into public.location_shares (circle_id, user_id, enabled, started_at) values (%L, %L, true, now()) $$, :family, :carol),
  '23503', null, 'sharing consent requires a membership row');
select throws_ok(
  format($$ insert into public.member_locations (circle_id, user_id, location, recorded_at) values (%L, %L, 'SRID=4326;POINT(0 0)', now()) $$, :outside, :bob),
  '23503', null, 'a location requires a membership row');
select throws_ok(
  format($$ update public.circle_invitations set uses = 2 where circle_id = %L $$, :family),
  '23514', null, 'invitation uses cannot exceed max_uses');
select throws_ok(
  format($$ insert into public.circle_invitations (circle_id, created_by, token_hash, expires_at) values (%L, %L, 'short'::bytea, now() + interval '1 day') $$, :family, :alice),
  '23514', null, 'token_hash must be a 32-byte SHA-256');
select throws_ok(
  format($$ insert into public.circle_invitations (circle_id, created_by, token_hash, expires_at) values (%L, %L, extensions.digest('x','sha256'), now() + interval '31 days') $$, :family, :alice),
  '23514', null, 'invitations cannot last more than 30 days');
select throws_ok(
  format($$ insert into public.sos_alerts (circle_id, created_by, latitude) values (%L, %L, 10) $$, :family, :bob),
  '23514', null, 'SOS coordinates must be both set or both null');
select throws_ok(
  format($$ insert into public.member_locations (circle_id, user_id, location, heading, recorded_at) values (%L, %L, 'SRID=4326;POINT(0 0)', 400, now()) on conflict (user_id, circle_id) do update set heading = 400 $$, :family, :bob),
  '23514', null, 'heading must be within 0–360');
select throws_ok(
  format($$ insert into public.location_shares (circle_id, user_id, enabled) values (%L, %L, true) on conflict (user_id, circle_id) do update set enabled = true, started_at = null $$, :family, :erin),
  '23514', null, 'enabled sharing must record when it started');

-- ---------------------------------------------------------------------------
-- anon: nothing at all
-- ---------------------------------------------------------------------------
select tests.as_anon();
select throws_ok($$ select * from public.profiles $$, '42501', null, 'anon cannot read profiles');
select throws_ok($$ select * from public.circles $$, '42501', null, 'anon cannot read circles');
select throws_ok($$ select * from public.member_locations $$, '42501', null, 'anon cannot read locations');
select throws_ok($$ select private.is_circle_member(gen_random_uuid()) $$, '42501', null, 'anon cannot use private helpers');
reset role;

-- ---------------------------------------------------------------------------
-- carol: outsider to Family
-- ---------------------------------------------------------------------------
select tests.as_user(:carol);
select results_eq($$ select id from public.profiles $$, array[:carol::uuid], 'outsider sees only her own profile (no directory)');
select results_eq($$ select name from public.circles $$, array['Outside'], 'outsider sees only her own circle');
select is_empty(format($$ select 1 from public.circles where id = %L $$, :family), 'outsider cannot read Family even by id');
select is_empty(format($$ select 1 from public.circle_members where circle_id = %L $$, :family), 'outsider cannot list Family members');
select is_empty(format($$ select 1 from public.member_locations where circle_id = %L $$, :family), 'outsider sees no Family locations');
select is_empty(format($$ select 1 from public.location_shares where circle_id = %L $$, :family), 'outsider sees no Family sharing status');
select is_empty(format($$ select 1 from public.activity_logs where circle_id = %L $$, :family), 'outsider sees no Family activity');
select is_empty(format($$ select 1 from public.sos_alerts where circle_id = %L $$, :family), 'outsider sees no Family SOS alerts');
select is_empty(format($$ select 1 from public.circle_invitations where circle_id = %L $$, :family), 'outsider sees no Family invitations');
select throws_ok(
  format($$ insert into public.circle_members (circle_id, user_id) values (%L, %L) $$, :family, :carol),
  '42501', null, 'outsider cannot add herself to Family by guessing its id');
select throws_ok(
  $$ insert into public.circles (name) values ('Sneaky') $$,
  '42501', null, 'circles cannot be created by direct insert (function only)');
select is(
  tests.affected(format($q$update public.circles set name = 'Pwned' where id = %L$q$, :family)),
  0, 'outsider cannot rename Family');
select throws_ok(
  format($$ select private.is_active_member(%L, %L) $$, :family, :bob),
  '42501', null, 'is_active_member (arbitrary user) is not callable by clients');
reset role;

-- ---------------------------------------------------------------------------
-- alice: owner of Family
-- ---------------------------------------------------------------------------
select tests.as_user(:alice);
select set_eq(
  $$ select username from public.profiles $$,
  array['alice', 'bob', 'erin', 'frank_9'],
  'owner sees profiles of active co-members only (not dave who left, not carol)');
select set_eq(
  format($$ select user_id from public.member_locations where circle_id = %L $$, :family),
  array[:bob::uuid],
  'owner sees only consented, active, fresh locations (bob)');
select is(
  (select round(extensions.st_y(location::extensions.geometry)::numeric, 4) from public.member_locations where user_id = :bob),
  14.5547, 'location coordinates round-trip through PostGIS');
select set_eq(
  format($$ select user_id from public.circle_members where circle_id = %L $$, :family),
  array[:alice::uuid, :bob::uuid, :erin::uuid, :frank::uuid],
  'owner sees the active roster');
select is((select count(*)::int from public.circle_invitations), 1, 'owner sees Family invitations');
select throws_ok($$ select token_hash from public.circle_invitations $$, '42501', null, 'token hashes are never readable by clients');
select is(
  tests.affected(format($q$update public.circles set name = 'The Family' where id = %L$q$, :family)),
  1, 'owner can rename the circle');
select throws_ok(
  format($$ update public.circles set created_by = %L where id = %L $$, :carol, :family),
  '42501', null, 'circle creator cannot be changed by clients');
select is(
  tests.affected(format($q$update public.profiles set display_name = 'Alice A.' where id = %L$q$, :alice)),
  1, 'user can update her own display name');
select is(
  tests.affected(format($q$update public.profiles set display_name = 'Hacked' where id = %L$q$, :bob)),
  0, 'user cannot update someone else''s profile');
select throws_ok(
  format($$ update public.profiles set id = %L where id = %L $$, :carol, :alice),
  '42501', null, 'profile id cannot be changed');
select throws_ok(
  format($$ insert into public.member_locations (circle_id, user_id, location, recorded_at) values (%L, %L, 'SRID=4326;POINT(0 0)', now()) $$, :family, :alice),
  '42501', null, 'locations cannot be written directly (function only)');
select throws_ok(
  format($$ update public.location_shares set enabled = true where user_id = %L $$, :erin),
  '42501', null, 'nobody can flip another member''s sharing consent');
select throws_ok(
  format($$ delete from public.circle_members where user_id = %L $$, :bob),
  '42501', null, 'members cannot be removed by direct delete (function only)');
select throws_ok(
  $$ insert into public.activity_logs (circle_id, event_type) values ('11111111-1111-4111-8111-111111111111', 'check_in') $$,
  '42501', null, 'activity cannot be forged by direct insert');
reset role;

-- ---------------------------------------------------------------------------
-- bob: regular member
-- ---------------------------------------------------------------------------
select tests.as_user(:bob);
select is_empty($$ select 1 from public.circle_invitations $$, 'plain members cannot see invitations');
select is(
  tests.affected(format($q$update public.circles set name = 'Bob''s' where id = %L$q$, :family)),
  0, 'plain members cannot rename the circle');
select is(
  (select count(*)::int from public.location_shares where circle_id = :family),
  4, 'members can see everyone''s sharing status in their circle');
select is((select count(*)::int from public.sos_alerts), 1, 'members see their circle''s SOS alerts');
select is((select count(*)::int from public.activity_logs), 1, 'members see their circle''s activity only');
reset role;

-- ---------------------------------------------------------------------------
-- erin: sharing OFF — sees herself, others don't see her
-- ---------------------------------------------------------------------------
select tests.as_user(:erin);
select set_eq(
  $$ select user_id from public.member_locations $$,
  array[:bob::uuid, :erin::uuid],
  'non-sharing member still sees her own stored location and bob''s');
reset role;

-- ---------------------------------------------------------------------------
-- dave: left the circle — loses all access, and his location is hidden
-- ---------------------------------------------------------------------------
select tests.as_user(:dave);
select is_empty($$ select 1 from public.circles $$, 'former member cannot see the circle');
select set_eq(
  $$ select user_id from public.member_locations $$,
  array[:dave::uuid],
  'former member sees only his own row, not bob''s');
select results_eq(
  $$ select status from public.circle_members $$,
  array['left'],
  'former member can see his own membership status only');
select results_eq($$ select id from public.profiles $$, array[:dave::uuid], 'former member no longer sees co-member profiles');
reset role;

-- ---------------------------------------------------------------------------
-- frank: expired location hidden even from himself
-- ---------------------------------------------------------------------------
select tests.as_user(:frank);
select is_empty(
  format($$ select 1 from public.member_locations where user_id = %L $$, :frank),
  'locations past the 24 h retention window are hidden');
reset role;

-- ---------------------------------------------------------------------------
-- realtime private channels
-- ---------------------------------------------------------------------------
insert into realtime.messages (topic, extension, payload) values
  ('circle:11111111-1111-4111-8111-111111111111:locations', 'broadcast', '{}'),
  ('circle:22222222-2222-4222-8222-222222222222:alerts', 'broadcast', '{}');

select tests.as_user(:bob);
select set_config('realtime.topic', 'circle:11111111-1111-4111-8111-111111111111:locations', true);
select isnt_empty($$ select 1 from realtime.messages $$, 'member can join his circle''s private channel');
select set_config('realtime.topic', 'circle:22222222-2222-4222-8222-222222222222:alerts', true);
select is_empty($$ select 1 from realtime.messages $$, 'member cannot join another circle''s channel');
select set_config('realtime.topic', 'circle:11111111-1111-4111-8111-111111111111:secrets', true);
select is_empty($$ select 1 from realtime.messages $$, 'unknown channel suffixes are rejected');
select set_config('realtime.topic', 'circle:not-a-uuid:locations', true);
select is_empty($$ select 1 from realtime.messages $$, 'malformed channel names are rejected');
reset role;

select tests.as_user(:carol);
select set_config('realtime.topic', 'circle:11111111-1111-4111-8111-111111111111:locations', true);
select is_empty($$ select 1 from realtime.messages $$, 'outsider cannot join Family''s location channel');
reset role;

select tests.as_user(:dave);
select set_config('realtime.topic', 'circle:11111111-1111-4111-8111-111111111111:locations', true);
select is_empty($$ select 1 from realtime.messages $$, 'former member cannot join Family''s location channel');
reset role;

-- ---------------------------------------------------------------------------
-- every public table has RLS on
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity),
  0, 'RLS is enabled on every public table');

select * from finish();
rollback;
