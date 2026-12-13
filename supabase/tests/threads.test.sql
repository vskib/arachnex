-- ARACHNEX 0015 tests (pgTAP): threads that let go on arrival. Rolled back.
--
-- Cast: ines (owner), theo (member, travels), otis (outsider).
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
create function tests.move(p_circle uuid, p_user uuid, p_lat float8, p_acc real default 10, p_speed real default 0,
                           p_recorded timestamptz default now())
returns void language sql as $$
  insert into public.member_locations (circle_id, user_id, location, accuracy_m, speed_mps, recorded_at)
  values (p_circle, p_user,
          extensions.st_setsrid(extensions.st_makepoint(121.0, p_lat), 4326)::extensions.geography, p_acc, p_speed, p_recorded)
  on conflict (user_id, circle_id) do update
    set location = excluded.location, accuracy_m = excluded.accuracy_m, speed_mps = excluded.speed_mps,
        recorded_at = excluded.recorded_at, received_at = now()
$$;
create function tests.open_threads(p_user uuid) returns int language sql as $$
  select count(*)::int from public.safety_threads where created_by = p_user
$$;
grant execute on function tests.as_user(uuid) to anon, authenticated;

\set ines '''6e000000-0000-4000-8000-000000000001'''
\set theo '''6e000000-0000-4000-8000-000000000002'''
\set otis '''6e000000-0000-4000-8000-000000000003'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:ines, 'ines@example.test', '{"username":"t15_ines","display_name":"Ines"}'),
  (:theo, 'theo@example.test', '{"username":"t15_theo","display_name":"Theo"}'),
  (:otis, 'otis@example.test', '{"username":"t15_otis","display_name":"Otis"}');

select tests.as_user(:otis);
select public.create_circle('Elsewhere') as other \gset
select public.add_place(:'other', 'Far', 10, 121.0, 150) as far \gset
reset role;
select tests.as_user(:ines);
select public.create_circle('Threaded') as circle \gset
select public.add_place(:'circle', 'Home', 14.5, 121.0, 150) as home \gset
reset role;
insert into public.circle_members (circle_id, user_id, role) values (:'circle', :theo, 'member');
insert into public.location_shares (circle_id, user_id) values (:'circle', :theo);

-- ===========================================================================
-- choosing a destination
-- ===========================================================================
select tests.as_user(:theo);
select lives_ok(format($$ select public.tie_thread(%L, 30, 'Gym') $$, :'circle'), 'a thread still works without a place or sharing');
select public.release_thread((select id from public.safety_threads));
select throws_ok(format($$ select public.tie_thread(%L, 30, null, %L) $$, :'circle', :'home'), 'AX409', null, 'a destination needs sharing first');
select public.set_location_sharing(:'circle', 'on');
select throws_ok(format($$ select public.tie_thread(%L, 30, null, %L) $$, :'circle', :'far'), 'AX404', null, 'another circle''s place is refused');
reset role;
select tests.move(:'circle', :theo, 14.5);
select tests.as_user(:theo);
select throws_ok(format($$ select public.tie_thread(%L, 30, null, %L) $$, :'circle', :'home'), 'AX409', null, 'refused when already there');
reset role;
select is(tests.open_threads(:theo), 0, 'and nothing was tied');
update public.member_locations set received_at = now() - interval '6 minutes' where user_id = :theo;
select tests.as_user(:theo);
select lives_ok(format($$ select public.tie_thread(%L, 30, null, %L) $$, :'circle', :'home'), 'an old location doesn''t count as being there');
reset role;
select tests.as_user(:otis);
select is_empty($$ select 1 from public.safety_threads $$, 'outsiders cannot see it');
select throws_ok(format($$ select public.tie_thread(%L, 30, null, %L) $$, :'circle', :'home'), 'AX404', null, 'or tie one');
reset role;

-- ===========================================================================
-- what isn't an arrival
-- ===========================================================================
select tests.move(:'circle', :theo, 14.51);
select is(tests.open_threads(:theo), 1, 'being elsewhere changes nothing');
select tests.move(:'circle', :theo, 14.5, 10, 15);
select is(tests.open_threads(:theo), 1, 'driving past is not an arrival');
select tests.move(:'circle', :theo, 14.5, 500);
select is(tests.open_threads(:theo), 1, 'a vague location is ignored');
select tests.move(:'circle', :theo, 14.5, 10, 0, now() - interval '3 minutes');
select is(tests.open_threads(:theo), 1, 'a location from before the thread is ignored');
select tests.move(:'circle', :ines, 14.5);
select is(tests.open_threads(:theo), 1, 'someone else arriving doesn''t count');
update public.location_shares set enabled = false, paused_at = now() where user_id = :theo;
select tests.move(:'circle', :theo, 14.5);
select is(tests.open_threads(:theo), 1, 'nothing happens while sharing is paused');
update public.location_shares set enabled = true, started_at = now(), paused_at = null where user_id = :theo;

-- ===========================================================================
-- arriving
-- ===========================================================================
select tests.move(:'circle', :theo, 14.5005);
select is(tests.open_threads(:theo), 0, 'arriving lets go, with arrival alerts off');
select is((select announce_places from public.location_shares where user_id = :theo), false, 'and doesn''t switch them on');
select is((select count(*)::int from public.place_alerts), 0, 'nor leaves an arrival behind');
select results_eq(
  format($$ select actor_id, (metadata ->> 'auto')::boolean, (metadata ->> 'late')::boolean
              from public.activity_logs where event_type = 'thread_released' and metadata ? 'auto' and circle_id = %L $$, :'circle'),
  format($$ values (%L::uuid, true, false) $$, :theo), 'the circle is told it let go by itself');
select is((select count(*)::int from public.activity_logs where event_type like 'thread_%' and metadata::text like '%Home%'), 0,
  'and the feed doesn''t say where');

-- late, with someone checking, through the real entry point
select tests.move(:'circle', :theo, 14.51);
select tests.as_user(:theo);
select public.tie_thread(:'circle', 30, null, :'home') as late \gset
reset role;
update public.safety_threads set created_at = now() - interval '1 hour', due_at = now() - interval '5 minutes', checking_by = :ines
 where id = :'late';
update public.member_locations set received_at = now() - interval '1 minute', recorded_at = now() - interval '1 minute'
 where user_id = :theo;
select tests.as_user(:theo);
select is(public.submit_location(14.5, 121.0, 10, now()) ->> 'accepted', 'true', 'the location is saved');
reset role;
select is(tests.open_threads(:theo), 0, 'arriving late lets go too');
select is((select count(*)::int from public.activity_logs where event_type = 'thread_released' and metadata ->> 'late' = 'true'), 1, 'and says it was late');

-- ===========================================================================
-- the destination goes away
-- ===========================================================================
select tests.move(:'circle', :theo, 14.51);
select tests.as_user(:theo);
select public.tie_thread(:'circle', 30, null, :'home');
reset role;
select tests.as_user(:ines);
select public.remove_place(:'home');
reset role;
select is((select place_id from public.safety_threads where created_by = :theo), null, 'removing the place keeps the thread');
select tests.move(:'circle', :theo, 14.5);
select is(tests.open_threads(:theo), 1, 'which is then let go by hand');
select tests.as_user(:theo);
select public.release_thread((select id from public.safety_threads));
reset role;
select is(tests.open_threads(:theo), 0, 'as before');

select is((select count(*)::int from pg_proc where proname = 'tie_thread'), 1, 'only one tie_thread is left');

select * from finish();
rollback;
