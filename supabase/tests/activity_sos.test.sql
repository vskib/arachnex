-- ARACHNEX Phase 4 tests (pgTAP): check-ins, activity names, SOS lifecycle.
-- Everything is rolled back.
--
-- Cast: ana owns Home; ben shares his location with Home; cat is a plain
-- member, not sharing; dan is an outsider who owns Solo, alone.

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
grant execute on all functions in schema tests to anon, authenticated;

\set ana '''3c000000-0000-4000-8000-000000000001'''
\set ben '''3c000000-0000-4000-8000-000000000002'''
\set cat '''3c000000-0000-4000-8000-000000000003'''
\set dan '''3c000000-0000-4000-8000-000000000004'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:ana, 'ana@example.test', '{"username":"t4_ana","display_name":"Ana"}'),
  (:ben, 'ben@example.test', '{"username":"t4_ben","display_name":"Ben"}'),
  (:cat, 'cat@example.test', '{"username":"t4_cat","display_name":"Cat"}'),
  (:dan, 'dan@example.test', '{"username":"t4_dan","display_name":"Dan"}');

select tests.as_user(:ana);
select public.create_circle('Home') as home \gset
reset role;
select tests.as_user(:dan);
select public.create_circle('Solo') as solo \gset
reset role;
insert into public.circle_members (circle_id, user_id) values (:'home', :ben), (:'home', :cat);
insert into public.location_shares (circle_id, user_id) values (:'home', :ben), (:'home', :cat);
select tests.as_user(:ben);
select public.set_location_sharing(:'home', 'on');
select public.submit_location(14.5547, 121.0244, 12, now());
reset role;

-- ===========================================================================
-- check-ins
-- ===========================================================================
select tests.as_anon();
select throws_ok(format($$ select public.check_in(%L) $$, :'home'), '42501', null, 'anon cannot check in');
select throws_ok(format($$ select public.create_sos(%L) $$, :'home'), '42501', null, 'anon cannot send an SOS');
reset role;
select tests.as_user(:dan);
select throws_ok(format($$ select public.check_in(%L) $$, :'home'), 'AX404', null, 'an outsider cannot check in, or learn the circle exists');
reset role;

select tests.as_user(:ben);
select lives_ok(format($$ select public.check_in(%L, '  Home safe  ') $$, :'home'), 'a member can check in with a note');
select throws_ok(format($$ select public.check_in(%L) $$, :'home'), 'AX429', null, 'a second check-in within 30 s is refused');
reset role;
select tests.as_user(:cat);
select lives_ok(format($$ select public.check_in(%L, '   ') $$, :'home'), 'another member is not affected by that limit');
select throws_ok(format($$ select public.check_in(%L, repeat('x', 141)) $$, :'home'), 'AX422', null, 'a note over 140 characters is refused');
select is(
  (select metadata from public.activity_logs where circle_id = :'home' and actor_id = :ben and event_type = 'check_in'),
  '{"note": "Home safe", "actor_name": "Ben"}'::jsonb, 'the check-in carries a trimmed note and a name snapshot, and no location');
select is(
  (select metadata from public.activity_logs where circle_id = :'home' and actor_id = :cat and event_type = 'check_in'),
  '{"actor_name": "Cat"}'::jsonb, 'a blank note is dropped');
select is(
  (select metadata ->> 'actor_name' from public.activity_logs where circle_id = :'home' and event_type = 'sharing_enabled'),
  'Ben', 'sharing entries also name the actor');
reset role;
select tests.as_user(:dan);
select is_empty(format($$ select 1 from public.activity_logs where circle_id = %L $$, :'home'), 'an outsider sees no activity');
reset role;

-- ===========================================================================
-- creating an SOS
-- ===========================================================================
select tests.as_user(:dan);
select throws_ok(format($$ select public.create_sos(%L) $$, :'home'), 'AX404', null, 'an outsider cannot raise an SOS in a circle');
select throws_ok(format($$ select public.create_sos(%L) $$, :'solo'), 'AX409', null, 'an SOS with nobody to receive it is refused, not silently accepted');
reset role;

select tests.as_user(:ben);
select public.create_sos(:'home') ->> 'id' as ben_sos \gset
select is(
  public.create_sos(:'home'),
  jsonb_build_object('id', :'ben_sos', 'already_active', true), 'sending again returns the open alert');
select throws_ok(
  format($$ insert into public.sos_alerts (circle_id, created_by) values (%L, %L) $$, :'home', :ben),
  '42501', null, 'alerts cannot be inserted directly');
select throws_ok(
  $$ update public.sos_alerts set status = 'resolved' $$, '42501', null, 'alerts cannot be updated directly');
reset role;
select is((select count(*)::int from public.sos_alerts where circle_id = :'home'), 1, 'only one alert exists');
select is(
  (select count(*)::int from public.activity_logs where circle_id = :'home' and event_type = 'sos_created'), 1,
  'only one activity entry exists');

select tests.as_user(:cat);
select is(
  (select round(latitude::numeric, 4) || ',' || round(longitude::numeric, 4) || ',' || status
     from public.sos_alerts where id = :'ben_sos'),
  '14.5547,121.0244,active', 'members see the alert with the sender''s shared location');
select ok((select location_received_at is not null and accuracy_m = 12 from public.sos_alerts where id = :'ben_sos'),
  'the alert says how old and how accurate its location is');
select public.create_sos(:'home') ->> 'id' as cat_sos \gset
select ok((select latitude is null and location_received_at is null from public.sos_alerts where id = :'cat_sos'),
  'someone who is not sharing sends an alert without a location');
reset role;

-- paused sharing: the stored (hidden) location must not leak into an alert
select tests.as_user(:cat);
select public.close_sos(:'cat_sos', 'cancelled');
select public.set_location_sharing(:'home', 'on');
select public.submit_location(10, 20, 5, now());
select public.set_location_sharing(:'home', 'paused');
select public.create_sos(:'home') ->> 'id' as cat_sos2 \gset
select is((select latitude from public.sos_alerts where id = :'cat_sos2'), null, 'a paused location is not put in an alert');
select public.close_sos(:'cat_sos2', 'resolved');
reset role;

select tests.as_user(:dan);
select is_empty($$ select 1 from public.sos_alerts $$, 'an outsider sees no alerts');
select throws_ok(format($$ select public.acknowledge_sos(%L) $$, :'ben_sos'), 'AX404', null, 'an outsider cannot acknowledge');
select throws_ok(format($$ select public.close_sos(%L, 'resolved') $$, :'ben_sos'), 'AX404', null, 'an outsider cannot close');
reset role;

-- ===========================================================================
-- acknowledging
-- ===========================================================================
select tests.as_user(:ben);
select throws_ok(format($$ select public.acknowledge_sos(%L) $$, :'ben_sos'), 'AX409', null, 'the sender cannot acknowledge their own alert');
reset role;
select tests.as_user(:cat);
select lives_ok(format($$ select public.acknowledge_sos(%L) $$, :'ben_sos'), 'a member can acknowledge');
select lives_ok(format($$ select public.acknowledge_sos(%L) $$, :'ben_sos'), 'acknowledging twice is harmless');
select throws_ok(
  format($$ insert into public.sos_acknowledgments (alert_id, user_id, circle_id) values (%L, %L, %L) $$, :'ben_sos', :ana, :'home'),
  '42501', null, 'acknowledgments cannot be forged');
reset role;
select tests.as_user(:ana);
select public.acknowledge_sos(:'ben_sos');
reset role;
select tests.as_user(:ben);
select set_eq(
  format($$ select user_id from public.sos_acknowledgments where alert_id = %L $$, :'ben_sos'),
  array[:ana, :cat]::uuid[], 'the sender sees everyone who acknowledged');
select is((select status from public.sos_alerts where id = :'ben_sos'), 'acknowledged', 'the alert is marked acknowledged');
select is(
  (select count(*)::int from public.activity_logs where circle_id = :'home' and event_type = 'sos_acknowledged'), 2,
  'one activity entry per person');
reset role;
select tests.as_user(:dan);
select is_empty($$ select 1 from public.sos_acknowledgments $$, 'an outsider sees no acknowledgments');
reset role;

-- ===========================================================================
-- closing
-- ===========================================================================
select tests.as_user(:cat);
select throws_ok(format($$ select public.close_sos(%L, 'resolved') $$, :'ben_sos'), 'AX403', null, 'a plain member cannot close someone else''s alert');
reset role;
select tests.as_user(:ana);
select throws_ok(format($$ select public.close_sos(%L, 'cancelled') $$, :'ben_sos'), 'AX403', null, 'the owner cannot call it a false alarm for the sender');
select throws_ok(format($$ select public.close_sos(%L, 'active') $$, :'ben_sos'), 'AX422', null, 'an unknown outcome is refused');
select lives_ok(format($$ select public.close_sos(%L, 'resolved') $$, :'ben_sos'), 'the owner can resolve a member''s alert');
select throws_ok(format($$ select public.close_sos(%L, 'resolved') $$, :'ben_sos'), 'AX409', null, 'it cannot be closed twice');
reset role;
select ok(
  (select status = 'resolved' and resolved_at is not null and closed_by = :ana
          and latitude is null and longitude is null and accuracy_m is null and location_received_at is null
     from public.sos_alerts where id = :'ben_sos'),
  'closing records who and when, and erases the location');
select tests.as_user(:cat);
select throws_ok(format($$ select public.acknowledge_sos(%L) $$, :'ben_sos'), 'AX409', null, 'a closed alert cannot be acknowledged');
reset role;

-- A new alert is possible after closing; leaving closes it.
select tests.as_user(:ben);
select public.create_sos(:'home') ->> 'id' as ben_sos2 \gset
select isnt(:'ben_sos2'::text, :'ben_sos'::text, 'a new alert can be sent after the last one closed');
select public.leave_circle(:'home');
select is_empty($$ select 1 from public.sos_alerts $$, 'after leaving, the circle''s alerts are no longer visible');
reset role;
select ok(
  (select status = 'cancelled' and latitude is null from public.sos_alerts where id = :'ben_sos2'),
  'leaving closes the open alert and erases its location');

-- ===========================================================================
-- realtime channels
-- ===========================================================================
insert into realtime.messages (topic, extension) values
  ('circle:' || :'home' || ':alerts', 'broadcast'), ('circle:' || :'home' || ':activity', 'broadcast');
select set_config('realtime.topic', 'circle:' || :'home' || ':alerts', true);
select tests.as_user(:cat);
select isnt_empty($$ select 1 from realtime.messages $$, 'a member may join the alerts channel');
reset role;
select tests.as_user(:ben);
select is_empty($$ select 1 from realtime.messages $$, 'someone who left may not');
reset role;

select * from finish();
rollback;
