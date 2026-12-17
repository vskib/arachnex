-- ARACHNEX 0027 and 0028 tests (pgTAP): the PIN on a safety thread that is late
-- or has ride details. Rolled back.
--
-- Cast: ana (owner of the circle), ben (member, has a PIN).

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

\set ana '''8e000000-0000-4000-8000-000000000001'''
\set ben '''8e000000-0000-4000-8000-000000000002'''
insert into auth.users (id, email, raw_user_meta_data) values
  (:ana, 'ana27@example.test', '{"username":"t27_ana","display_name":"Ana"}'),
  (:ben, 'ben27@example.test', '{"username":"t27_ben","display_name":"Ben"}');

select tests.as_user(:ana);
select public.create_circle('Pinned') as circle \gset
reset role;
insert into public.circle_members (circle_id, user_id, role) values (:'circle', :ben, 'member');

select tests.as_user(:ben);
select is(public.has_thread_pin(), false, 'nobody starts with a PIN');
select throws_ok($$ select public.set_thread_pin('12ab') $$, 'AX422', null, 'numbers only');
select is(public.set_thread_pin('4821') ->> 'ok', 'true', 'setting one');
select throws_ok($$ select public.set_thread_pin('0000') $$, 'AX422', null, 'replacing it needs the current one');
select throws_ok($$ select * from private.thread_pins $$, '42501', null, 'clients cannot read the hash');

select public.tie_thread(:'circle', 30) as t \gset
select is(public.extend_thread(:'t', 15) ->> 'ok', 'true', 'not late: more time needs no PIN');
reset role;
update public.safety_threads set created_at = now() - interval '2 hours', due_at = now() - interval '1 minute' where id = :'t';

select tests.as_user(:ben);
select throws_ok(format($$ select public.release_thread(%L) $$, :'t'), 'AX423', null, 'late: letting go needs it');
select throws_ok(format($$ select public.extend_thread(%L, 15) $$, :'t'), 'AX423', null, 'late: so does more time');
select throws_ok(format($$ select public.leave_circle(%L) $$, :'circle'), 'AX423', null, 'late: no leaving the circle');
select throws_ok($$ select public.delete_account('t27_ben') $$, 'AX423', null, 'late: no deleting the account');
select throws_ok($$ select public.set_thread_pin(null, '4821') $$, 'AX409', null, 'late: no removing the PIN');

select is(public.release_thread(:'t', '0000') ->> 'tries_left', '4', 'wrong 1');
select is(public.release_thread(:'t', '0000') ->> 'tries_left', '3', 'wrong 2');
select is(public.release_thread(:'t', '0000') ->> 'tries_left', '2', 'wrong 3');
select is(public.release_thread(:'t', '0000') ->> 'tries_left', '1', 'wrong 4');
select is(public.release_thread(:'t', '0000') ->> 'tries_left', '0', 'wrong 5');
select throws_ok(format($$ select public.release_thread(%L, '4821') $$, :'t'), 'AX429', null, 'locked, even with the right PIN');
reset role;
select is((select failed_attempts from private.thread_pins where user_id = :ben), 5, 'the wrong tries were kept');
update private.thread_pins set locked_until = now() - interval '1 second' where user_id = :ben;

select tests.as_user(:ben);
select is(public.extend_thread(:'t', 15, '4821') ->> 'ok', 'true', 'more time with the PIN');
reset role;
update public.safety_threads set due_at = now() - interval '1 minute' where id = :'t';
select tests.as_user(:ben);
select is(public.release_thread(:'t', '4821') ->> 'ok', 'true', 'letting go with the PIN');

-- whoever is checking doesn't need it
select public.tie_thread(:'circle', 30) as t2 \gset
reset role;
update public.safety_threads set created_at = now() - interval '2 hours', due_at = now() - interval '1 minute' where id = :'t2';
select tests.as_user(:ana);
select public.check_on_thread(:'t2');
select is(public.release_thread(:'t2') ->> 'ok', 'true', 'the person checking can confirm they''re safe');
reset role;

-- ride details: the PIN is needed before it's late, and they become add-only
select tests.as_user(:ben);
select public.tie_thread(:'circle', 30) as t3 \gset
select is(public.extend_thread(:'t3', 15) ->> 'ok', 'true', 'no ride, not late: no PIN');
select public.set_thread_ride(:'t3', 'ABC 1234');
select throws_ok(format($$ select public.release_thread(%L) $$, :'t3'), 'AX423', null, 'ride: letting go needs the PIN');
select throws_ok(format($$ select public.extend_thread(%L, 15) $$, :'t3'), 'AX423', null, 'ride: so does more time');
select throws_ok(format($$ select public.set_thread_ride(%L, '', '{}') $$, :'t3'), 'AX409', null, 'ride: cannot be removed');
select throws_ok(format($$ select public.set_thread_ride(%L, 'XYZ 999') $$, :'t3'), 'AX409', null, 'ride: plate cannot be changed');
select lives_ok(format($$ select public.set_thread_ride(%L, null, array[%L]) $$, :'t3',
  '8e000000-0000-4000-8000-000000000002/' || :'t3' || '/11111111-1111-4111-8111-111111111111.jpg'), 'ride: a photo can still be added');
select throws_ok($$ select public.set_thread_pin(null, null, 'whatever') $$, 'AX409', null, 'ride: no password reset either');
select is(public.extend_thread(:'t3', 15, '4821') ->> 'ok', 'true', 'ride: more time with the PIN');
select is(public.release_thread(:'t3', '4821') ->> 'ok', 'true', 'ride: letting go with the PIN');
reset role;

select is((select count(*)::int from pg_proc where proname in ('release_thread', 'extend_thread') and pronamespace = 'public'::regnamespace), 2, 'no old overloads are left');

select * from finish();
rollback;
