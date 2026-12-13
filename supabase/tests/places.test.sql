-- ARACHNEX 0013 tests (pgTAP): places and arrival alerts. Rolled back.
--
-- Cast: lena (owner), mark (member, travels), nora (member), otto (outsider).
-- Home is at 14.5, 121.0; 0.001 degrees of latitude is about 111 m.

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
-- A location arriving from a phone, without submit_location()'s 5 s limit
-- (time stands still in this transaction).
create function tests.move(p_circle uuid, p_user uuid, p_lat float8, p_acc real default 10, p_speed real default 0)
returns void language sql as $$
  insert into public.member_locations (circle_id, user_id, location, accuracy_m, speed_mps, recorded_at)
  values (p_circle, p_user,
          extensions.st_setsrid(extensions.st_makepoint(121.0, p_lat), 4326)::extensions.geography, p_acc, p_speed, now())
  on conflict (user_id, circle_id) do update
    set location = excluded.location, accuracy_m = excluded.accuracy_m, speed_mps = excluded.speed_mps
$$;
create function tests.latest(p_user uuid) returns text language sql as $$
  select coalesce((select a.kind || ' ' || p.name from public.place_alerts a join public.places p on p.id = a.place_id
                    where a.user_id = p_user), 'none')
$$;
grant execute on function tests.as_user(uuid) to anon, authenticated;

