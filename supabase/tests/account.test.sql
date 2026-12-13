-- ARACHNEX Phase 5 tests (pgTAP): settings, avatars, account deletion.
-- Everything is rolled back.
--
-- Cast: eva owns Family (with fay admin, gus member) and Alone (only her).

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

\set eva '''4d000000-0000-4000-8000-000000000001'''
\set fay '''4d000000-0000-4000-8000-000000000002'''
\set gus '''4d000000-0000-4000-8000-000000000003'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:eva, 'eva@example.test', '{"username":"t5_eva","display_name":"Eva"}'),
  (:fay, 'fay@example.test', '{"username":"t5_fay","display_name":"Fay"}'),
  (:gus, 'gus@example.test', '{"username":"t5_gus","display_name":"Gus"}');

select tests.as_user(:eva);
select public.create_circle('Family') as family \gset
select public.create_circle('Alone') as alone \gset
reset role;
-- gus joined first, but fay is an admin: the admin takes over.
insert into public.circle_members (circle_id, user_id, role, joined_at) values
  (:'family', :gus, 'member', now() - interval '2 days'),
  (:'family', :fay, 'admin', now() - interval '1 day');

-- ===========================================================================
-- settings
-- ===========================================================================
select tests.as_user(:eva);
select lives_ok(
  format($$ insert into public.user_settings (user_id, notify_check_ins) values (%L, false) $$, :eva), 'you can save your settings');
select throws_ok(
  format($$ insert into public.user_settings (user_id) values (%L) $$, :fay), '42501', null, 'you cannot create settings for someone else');
reset role;
select tests.as_user(:fay);
select is_empty($$ select 1 from public.user_settings $$, 'fellow members cannot read your settings');
reset role;
select tests.as_anon();
select throws_ok($$ select 1 from public.user_settings $$, '42501', null, 'anon cannot read settings');
reset role;

-- ===========================================================================
-- avatars
-- ===========================================================================
select is(
  (select file_size_limit || ' ' || allowed_mime_types[1] from storage.buckets where id = 'avatars'),
  '524288 image/jpeg', 'the avatars bucket limits size and type');
select tests.as_user(:eva);
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name) values ('avatars', %L || '/00000000-0000-4000-8000-00000000000a.jpg') $$, :eva), 'you can upload to your own folder');
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name) values ('avatars', %L || '/00000000-0000-4000-8000-00000000000a.jpg') $$, :fay),
  '42501', null, 'you cannot upload to someone else''s folder');
reset role;
select tests.as_user(:fay);
select is_empty($$ select 1 from storage.objects where bucket_id = 'avatars' $$, 'you cannot list other people''s files');
reset role;

-- ===========================================================================
-- delete_account
-- ===========================================================================
select tests.as_anon();
select throws_ok($$ select public.delete_account('t5_eva') $$, '42501', null, 'anon cannot delete accounts');
reset role;

select tests.as_user(:eva);
select public.set_location_sharing(:'family', 'on');
select public.submit_location(14.5, 121.0, 10, now());
select public.check_in(:'family', 'private note');
select public.create_sos(:'family') ->> 'id' as sos \gset
reset role;
select tests.as_user(:gus);
select public.acknowledge_sos(:'sos');
reset role;

select tests.as_user(:eva);
select throws_ok($$ select public.delete_account('t5_fay') $$, 'AX422', null, 'the typed username must match');
select throws_ok($$ select public.delete_account(null) $$, 'AX422', null, 'a missing confirmation is refused');
select lives_ok($$ select public.delete_account(' T5_Eva ') $$, 'the account can be deleted');
reset role;

select is((select count(*)::int from auth.users where id = :eva), 0, 'the sign-in is gone');
select is((select count(*)::int from public.profiles where id = :eva), 0, 'the profile is gone');
select is((select count(*)::int from public.member_locations where user_id = :eva), 0, 'stored locations are gone');
select is((select count(*)::int from public.sos_alerts where id = :'sos'), 0, 'alerts are gone');
select is((select count(*)::int from public.user_settings where user_id = :eva), 0, 'settings are gone');
select is((select count(*)::int from public.circles where id = :'alone'), 0, 'a circle with nobody else is deleted');
select is((select count(*)::int from public.circles where id = :'family'), 1, 'a circle with other members survives');
select results_eq(
  format($$ select user_id, role from public.circle_members where circle_id = %L and status = 'active' order by role $$, :'family'),
  format($$ values (%L::uuid, 'member'::text), (%L::uuid, 'owner'::text) $$, :gus, :fay),
  'the admin takes over ahead of the longer-standing member');
select is(
  (select count(*)::int from public.activity_logs
    where circle_id = :'family' and (metadata::text ilike '%eva%' or metadata::text like '%private note%')),
  0, 'no activity entry still names the deleted person or holds their note');
select set_eq(
  format($$ select event_type from public.activity_logs where circle_id = %L $$, :'family'),
  array['owner_changed', 'member_left'], 'the circle is told about the change');

select * from finish();
rollback;
