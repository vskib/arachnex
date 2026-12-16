-- ARACHNEX 0021 tests (pgTAP): meet-up points. Rolled back.
--
-- Cast: ana (owner), ben (member, creates), cara (member), dino (outsider).
-- The meet-up is at 14.5, 121.0; 0.001 degrees of latitude is about 111 m.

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
create function tests.move(p_circle uuid, p_user uuid, p_lat float8, p_acc real default 10, p_speed real default 0, p_at timestamptz default now())
returns void language sql as $$
  insert into public.member_locations (circle_id, user_id, location, accuracy_m, speed_mps, recorded_at)
  values (p_circle, p_user,
          extensions.st_setsrid(extensions.st_makepoint(121.0, p_lat), 4326)::extensions.geography, p_acc, p_speed, p_at)
  on conflict (user_id, circle_id) do update
    set location = excluded.location, accuracy_m = excluded.accuracy_m, speed_mps = excluded.speed_mps, recorded_at = excluded.recorded_at
$$;
create function tests.answer(p_user uuid) returns text language sql as $$
  select coalesce((select status from public.meetup_responses where user_id = p_user), 'none')
$$;
grant execute on function tests.as_user(uuid) to anon, authenticated;

\set ana '''7a000000-0000-4000-8000-000000000001'''
\set ben '''7a000000-0000-4000-8000-000000000002'''
\set cara '''7a000000-0000-4000-8000-000000000003'''
\set dino '''7a000000-0000-4000-8000-000000000004'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:ana, 'ana@example.test', '{"username":"t21_ana","display_name":"Ana"}'),
  (:ben, 'ben@example.test', '{"username":"t21_ben","display_name":"Ben"}'),
  (:cara, 'cara@example.test', '{"username":"t21_cara","display_name":"Cara"}'),
  (:dino, 'dino@example.test', '{"username":"t21_dino","display_name":"Dino"}');

select tests.as_user(:ana);
select public.create_circle('Meeters') as circle \gset
reset role;
insert into public.circle_members (circle_id, user_id, role) values (:'circle', :ben, 'member'), (:'circle', :cara, 'member');
insert into public.location_shares (circle_id, user_id) values (:'circle', :ben), (:'circle', :cara);
select tests.as_user(:cara);
select public.set_location_sharing(:'circle', 'on');
reset role;

-- creating
select tests.as_user(:dino);
select throws_ok(format($$ select public.create_meetup(%L, 'SM', 14.5, 121.0, now() + interval '1 hour') $$, :'circle'), 'AX404', null, 'outsiders cannot create one');
reset role;
select tests.as_user(:ben);
select throws_ok(format($$ select public.create_meetup(%L, '  ', 14.5, 121.0, now() + interval '1 hour') $$, :'circle'), 'AX422', null, 'a name is needed');
select throws_ok(format($$ select public.create_meetup(%L, 'SM', 'NaN', 121.0, now() + interval '1 hour') $$, :'circle'), 'AX422', null, 'NaN is refused');
select throws_ok(format($$ select public.create_meetup(%L, 'SM', 14.5, 121.0, now() - interval '1 hour') $$, :'circle'), 'AX422', null, 'a time in the past is refused');
select throws_ok(format($$ select public.create_meetup(%L, 'SM', 14.5, 121.0, now() + interval '8 days') $$, :'circle'), 'AX422', null, 'more than a week ahead is refused');
select public.create_meetup(:'circle', '  SM ', 14.5, 121.0, now() + interval '5 hours') as meetup \gset
select throws_ok(format($$ select public.create_meetup(%L, 'Park', 14.5, 121.0, now() + interval '1 hour') $$, :'circle'), 'AX409', null, 'one meet-up per circle');
select throws_ok($$ update public.meetups set name = 'X' $$, '42501', null, 'meet-ups cannot be written directly');
select throws_ok($$ update public.meetup_responses set status = 'arrived' $$, '42501', null, 'answers cannot be written directly');
select is((select name from public.meetups), 'SM', 'a member can create one');
select is(tests.answer(:ben), 'going', 'whoever sets it is going');

-- who can see and answer
reset role;
select tests.as_user(:dino);
select is((select count(*)::int from public.meetups), 0, 'outsiders do not see it');
select is((select count(*)::int from public.meetup_responses), 0, 'nor who is going');
select throws_ok(format($$ select public.respond_meetup(%L, 'going') $$, :'meetup'), 'AX404', null, 'nor can they answer');
select throws_ok(format($$ select public.cancel_meetup(%L) $$, :'meetup'), 'AX404', null, 'nor cancel');
reset role;
select tests.as_user(:cara);
select throws_ok(format($$ select public.respond_meetup(%L, 'maybe') $$, :'meetup'), 'AX422', null, 'only known answers');
select throws_ok(format($$ select public.respond_meetup(%L, 'arrived') $$, :'meetup'), 'AX409', null, 'cannot arrive hours early');
select public.respond_meetup(:'meetup', 'going');
select is(tests.answer(:cara), 'going', 'a member can say going');
select throws_ok(format($$ select public.cancel_meetup(%L) $$, :'meetup'), 'AX403', null, 'another member cannot cancel');
reset role;

-- arriving by itself
select tests.move(:'circle', :cara, 14.5);
select is(tests.answer(:cara), 'going', 'being there hours early is not arriving');
update public.meetups set meet_at = now() + interval '30 minutes';
select tests.move(:'circle', :cara, 14.51);
select is(tests.answer(:cara), 'going', 'a kilometre away is not arriving');
select tests.move(:'circle', :cara, 14.5, 400);
select is(tests.answer(:cara), 'going', 'a vague location is not arriving');
select tests.move(:'circle', :cara, 14.5, 10, 15);
select is(tests.answer(:cara), 'going', 'driving past is not arriving');
select tests.move(:'circle', :cara, 14.5, 10, 0, now() - interval '1 hour');
select is(tests.answer(:cara), 'going', 'a location from before they said going is not arriving');
select tests.move(:'circle', :ben, 14.5);
select is(tests.answer(:ben), 'going', 'someone who is not sharing is not marked');
select tests.as_user(:ana);
select public.respond_meetup(:'meetup', 'cant_go');
reset role;
select public.set_location_sharing(:'circle', 'on') from (select tests.as_user(:ana)) x;
reset role;
select tests.move(:'circle', :ana, 14.5);
select is(tests.answer(:ana), 'cant_go', 'someone who said no is not marked');
select tests.move(:'circle', :cara, 14.5005);
select is(tests.answer(:cara), 'arrived', 'going, sharing and there is arriving');
select isnt((select arrived_at from public.meetup_responses where user_id = :cara), null, 'with the time');
select tests.as_user(:ben);
select public.respond_meetup(:'meetup', 'arrived');
select is(tests.answer(:ben), 'arrived', 'I am here works without sharing');
reset role;

-- leaving takes the answer along
delete from public.circle_members where circle_id = :'circle' and user_id = :cara;
select is(tests.answer(:cara), 'none', 'leaving the circle removes the answer');

-- cancelling
select tests.as_user(:ana);
select lives_ok(format($$ select public.cancel_meetup(%L) $$, :'meetup'), 'the circle owner can cancel');
reset role;
select is((select count(*)::int from public.meetup_responses), 0, 'answers go with it');

-- expiry
select tests.as_user(:ben);
select public.create_meetup(:'circle', 'Park', 14.5, 121.0, now() + interval '1 hour') as second \gset
reset role;
update public.meetups set meet_at = now() - interval '4 hours';
select tests.as_user(:ben);
select is((select count(*)::int from public.meetups), 0, 'hidden three hours after the time');
select is((select count(*)::int from public.meetup_responses), 0, 'and so are the answers');
select throws_ok(format($$ select public.respond_meetup(%L, 'going') $$, :'second'), 'AX404', null, 'an old one cannot be answered');
select lives_ok(format($$ select public.create_meetup(%L, 'Cafe', 14.5, 121.0, now() + interval '1 hour') $$, :'circle'), 'and does not block the next');
reset role;
update public.meetups set meet_at = now() - interval '4 hours';
select private.purge_expired_locations();
select is((select count(*)::int from public.meetups), 0, 'the hourly purge deletes it');

-- notifications
delete from private.meetup_sends;
insert into private.push_config (function_url, secret) values ('http://127.0.0.1:9/push', repeat('s', 32));
delete from private.push_queue;
select tests.as_user(:ben);
select public.create_meetup(:'circle', 'SM', 14.5, 121.0, now() + interval '1 hour') as third \gset
reset role;
select is((select count(*)::int from private.push_queue where kind = 'meetup' and ref_id = :'third'), 1, 'creating queues one notification');
select is((select private.push_message(q) ->> 'title' from private.push_queue q where q.kind = 'meetup'), 'Ben wants to meet at SM', 'which says who and where');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth) values
  (:ana, 'https://fcm.googleapis.com/fcm/send/t21-ana', repeat('k', 87), repeat('a', 22)), (:ben, 'https://fcm.googleapis.com/fcm/send/t21-ben', repeat('k', 87), repeat('a', 22));
select public.claim_push() as jobs \gset
select is(:'jobs'::jsonb -> 0 ->> 'urgent', 'false', 'it is not urgent like an SOS');
select is(jsonb_array_length(:'jobs'::jsonb -> 0 -> 'to'), 1, 'only to the others');
select is(:'jobs'::jsonb -> 0 -> 'to' -> 0 ->> 'endpoint', 'https://fcm.googleapis.com/fcm/send/t21-ana', 'not to whoever set it');
delete from private.push_queue;
do $$
declare i int; v uuid;
begin
  for i in 1..4 loop
    select id into v from public.meetups;
    perform tests.as_user('7a000000-0000-4000-8000-000000000002');
    perform public.cancel_meetup(v);
    perform public.create_meetup((select circle_id from public.circle_members where user_id = '7a000000-0000-4000-8000-000000000002'), 'SM', 14.5, 121.0, now() + interval '1 hour');
    perform set_config('role', 'none', true);
  end loop;
end $$;
select is((select count(*)::int from private.push_queue where kind = 'meetup'), 2, 'making and cancelling over and over stops buzzing after three');

-- running late (0022)
select id as fourth from public.meetups \gset
select tests.as_user(:ana);
select throws_ok(format($$ select public.set_meetup_late(%L, 15) $$, :'fourth'), 'AX409', null, 'only someone who is going can be late');
select public.respond_meetup(:'fourth', 'going');
select throws_ok(format($$ select public.set_meetup_late(%L, 7) $$, :'fourth'), 'AX422', null, 'only the offered delays');
select public.set_meetup_late(:'fourth', 15);
select is((select late_minutes::int from public.meetup_responses where user_id = :ana), 15, 'someone going can say they are late');
select public.set_meetup_late(:'fourth', null);
select is((select late_minutes::int from public.meetup_responses where user_id = :ana), null, 'and take it back');
select public.set_meetup_late(:'fourth', 30);
select public.respond_meetup(:'fourth', 'cant_go');
select is((select late_minutes::int from public.meetup_responses where user_id = :ana), null, 'changing the answer clears it');
reset role;
select tests.as_user(:dino);
select throws_ok(format($$ select public.set_meetup_late(%L, 15) $$, :'fourth'), 'AX404', null, 'outsiders cannot');
reset role;

select * from finish();
rollback;