\set lena '''6f000000-0000-4000-8000-000000000001'''
\set mark '''6f000000-0000-4000-8000-000000000002'''
\set nora '''6f000000-0000-4000-8000-000000000003'''
\set otto '''6f000000-0000-4000-8000-000000000004'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:lena, 'lena@example.test', '{"username":"t13_lena","display_name":"Lena"}'),
  (:mark, 'mark@example.test', '{"username":"t13_mark","display_name":"Mark"}'),
  (:nora, 'nora@example.test', '{"username":"t13_nora","display_name":"Nora"}'),
  (:otto, 'otto@example.test', '{"username":"t13_otto","display_name":"Otto"}');

select tests.as_user(:lena);
select public.create_circle('Placed') as circle \gset
reset role;
insert into public.circle_members (circle_id, user_id, role) values (:'circle', :mark, 'member'), (:'circle', :nora, 'member');
insert into public.location_shares (circle_id, user_id) values (:'circle', :mark), (:'circle', :nora);

-- ===========================================================================
-- adding places
-- ===========================================================================
select tests.as_user(:otto);
select throws_ok(format($$ select public.add_place(%L, 'X', 14.5, 121.0) $$, :'circle'), 'AX404', null, 'outsiders cannot add a place');
reset role;
select tests.as_user(:nora);
select public.add_place(:'circle', '  Home ', 14.5, 121.0, 150) as home \gset
select throws_ok(format($$ select public.add_place(%L, '  ', 14.5, 121.0) $$, :'circle'), 'AX422', null, 'a name is needed');
select throws_ok(format($$ select public.add_place(%L, 'X', 'NaN', 121.0) $$, :'circle'), 'AX422', null, 'NaN is refused');
select throws_ok(format($$ select public.add_place(%L, 'X', 91, 121.0) $$, :'circle'), 'AX422', null, 'impossible coordinates are refused');
select throws_ok(format($$ select public.add_place(%L, 'X', 14.5, 121.0, 99) $$, :'circle'), 'AX422', null, 'too small is refused');
select throws_ok(format($$ select public.add_place(%L, 'X', 14.5, 121.0, -150) $$, :'circle'), 'AX422', null, 'a negative size is refused');
select throws_ok(
  $$ insert into public.places (circle_id, name, latitude, longitude, radius_m) select circle_id, 'X', 1, 1, 150 from public.places $$,
  '42501', null, 'places cannot be written directly');
reset role;
select is((select name from public.places where id = :'home'), 'Home', 'any member can add a place');
select is((select count(*)::int from public.activity_logs where event_type = 'place_added' and actor_id = :nora), 1, 'and the circle is told');

-- ===========================================================================
-- nothing is announced without the person's own choice
-- ===========================================================================
select tests.as_user(:mark);
select throws_ok(format($$ select public.set_place_alerts(%L, true) $$, :'circle'), 'AX409', null, 'alerts need sharing first');
select public.set_location_sharing(:'circle', 'on');
reset role;
select tests.move(:'circle', :mark, 14.51);
select tests.move(:'circle', :mark, 14.5);
select is(tests.latest(:mark), 'none', 'sharing alone announces nothing');
select is((select count(*)::int from private.place_presence), 0, 'and records nothing');

-- ===========================================================================
-- arriving and leaving
-- ===========================================================================
select tests.as_user(:mark);
select public.set_place_alerts(:'circle', true);
reset role;
select tests.move(:'circle', :mark, 14.51);
select is(tests.latest(:mark), 'none', 'the first location only sets the starting point');
select tests.move(:'circle', :mark, 14.5, 10, 15);
select is(tests.latest(:mark), 'none', 'driving past is not an arrival');
select tests.move(:'circle', :mark, 14.5, 500);
select is(tests.latest(:mark), 'none', 'a vague location is ignored');
select tests.move(:'circle', :mark, 14.5005);
select is(tests.latest(:mark), 'arrived Home', 'arriving is noticed');

select tests.as_user(:lena);
select is((select kind from public.place_alerts where user_id = :mark), 'arrived', 'the circle can see it');
reset role;
select tests.as_user(:otto);
select is_empty($$ select 1 from public.place_alerts $$, 'outsiders cannot');
select is_empty($$ select 1 from public.places $$, 'nor the places');
reset role;

update public.place_alerts set at = now() - interval '1 hour';
select tests.move(:'circle', :mark, 14.5016);
select is((select at = now() - interval '1 hour' from public.place_alerts where user_id = :mark), true, 'drifting just over the edge changes nothing');
select tests.move(:'circle', :mark, 14.51);
select is(tests.latest(:mark), 'left Home', 'leaving is noticed');
select is((select count(*)::int from public.place_alerts where user_id = :mark), 1, 'and replaces the arrival: no history');
select is(
  (select count(*)::int from public.activity_logs where event_type not in ('circle_created', 'place_added', 'sharing_enabled')),
  0, 'nothing about it reaches the activity feed');

-- straight from one place to another
select tests.as_user(:lena);
select public.add_place(:'circle', 'School', 14.52, 121.0, 150) as school \gset
reset role;
select tests.move(:'circle', :mark, 14.5);
select tests.move(:'circle', :mark, 14.52);
select is(tests.latest(:mark), 'arrived School', 'going straight to another place reads as arriving there');

-- ===========================================================================
-- hidden after 24 hours, then purged
-- ===========================================================================
update public.place_alerts set at = now() - interval '25 hours';
select tests.as_user(:lena);
select is_empty($$ select 1 from public.place_alerts $$, 'an alert is hidden after 24 hours');
reset role;
select private.purge_expired_locations();
select is((select count(*)::int from public.place_alerts), 0, 'and purged');

-- ===========================================================================
-- pausing, switching off and stopping erase it
-- ===========================================================================
select tests.move(:'circle', :mark, 14.5);
select is(tests.latest(:mark), 'arrived Home', 'home again');
select tests.as_user(:mark);
select public.set_location_sharing(:'circle', 'paused');
reset role;
select is(tests.latest(:mark), 'none', 'pausing erases the latest alert');
select is((select count(*)::int from private.place_presence where user_id = :mark), 0, 'and the starting point');
select is((select announce_places from public.location_shares where user_id = :mark), true, 'but keeps the choice');
select tests.as_user(:mark);
select public.set_location_sharing(:'circle', 'on');
reset role;
select tests.move(:'circle', :mark, 14.52);
select is(tests.latest(:mark), 'none', 'resuming somewhere new does not reveal the trip');

select tests.move(:'circle', :mark, 14.5);
select tests.as_user(:mark);
select public.set_place_alerts(:'circle', false);
reset role;
select is(tests.latest(:mark), 'none', 'switching the alerts off erases the latest one');
select tests.as_user(:mark);
select public.set_place_alerts(:'circle', true);
select public.set_location_sharing(:'circle', 'off');
reset role;
select is((select announce_places from public.location_shares where user_id = :mark), false, 'stopping takes the choice back');
select tests.as_user(:lena);
select throws_ok(
  format($$ update public.location_shares set announce_places = true where user_id = %L $$, :mark),
  '42501', null, 'nobody can switch it on for someone else');
reset role;

-- ===========================================================================
-- the real entry point
-- ===========================================================================
select tests.as_user(:mark);
select public.set_location_sharing(:'circle', 'on');
select public.set_place_alerts(:'circle', true);
select is(public.submit_location(14.5, 121.0, 10, now()) ->> 'accepted', 'true', 'submit_location works with alerts on');
reset role;
select is((select inside from private.place_presence where place_id = :'home' and user_id = :mark), true, 'and feeds them');

-- ===========================================================================
-- removing places, and the limit
-- ===========================================================================
select tests.as_user(:mark);
select throws_ok(format($$ select public.remove_place(%L) $$, :'home'), 'AX403', null, 'a plain member cannot remove someone else''s place');
reset role;
select tests.as_user(:otto);
select throws_ok(format($$ select public.remove_place(%L) $$, :'home'), 'AX404', null, 'an outsider learns nothing');
reset role;
select tests.move(:'circle', :mark, 14.51);
select is(tests.latest(:mark), 'left Home', 'left before the place is removed');
select tests.as_user(:lena);
select public.remove_place(:'home');
reset role;
select is(tests.latest(:mark), 'none', 'removing a place erases its alerts');
select tests.as_user(:lena);
do $$ begin
  for i in 1..19 loop perform public.add_place((select id from public.circles), 'P' || i, 1, 1); end loop;
end $$;
select throws_ok(format($$ select public.add_place(%L, 'One more', 1, 1) $$, :'circle'), 'AX429', null, 'a circle can have 20 places');
reset role;

-- leaving the circle
select tests.move(:'circle', :mark, 14.52);
select is(tests.latest(:mark), 'arrived School', 'at school');
select tests.as_user(:mark);
select public.leave_circle(:'circle');
reset role;
select is(tests.latest(:mark), 'none', 'leaving the circle erases it');

select is(
  (select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'place_alerts'),
  1, 'alerts are live');

select * from finish();
rollback;
