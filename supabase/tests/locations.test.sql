-- ARACHNEX Phase 3 tests (pgTAP): submit_location, retention, realtime
-- publication. Everything is rolled back.
--
-- Cast: lea shares with Home and Work; max is in Home with sharing off;
-- vic is in Home (viewer); out is in no circle.

begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create schema tests;
grant usage on schema tests to anon, authenticated;
create function tests.as_user(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true);
  perform set_config('role', 'authenticated', true);
end $$;
create function tests.as_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('role', 'anon', true);
end $$;
-- Pretend the user's last accepted write was long enough ago.
create function tests.age_writes(p_uid uuid) returns void language sql as $$
  update public.member_locations set received_at = received_at - interval '10 seconds' where user_id = p_uid
$$;
grant execute on function tests.as_user(uuid), tests.as_anon() to anon, authenticated;

\set lea '''2b000000-0000-4000-8000-000000000001'''
\set max '''2b000000-0000-4000-8000-000000000002'''
\set vic '''2b000000-0000-4000-8000-000000000003'''
\set out '''2b000000-0000-4000-8000-000000000004'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:lea, 'lea@example.test', '{"username":"lea","display_name":"Lea"}'),
  (:max, 'max@example.test', '{"username":"max","display_name":"Max"}'),
  (:vic, 'vic@example.test', '{"username":"vic","display_name":"Vic"}'),
  (:out, 'out@example.test', '{"username":"out","display_name":"Out"}');

select tests.as_user(:lea);
select public.create_circle('Home') as home \gset
select public.create_circle('Work') as work \gset
select public.set_location_sharing(:'home', 'on');
select public.set_location_sharing(:'work', 'on');
reset role;
insert into public.circle_members (circle_id, user_id) values (:'home', :max), (:'home', :vic);
insert into public.location_shares (circle_id, user_id) values (:'home', :max), (:'home', :vic);

-- ===========================================================================
-- who may submit
-- ===========================================================================
select tests.as_anon();
select throws_ok($$ select public.submit_location(14.5, 121.0, 10, now()) $$, '42501', null, 'anon cannot submit locations');
reset role;

select tests.as_user(:out);
select is(public.submit_location(14.5, 121.0, 10, now()) ->> 'reason', 'not_sharing', 'a user in no circle stores nothing');
reset role;
select tests.as_user(:max);
select is(public.submit_location(14.5, 121.0, 10, now()) ->> 'reason', 'not_sharing', 'a member with sharing off stores nothing');
reset role;
select is((select count(*)::int from public.member_locations where user_id in (:out, :max)), 0, 'no rows for non-sharing users');

select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'submit_location' and 'uuid'::regtype = any (p.proargtypes::regtype[])),
  0, 'submit_location takes no user id: the owner comes from the session');

-- ===========================================================================
-- accepted write
-- ===========================================================================
select tests.as_user(:lea);
select is(
  public.submit_location(14.5547, 121.0244, 12.5, now() - interval '3 seconds', 1.4, 90),
  '{"accepted": true, "circles": 2}'::jsonb,
  'sharing member writes to every circle she shares with');
reset role;

select is(
  (select round(latitude::numeric, 4) || ',' || round(longitude::numeric, 4) from public.member_locations where user_id = :lea and circle_id = :'home'),
  '14.5547,121.0244', 'generated latitude/longitude columns match the point');
select ok(
  (select received_at = now() and recorded_at = now() - interval '3 seconds'
     from public.member_locations where user_id = :lea and circle_id = :'home'),
  'server receipt time is stored separately from the GPS time');

select tests.as_user(:vic);
select is(
  (select accuracy_m from public.member_locations where user_id = :lea and circle_id = :'home'),
  12.5::real, 'a fellow member can read the shared location');
select is_empty(
  format($$ select 1 from public.member_locations where circle_id = %L $$, :'work'),
  'a member of Home sees nothing from Work');
reset role;

-- ===========================================================================
-- rate limit and ordering
-- ===========================================================================
select tests.as_user(:lea);
select is(public.submit_location(14.6, 121.1, 10, now()) ->> 'reason', 'too_soon', 'a second write within 5 s is not accepted');
select ok(
  (public.submit_location(14.6, 121.1, 10, now()) ->> 'retry_after_ms')::int between 1 and 5000,
  'too_soon says when to retry');
reset role;
select is(
  (select round(latitude::numeric, 4) from public.member_locations where user_id = :lea and circle_id = :'home'),
  14.5547, 'the rate-limited write changed nothing');

select tests.age_writes(:lea);
select tests.as_user(:lea);
select is(
  public.submit_location(14.7, 121.2, 10, now() - interval '1 minute') ->> 'reason',
  'out_of_order', 'an older fix never replaces a newer one');
reset role;
select is(
  (select round(latitude::numeric, 4) from public.member_locations where user_id = :lea and circle_id = :'home'),
  14.5547, 'the out-of-order fix was discarded');

select tests.age_writes(:lea);
select tests.as_user(:lea);
select is(public.submit_location(14.8, 121.3, 8, now()) ->> 'accepted', 'true', 'a newer fix after the gap is accepted');
reset role;
select is(
  (select round(latitude::numeric, 1) from public.member_locations where user_id = :lea and circle_id = :'work'),
  14.8, 'the newer fix updated the row');

-- ===========================================================================
-- per-circle consent on every write
-- ===========================================================================
select tests.as_user(:lea);
select public.set_location_sharing(:'work', 'paused');
reset role;
select tests.age_writes(:lea);
select tests.as_user(:lea);
-- now() is fixed inside a transaction, so use an explicitly later fix time.
select is(public.submit_location(15.0, 121.5, 8, now() + interval '10 seconds') ->> 'circles', '1', 'after pausing Work, only Home is written');
reset role;
select is(
  (select round(latitude::numeric, 1) from public.member_locations where user_id = :lea and circle_id = :'work'),
  14.8, 'the paused circle keeps its old (hidden) location, not the new one');
select is(
  (select round(latitude::numeric, 1) from public.member_locations where user_id = :lea and circle_id = :'home'),
  15.0, 'the sharing circle got the new location');

-- ===========================================================================
-- validation
-- ===========================================================================
select tests.age_writes(:lea);
select tests.as_user(:lea);
select is(
  public.submit_location(14.9, 121.4, 8, now()) ->> 'reason',
  'out_of_order', 'a fix with the same timestamp as the stored one is not newer');
select throws_ok($$ select public.submit_location(91, 0, 5, now()) $$, 'AX422', null, 'latitude above 90 is rejected');
select throws_ok($$ select public.submit_location(0, -181, 5, now()) $$, 'AX422', null, 'longitude below -180 is rejected');
select throws_ok($$ select public.submit_location('NaN', 0, 5, now()) $$, 'AX422', null, 'NaN latitude is rejected');
select throws_ok($$ select public.submit_location(0, 'Infinity', 5, now()) $$, 'AX422', null, 'infinite longitude is rejected');
select throws_ok($$ select public.submit_location(0, 0, -1, now()) $$, 'AX422', null, 'negative accuracy is rejected');
select throws_ok($$ select public.submit_location(0, 0, 'NaN', now()) $$, 'AX422', null, 'NaN accuracy is rejected');
select throws_ok($$ select public.submit_location(0, 0, null, now()) $$, 'AX422', null, 'missing accuracy is rejected');
select throws_ok($$ select public.submit_location(0, 0, 5, now(), 400) $$, 'AX422', null, 'impossible speed is rejected');
select throws_ok($$ select public.submit_location(0, 0, 5, now(), 1, 360) $$, 'AX422', null, 'heading of 360 is rejected');
select throws_ok($$ select public.submit_location(0, 0, 5, now() + interval '5 minutes') $$, 'AX422', null, 'a fix from the future is rejected');
select throws_ok($$ select public.submit_location(0, 0, 5, now() - interval '11 minutes') $$, 'AX422', null, 'a fix older than 10 minutes is rejected');
select lives_ok($$ select public.submit_location(0, 0, 5, now() + interval '90 seconds') $$, 'small device clock skew is tolerated');
reset role;

-- ===========================================================================
-- retention purge
-- ===========================================================================
update public.member_locations set received_at = now() - interval '25 hours' where user_id = :lea and circle_id = :'work';
select tests.as_user(:lea);
select throws_ok($$ select private.purge_expired_locations() $$, '42501', null, 'clients cannot run the purge');
reset role;
select is(private.purge_expired_locations(), 1, 'purge deletes locations past the retention window');
select is((select count(*)::int from public.member_locations where user_id = :lea and circle_id = :'home'), 1, 'purge keeps fresh locations');

-- ===========================================================================
-- realtime publication
-- ===========================================================================
select set_eq(
  $$ select tablename::text from pg_publication_tables where pubname = 'supabase_realtime' $$,
  array['member_locations', 'location_shares', 'activity_logs', 'sos_alerts', 'sos_acknowledgments', 'place_alerts'],
  'exactly the tables the app listens to are published to Realtime');

select * from finish();
rollback;
