-- Battery level sent with shared locations (pgTAP). Everything is rolled back.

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

\set bea '''0f000000-0000-4000-8000-000000000001'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:bea, 'bea@battery.test', '{"username":"bbea","display_name":"Bea"}');

select tests.as_user(:bea);
select public.create_circle('Battery') as circle \gset
select public.set_location_sharing(:'circle', 'on');
reset role;

select is(
  (select count(*)::int from pg_proc where proname = 'submit_location' and pronamespace = 'public'::regnamespace),
  1, 'there is one submit_location, so PostgREST can resolve it');

select tests.as_anon();
select throws_ok($$ select public.submit_location(13.6, 123.2, 10, now(), null, null, 50, false) $$, '42501', null, 'anon cannot submit');
reset role;

create function tests.stored() returns text language sql as
  $$ select coalesce(battery_pct::text, 'null') || '/' || coalesce(charging::text, 'null')
       from public.member_locations where user_id = '0f000000-0000-4000-8000-000000000001' $$;
-- Ages the stored fix, so the next one is newer and clear of the 5 s limit.
create function tests.age() returns void language sql as
  $$ update public.member_locations
        set received_at = received_at - interval '1 minute', recorded_at = recorded_at - interval '1 minute' $$;

select tests.as_user(:bea);
select is(
  (public.submit_location(13.6, 123.2, 10, now(), p_battery => 4, p_charging => true))->>'accepted',
  'true', 'a location with battery is accepted');
reset role;
select is(tests.stored(), '4/true', 'level and charging are stored');

select tests.age();
select tests.as_user(:bea);
select is(
  (public.submit_location(13.6, 123.2, 10, now()))->>'accepted',
  'true', 'an older app that sends no battery is still accepted');
reset role;
select is(tests.stored(), 'null/null', 'and the old reading is not left beside the new time');

select tests.age();
select tests.as_user(:bea);
select is(
  (public.submit_location(13.6, 123.2, 10, now(), p_battery => 0, p_charging => false))->>'accepted',
  'true', 'zero percent is accepted');
reset role;
select is(tests.stored(), '0/false', 'zero percent is stored');

select tests.age();
select tests.as_user(:bea);
select is(
  (public.submit_location(13.6, 123.2, 10, now(), p_battery => 140, p_charging => false))->>'accepted',
  'true', 'a nonsense battery level does not block the location');
reset role;
select is(tests.stored(), 'null/false', 'the nonsense level is dropped');

select * from finish();
rollback;
