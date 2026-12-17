-- ARACHNEX 0020 tests (pgTAP): the developer account, announcements and
-- their push to every device. Rolled back.
--
-- Cast: dev (the developer), uma (user), vic (user). Nobody shares a circle.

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
  perform set_config('request.jwt.claims', '', true);
  perform set_config('role', 'anon', true);
end $$;
grant execute on function tests.as_user(uuid), tests.as_anon() to anon, authenticated;
create function tests.ep(p text) returns text language sql immutable as $$ select 'https://fcm.googleapis.com/fcm/send/' || p $$;
grant execute on function tests.ep(text) to authenticated;

\set dev '''8b000000-0000-4000-8000-000000000001'''
\set uma '''8b000000-0000-4000-8000-000000000002'''
\set vic '''8b000000-0000-4000-8000-000000000003'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:dev, 'dev@example.test', '{"username":"t20_dev","display_name":"Dev"}'),
  (:uma, 'uma@example.test', '{"username":"t20_uma","display_name":"Uma"}'),
  (:vic, 'vic@example.test', '{"username":"t20_vic","display_name":"Vic"}');

insert into private.push_config (function_url, secret) values ('http://127.0.0.1:9/push', repeat('s', 32));
select tests.as_user(:dev);
select public.save_push_subscription(tests.ep('dev'), repeat('B', 87), repeat('a', 22));
reset role;
select tests.as_user(:uma);
select public.save_push_subscription(tests.ep('uma'), repeat('B', 87), repeat('a', 22));
select public.save_app_rating(5, 'Great app');
reset role;
select tests.as_user(:vic);
select public.save_push_subscription(tests.ep('vic'), repeat('B', 87), repeat('a', 22));
reset role;

-- ===========================================================================
-- nobody is the developer by default
-- ===========================================================================
select tests.as_user(:uma);
select is(public.am_i_developer(), false, 'a normal user is not the developer');
select throws_ok($$ select public.send_announcement('Hi', 'Hello') $$, 'AX403', null, 'a normal user cannot send');
select throws_ok($$ select public.delete_announcement(gen_random_uuid()) $$, 'AX403', null, 'nor delete');
select throws_ok($$ select * from public.list_app_feedback() $$, 'AX403', null, 'nor read feedback');
select throws_ok($$ insert into public.announcements (title, message) values ('x', 'y') $$, '42501', null, 'nor write the table');
select throws_ok($$ insert into private.developers values (auth.uid()) $$, '42501', null, 'nor make themselves the developer');
reset role;

select tests.as_anon();
select throws_ok($$ select public.send_announcement('Hi', 'Hello') $$, '42501', null, 'anon cannot call it');
reset role;

-- ===========================================================================
-- the developer
-- ===========================================================================
insert into private.developers (user_id) values (:dev);
select tests.as_user(:dev);
select is(public.am_i_developer(), true, 'the developer is recognised');
select throws_ok($$ select public.send_announcement('Hi', 'x', 'javascript:alert(1)') $$, 'AX422', null, 'a link must be https');
select throws_ok($$ select public.send_announcement(repeat('t', 81), 'x') $$, 'AX422', null, 'a title over 80 is refused');
select throws_ok($$ select public.send_announcement('Hi', repeat('m', 5001)) $$, 'AX422', null, 'a message over 5000 is refused');
select throws_ok($$ select public.send_announcement('   ', 'x') $$, 'AX422', null, 'an empty title is refused');
select public.send_announcement('  New APK  ', 'Version 1.5 is out.', 'https://github.com/vskib/arachnex/releases/latest') as first \gset
select is((select title from public.announcements where id = :'first'), 'New APK', 'it is saved trimmed');
select is(
  (select array_agg(feedback) from public.list_app_feedback()),
  array['Great app'], 'the developer reads rating feedback');
select is((select username from public.list_app_feedback()), 't20_uma', 'with the username');
reset role;

-- ===========================================================================
-- push to every device
-- ===========================================================================
select is((select count(*)::int from private.push_queue where kind = 'announcement'), 1, 'an announcement is queued');
select is(
  (select array_agg(split_part(d ->> 'endpoint', '/send/', 2) order by d ->> 'endpoint')
     from jsonb_array_elements(public.claim_push()) j, jsonb_array_elements(j -> 'to') d),
  array['dev', 'uma', 'vic'], 'it reaches every device, the developer''s too, without a shared circle');
update private.push_queue set claimed_at = now() - interval '2 minutes';
select is((select j -> 'urgent' from jsonb_array_elements(public.claim_push()) j), 'false'::jsonb, 'it is not urgent');
update private.push_queue set claimed_at = now() - interval '2 minutes';
select is(
  (select j -> 'message' from jsonb_array_elements(public.claim_push()) j),
  jsonb_build_object('title', 'New APK', 'body', 'Version 1.5 is out.', 'url', '/', 'tag', 'announcement', 'key', :'first'),
  'the push opens the app; the link stays in the bell');
delete from private.push_queue;

-- everyone can read it
select tests.as_user(:vic);
select is((select count(*)::int from public.announcements where id = :'first'), 1, 'every user can read it');
reset role;

-- deleted before it was sent: nothing goes out
select tests.as_user(:dev);
select public.send_announcement('Oops', 'Wrong one') as second \gset
select public.delete_announcement(:'second');
reset role;
select is(public.claim_push(), '[]'::jsonb, 'a deleted announcement sends nothing');
select is((select count(*)::int from public.announcements where id = :'second'), 0, 'and is gone');

-- pinning: developer only, one at a time, no push
select tests.as_user(:uma);
select throws_ok($$ select public.set_announcement_pin(gen_random_uuid(), true) $$, 'AX403', null, 'a normal user cannot pin');
reset role;
insert into public.announcements (id, title, message, pinned_at)
  values ('8b000000-0000-4000-8000-0000000000aa', 'Old pin', 'x', now());
delete from private.push_queue;
select tests.as_user(:dev);
select public.set_announcement_pin(:'first', true);
select is((select array_agg(id) from public.announcements where pinned_at is not null), array[:'first'::uuid], 'pinning one unpins the other');
select throws_ok($$ select public.set_announcement_pin(gen_random_uuid(), true) $$, 'AX422', null, 'a missing announcement cannot be pinned');
select public.set_announcement_pin(:'first', false);
select is((select count(*)::int from public.announcements where pinned_at is not null), 0, 'and it can be unpinned');
reset role;
select is((select count(*)::int from private.push_queue), 0, 'pinning sends no push');

-- no hourly limit
select tests.as_user(:dev);
select lives_ok($$ select public.send_announcement('Again ' || n, 'x') from generate_series(1, 10) n $$, 'the developer can send as many as they like');
reset role;

select * from finish();
rollback;
