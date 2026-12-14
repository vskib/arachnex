-- ARACHNEX 0014 tests (pgTAP): push devices, queue and messages. Rolled back.
--
-- Cast: pia (owner), quin (member), rosa (member), sam (outsider).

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
grant execute on function tests.as_user(uuid) to anon, authenticated;
create function tests.ep(p text) returns text language sql immutable as $$ select 'https://fcm.googleapis.com/fcm/send/' || p $$;
grant execute on function tests.ep(text) to authenticated;
-- Claims everything and says who would get what: "title -> device,device".
create function tests.claim() returns text[] language sql as $$
  select array(
    select (j -> 'message' ->> 'title') || ' -> '
           || (select string_agg(split_part(d ->> 'endpoint', '/send/', 2), ',' order by d ->> 'endpoint') from jsonb_array_elements(j -> 'to') d)
      from jsonb_array_elements(public.claim_push()) j order by 1)
$$;

\set pia  '''7a000000-0000-4000-8000-000000000001'''
\set quin '''7a000000-0000-4000-8000-000000000002'''
\set rosa '''7a000000-0000-4000-8000-000000000003'''
\set sam  '''7a000000-0000-4000-8000-000000000004'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:pia,  'pia@example.test',  '{"username":"t14_pia","display_name":"Pia"}'),
  (:quin, 'quin@example.test', '{"username":"t14_quin","display_name":"Quin"}'),
  (:rosa, 'rosa@example.test', '{"username":"t14_rosa","display_name":"Rosa"}'),
  (:sam,  'sam@example.test',  '{"username":"t14_sam","display_name":"Sam"}');
select tests.as_user(:pia);
select public.create_circle('Pushed') as circle \gset
reset role;
insert into public.circle_members (circle_id, user_id) values (:'circle', :quin), (:'circle', :rosa);
insert into public.location_shares (circle_id, user_id) values (:'circle', :quin), (:'circle', :rosa);


-- ===========================================================================
-- before push is set up
-- ===========================================================================
select tests.as_user(:quin);
select public.create_sos(:'circle') ->> 'id' as early \gset
select public.close_sos(:'early', 'cancelled');
reset role;
select is((select count(*)::int from private.push_queue), 0, 'nothing piles up while push is not set up');
insert into private.push_config (function_url, secret) values ('http://127.0.0.1:9/push', repeat('s', 32));

-- ===========================================================================
-- devices
-- ===========================================================================
select tests.as_user(:pia);
select lives_ok(format($$ select public.save_push_subscription(tests.ep('pia'), repeat('B', 87), repeat('a', 22)) $$), 'you can register this device');
select throws_ok($$ select public.save_push_subscription('https://internal.example/x', repeat('B', 87), repeat('a', 22)) $$, 'AX422', null, 'an address that is no push service is refused');
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com.evil.example/x', repeat('B', 87), repeat('a', 22)) $$, 'AX422', null, 'nor a lookalike');
select throws_ok($$ select public.save_push_subscription('https://fcm.googleapis.com@evil.example/x', repeat('B', 87), repeat('a', 22)) $$, 'AX422', null, 'nor one hidden behind a user name');
select throws_ok($$ select public.save_push_subscription('http://fcm.googleapis.com/x', repeat('B', 87), repeat('a', 22)) $$, 'AX422', null, 'nor without encryption');
select throws_ok($$ select public.save_push_subscription(tests.ep('x'), 'short', repeat('a', 22)) $$, 'AX422', null, 'malformed keys are refused');
select throws_ok($$ select * from public.push_subscriptions $$, '42501', null, 'devices are not readable');
select throws_ok($$ select public.claim_push() $$, '42501', null, 'people cannot read the queue');
select throws_ok($$ select public.finish_push(gen_random_uuid(), '{}', '{}') $$, '42501', null, 'nor empty it');
select throws_ok($$ select secret from private.push_config $$, '42501', null, 'nor read the password');
reset role;
select tests.as_user(:quin);
select public.save_push_subscription(tests.ep('quin'), repeat('B', 87), repeat('a', 22));
select public.delete_push_subscription(tests.ep('pia'));
reset role;
select is((select count(*)::int from public.push_subscriptions), 2, 'you cannot remove someone else''s device');
select tests.as_user(:rosa);
select public.save_push_subscription(tests.ep('rosa'), repeat('B', 87), repeat('a', 22));
reset role;
select tests.as_user(:sam);
select public.save_push_subscription(tests.ep('sam'), repeat('B', 87), repeat('a', 22));
reset role;

-- ===========================================================================
-- SOS
-- ===========================================================================
select tests.as_user(:quin);
select public.create_sos(:'circle') ->> 'id' as sos \gset
reset role;
select is((select count(*)::int from private.push_queue where kind = 'sos'), 1, 'an SOS is queued');
select is(tests.claim(), array['SOS from Quin -> pia,rosa'], 'for everyone else in the circle, and nobody outside it');
select is(tests.claim(), '{}', 'and is not taken twice');

-- one device failed, one is gone
select public.finish_push(
  (select id from private.push_queue),
  array(select id from public.push_subscriptions where endpoint = tests.ep('rosa')),
  array(select id from public.push_subscriptions where endpoint = tests.ep('pia')));
select is((select count(*)::int from public.push_subscriptions where endpoint = tests.ep('pia')), 0, 'a device that no longer exists is removed');
update private.push_queue set claimed_at = now() - interval '2 minutes';
select is(tests.claim(), array['SOS from Quin -> rosa'], 'only the device that failed is tried again');
select public.finish_push((select id from private.push_queue), '{}', '{}');
select is((select count(*)::int from private.push_queue), 0, 'nothing is kept once sent');
select tests.as_user(:pia);
select public.save_push_subscription(tests.ep('pia'), repeat('B', 87), repeat('a', 22));
reset role;

-- closed before it could be sent
select tests.as_user(:quin);
select public.close_sos(:'sos', 'resolved');
select public.create_sos(:'circle') ->> 'id' as sos2 \gset
select public.close_sos(:'sos2', 'cancelled');
reset role;
select is(tests.claim(), '{}', 'an SOS that was already closed sends nothing');
select is((select count(*)::int from private.push_queue), 0, 'and leaves the queue');

-- a broken set-up must not stop an SOS
alter table private.push_queue add constraint broken check (kind <> 'sos') not valid;
select tests.as_user(:rosa);
select lives_ok(format($$ select public.create_sos(%L) $$, :'circle'), 'an SOS is saved even if it cannot be queued');
reset role;
select is((select count(*)::int from public.sos_alerts where created_by = :rosa and status = 'active'), 1, 'and is there');
alter table private.push_queue drop constraint broken;

-- ===========================================================================
-- threads
-- ===========================================================================
select tests.as_user(:quin);
select public.tie_thread(:'circle', 60) as thread \gset
reset role;
select private.push_tick();
select is(tests.claim(), '{}', 'a thread with time left says nothing');
update public.safety_threads set created_at = now() - interval '51 minutes', due_at = now() + interval '9 minutes';
select private.push_tick();
select private.push_tick();
select is(tests.claim(), array['Are you there yet? -> quin'], 'its owner is reminded shortly before, once');
delete from private.push_queue;
update public.safety_threads set due_at = now() - interval '1 second';
select private.push_tick();
select private.push_tick();
select is(tests.claim(), array['Quin’s thread snapped -> pia,rosa'], 'the circle hears when it snaps, once');
delete from private.push_queue;
select tests.as_user(:quin);
select public.extend_thread(:'thread', 30);
reset role;
update public.safety_threads set due_at = now() - interval '2 seconds';
select private.push_tick();
select tests.as_user(:quin);
select public.release_thread(:'thread');
reset role;
select is(tests.claim(), '{}', 'a thread let go before sending says nothing');

-- ===========================================================================
-- places
-- ===========================================================================
select tests.as_user(:pia);
select public.add_place(:'circle', 'Home', 14.5, 121.0) as home \gset
reset role;
select tests.as_user(:quin);
select public.set_location_sharing(:'circle', 'on');
select public.set_place_alerts(:'circle', true);
reset role;
insert into public.user_settings (user_id, notify_places) values (:rosa, false);
insert into public.place_alerts (circle_id, user_id, place_id, kind) values (:'circle', :quin, :'home', 'arrived');
update public.place_alerts set kind = 'left';
select is(tests.claim(), array['Quin left Home -> pia'], 'only the latest is sent, and not to someone who muted it');
delete from private.push_queue;
update public.place_alerts set kind = 'arrived';
select tests.as_user(:quin);
select public.set_location_sharing(:'circle', 'paused');
reset role;
select is(tests.claim(), '{}', 'pausing before it is sent stops it');

-- ===========================================================================
-- limits, sharing a device, leaving
-- ===========================================================================
select tests.as_user(:sam);
select public.save_push_subscription(tests.ep('rosa'), repeat('B', 87), repeat('a', 22));
reset role;
select is((select user_id from public.push_subscriptions where endpoint = tests.ep('rosa')), :sam::uuid, 'a device follows whoever is signed in on it');
select tests.as_user(:sam);
do $$ begin for i in 1..12 loop perform public.save_push_subscription(tests.ep('sam' || i), repeat('B', 87), repeat('a', 22)); end loop; end $$;
reset role;
select is((select count(*)::int from public.push_subscriptions where user_id = :sam), 10, 'ten devices at most');
select tests.as_user(:sam);
select lives_ok($$ select public.delete_account('t14_sam') $$, 'the account can be deleted');
reset role;
select is((select count(*)::int from public.push_subscriptions where user_id = :sam), 0, 'and its devices go with it');

select tests.as_user(:pia);
select public.create_sos(:'circle');
select public.remove_member(:'circle', :quin);
reset role;
select is(tests.claim(), '{}', 'someone removed before it is sent no longer gets it');

-- ===========================================================================
-- the Android app
-- ===========================================================================
select tests.as_user(:rosa);
select lives_ok($$ select public.save_native_push(repeat('r', 140)) $$, 'an Android phone can be registered');
select throws_ok($$ select public.save_native_push('short') $$, 'AX422', null, 'a malformed token is refused');
select throws_ok($$ select public.save_native_push(repeat('r', 140) || '/../x') $$, 'AX422', null, 'and so is one that is more than a token');
select throws_ok($$ select public.save_native_push(null) $$, 'AX422', null, 'or none at all');
select throws_ok($$ select public.save_push_subscription(tests.ep('nokeys'), null, null) $$, 'AX422', null, 'a browser still needs its keys');
reset role;
-- Pia's SOS from above is still open
select private.queue_push('sos', circle_id, created_by, id) from public.sos_alerts where created_by = :pia and status = 'active';
select is(
  (select count(*)::int from jsonb_array_elements(public.claim_push()) j, jsonb_array_elements(j -> 'to') d
    where d ->> 'endpoint' = 'fcm:' || repeat('r', 140) and (j ->> 'urgent')::boolean),
  1, 'it gets an SOS');
select tests.as_user(:rosa);
select public.delete_push_subscription('fcm:' || repeat('r', 140));
reset role;
select is((select count(*)::int from public.push_subscriptions where endpoint like 'fcm:%'), 0, 'and can be removed');
set local role anon;
select throws_ok($$ select public.save_native_push(repeat('r', 140)) $$, '42501', null, 'signed-out people cannot register one');
reset role;

select * from finish();
rollback;
