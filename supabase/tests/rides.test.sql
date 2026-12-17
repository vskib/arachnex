-- ARACHNEX 0026 tests (pgTAP): ride details on a safety thread. Rolled back.
--
-- Cast: ana (owner of the circle), ben (member, commutes), eve (outsider).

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
create function tests.move(p_circle uuid, p_user uuid, p_lat float8) returns void language sql as $$
  insert into public.member_locations (circle_id, user_id, location, accuracy_m, speed_mps, recorded_at)
  values (p_circle, p_user,
          extensions.st_setsrid(extensions.st_makepoint(121.0, p_lat), 4326)::extensions.geography, 10, 0, now())
  on conflict (user_id, circle_id) do update
    set location = excluded.location, recorded_at = excluded.recorded_at, received_at = now()
$$;
create function tests.rides() returns int language sql as $$
  select count(*)::int from public.thread_rides
$$;
create function tests.photo(p_owner uuid, p_thread uuid, p_n int) returns text language sql as $$
  select p_owner || '/' || p_thread || '/f000000' || p_n || '-0000-4000-8000-000000000000.jpg'
$$;
grant execute on all functions in schema tests to anon, authenticated;

\set ana '''7e000000-0000-4000-8000-000000000001'''
\set ben '''7e000000-0000-4000-8000-000000000002'''
\set eve '''7e000000-0000-4000-8000-000000000003'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:ana, 'ana26@example.test', '{"username":"t26_ana","display_name":"Ana"}'),
  (:ben, 'ben26@example.test', '{"username":"t26_ben","display_name":"Ben"}'),
  (:eve, 'eve26@example.test', '{"username":"t26_eve","display_name":"Eve"}');

select tests.as_user(:ana);
select public.create_circle('Riders') as circle \gset
select public.add_place(:'circle', 'Home', 14.5, 121.0, 150) as home \gset
reset role;
insert into public.circle_members (circle_id, user_id, role) values (:'circle', :ben, 'member');

select is((select public from storage.buckets where id = 'ride-photos'), false, 'the bucket is private');

-- ===========================================================================
-- adding, and who can see it
-- ===========================================================================
select tests.as_user(:ben);
select public.tie_thread(:'circle', 30) as t \gset
select lives_ok(format($$ select public.set_thread_ride(%L, ' abc 1234 ') $$, :'t'), 'the owner adds a plate');
select is((select plate from public.thread_rides), 'ABC 1234', 'trimmed and uppercased');
select lives_ok(format($$ insert into storage.objects (bucket_id, name) values ('ride-photos', %L) $$, tests.photo(:ben, :'t', 1)), 'and uploads a photo');
select lives_ok(format($$ select public.set_thread_ride(%L, null, array[%L]) $$, :'t', tests.photo(:ben, :'t', 1)), 'and registers it');
select is((select plate from public.thread_rides), 'ABC 1234', 'which leaves the plate alone');
select throws_ok(format($$ select public.set_thread_ride(%L, null, array[%L, %L, %L, %L]) $$, :'t',
  tests.photo(:ben, :'t', 1), tests.photo(:ben, :'t', 2), tests.photo(:ben, :'t', 3), tests.photo(:ben, :'t', 4)), 'AX422', null, 'a 4th photo is refused');
select throws_ok(format($$ select public.set_thread_ride(%L, null, array[%L]) $$, :'t', tests.photo(:ana, :'t', 1)), 'AX422', null, 'someone else''s path is refused');
select throws_ok(format($$ select public.set_thread_ride(%L, %L) $$, :'t', repeat('X', 21)), 'AX422', null, 'an over-long plate is refused');
select throws_ok($$ update public.thread_rides set plate = 'HACK' $$, '42501', null, 'no direct writes');
reset role;

select tests.as_user(:ana);
select is(tests.rides(), 1, 'a member sees it before the thread is late');
select is((select count(*)::int from storage.objects where bucket_id = 'ride-photos'), 1, 'and can read the photo');
select throws_ok(format($$ select public.set_thread_ride(%L, 'FAKE') $$, :'t'), 'AX404', null, 'but cannot change it');
select throws_ok(format($$ insert into storage.objects (bucket_id, name) values ('ride-photos', %L) $$, tests.photo(:ana, :'t', 2)), '42501', null, 'or upload against someone else''s thread');
reset role;

select tests.as_user(:eve);
select is(tests.rides(), 0, 'an outsider cannot see the plate');
select is((select count(*)::int from storage.objects where bucket_id = 'ride-photos'), 0, 'or the photo');
select throws_ok(format($$ select public.set_thread_ride(%L, 'FAKE') $$, :'t'), 'AX404', null, 'or change it');
reset role;

-- ===========================================================================
-- while it's snapped
-- ===========================================================================
update public.safety_threads set created_at = now() - interval '1 hour', due_at = now() - interval '1 minute' where id = :'t';
select tests.as_user(:ben);
select throws_ok(format($$ select public.set_thread_ride(%L, '') $$, :'t'), 'AX409', null, 'the plate cannot be cleared');
select throws_ok(format($$ select public.set_thread_ride(%L, 'ZZZ 999') $$, :'t'), 'AX409', null, 'or changed');
select throws_ok(format($$ select public.set_thread_ride(%L, null, '{}') $$, :'t'), 'AX409', null, 'photos cannot be removed');
select lives_ok(format($$ select public.set_thread_ride(%L, null, array[%L, %L]) $$, :'t', tests.photo(:ben, :'t', 1), tests.photo(:ben, :'t', 2)), 'but one can be added');
with gone as (delete from storage.objects where bucket_id = 'ride-photos' returning 1)
  select count(*)::int as deleted from gone \gset
select is(:deleted, 0, 'and the files cannot be deleted');

-- ===========================================================================
-- every way a thread ends takes the ride with it
-- ===========================================================================
select public.release_thread(:'t');
reset role;
select is(tests.rides(), 0, 'letting go by hand');
select tests.as_user(:ana);
select is((select count(*)::int from storage.objects where bucket_id = 'ride-photos'), 0, 'the circle loses the photos at once');
reset role;
select tests.as_user(:ben);
with gone as (delete from storage.objects where bucket_id = 'ride-photos' returning 1)
  select count(*)::int as deleted from gone \gset
select is(:deleted, 1, 'and the owner can delete the files');

select public.set_location_sharing(:'circle', 'on');
select public.tie_thread(:'circle', 30, null, :'home') as t2 \gset
select public.set_thread_ride(:'t2', 'ABC 1234');
reset role;
select tests.move(:'circle', :ben, 14.5);
select is(tests.rides(), 0, 'letting go on arrival');

select tests.as_user(:ben);
select public.tie_thread(:'circle', 30) as t3 \gset
select public.set_thread_ride(:'t3', 'ABC 1234');
reset role;
select is(tests.rides(), 1, 'a ride on a new thread');
update public.circle_members set status = 'left' where circle_id = :'circle' and user_id = :ben;
select is(tests.rides(), 0, 'leaving the circle');

select * from finish();
rollback;
