-- ARACHNEX 0012 tests (pgTAP): invitation guessing, coming back after being
-- removed, profile photo addresses and files, Realtime deletes.
-- Everything is rolled back.
--
-- Cast: hana (owner), ivan (gets removed), jude (guesses codes).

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
grant execute on all functions in schema tests to anon, authenticated;

\set hana '''5e000000-0000-4000-8000-000000000001'''
\set ivan '''5e000000-0000-4000-8000-000000000002'''
\set jude '''5e000000-0000-4000-8000-000000000003'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:hana, 'hana@example.test', '{"username":"t12_hana","display_name":"Hana","role":"admin","is_admin":true}'),
  (:ivan, 'ivan@example.test', '{"username":"t12_ivan","display_name":"Ivan"}'),
  (:jude, 'jude@example.test', '{"username":"t12_jude","display_name":"Jude"}');

select tests.as_user(:hana);
select public.create_circle('Hardened') as circle \gset
select public.create_invitation(:'circle', 24, 10) as inv \gset
reset role;
select :'inv'::jsonb ->> 'token' as tok, :'inv'::jsonb ->> 'code' as code, :'inv'::jsonb ->> 'id' as inv_id \gset

-- ===========================================================================
-- guessing invitation codes
-- ===========================================================================
select tests.as_user(:jude);
select is(public.preview_invitation('00000000'),
  '{"code":"AX404","message":"Invitation not found","details":null,"hint":null}'::jsonb,
  'a wrong code answers like a raised error');
select is(current_setting('response.status', true), '404', 'and sets the HTTP status');
do $$ begin
  for i in 2..9 loop
    perform case when i % 2 = 0 then public.preview_invitation('0000000' || i) else public.accept_invitation('0000000' || i) end;
  end loop;
end $$;
select is(public.preview_invitation(:'code') ->> 'circle_name', 'Hardened', 'a real code still works after 9 wrong ones');
select public.preview_invitation('0000000A');
select throws_ok(format($$ select public.preview_invitation(%L) $$, :'code'), 'AX429', null, 'after 10 wrong codes even a right one is refused');
select throws_ok(format($$ select public.accept_invitation(%L) $$, :'code'), 'AX429', null, 'accepting is refused too');
select throws_ok($$ select * from private.invitation_misses $$, '42501', null, 'the count is not readable or resettable by clients');
select throws_ok($$ select private.invitation_miss(auth.uid()) $$, '42501', null, 'the counter is not callable by clients');
reset role;

select tests.as_user(:ivan);
select is(public.preview_invitation(:'code') ->> 'circle_name', 'Hardened', 'one person''s wrong codes don''t affect anyone else');
reset role;

update private.invitation_misses set window_start = now() - interval '16 minutes' where user_id = :jude;
select tests.as_user(:jude);
select is(public.preview_invitation(:'code') ->> 'circle_name', 'Hardened', 'the limit lifts after 15 minutes');
select public.preview_invitation('0000000B');
reset role;
select is((select misses from private.invitation_misses where user_id = :jude), 1, 'and counting starts again');

-- ===========================================================================
-- coming back after being removed
-- ===========================================================================
-- All of this runs in one transaction, so move the invitation into the past.
update public.circle_invitations set created_at = now() - interval '1 hour' where id = :'inv_id';
select tests.as_user(:ivan);
select is(public.accept_invitation(:'tok') ->> 'already_member', 'false', 'ivan joins with a 10-use link');
reset role;
select tests.as_user(:hana);
select public.remove_member(:'circle', :ivan);
reset role;
select ok((select removed_at is not null from public.circle_members where user_id = :ivan), 'removal is timed');
select tests.as_user(:ivan);
select throws_ok(format($$ select public.accept_invitation(%L) $$, :'tok'), 'AX411', null, 'a removed member cannot reuse the old link');
select throws_ok(format($$ select public.accept_invitation(%L) $$, :'code'), 'AX411', null, 'nor its code');
select throws_ok(format($$ select public.preview_invitation(%L) $$, :'tok'), 'AX411', null, 'nor preview it');
reset role;
select tests.as_user(:jude);
select is(public.accept_invitation(:'tok') ->> 'already_member', 'false', 'the link still works for others');
select is(public.leave_circle(:'circle') ->> 'circle_deleted', 'false', 'jude leaves');
select is(public.accept_invitation(:'tok') ->> 'already_member', 'false', 'someone who left on their own can come back with it');
reset role;
select tests.as_user(:hana);
select public.create_invitation(:'circle') ->> 'token' as fresh \gset
reset role;
select tests.as_user(:ivan);
select is(public.accept_invitation(:'fresh') ->> 'already_member', 'false', 'a new invitation lets a removed member back in');
reset role;
select ok((select removed_at is null from public.circle_members where user_id = :ivan), 'rejoining clears the removal time');

-- ===========================================================================
-- roles can't be picked at sign-up or changed by clients
-- ===========================================================================
select tests.as_user(:jude);
select throws_ok($$ update public.circle_members set role = 'owner' where user_id = auth.uid() $$, '42501', null, 'members cannot promote themselves');
reset role;
select is((select role from public.circle_members where user_id = :jude), 'member', 'and stay plain members');

-- ===========================================================================
-- profile photos
-- ===========================================================================
select tests.as_user(:jude);
select lives_ok(
  format($$ update public.profiles set avatar_url = 'https://abc.supabase.co/storage/v1/object/public/avatars/%s/00000000-0000-4000-8000-00000000000a.jpg' where id = auth.uid() $$, :jude),
  'a file in your own folder can be your photo');
select lives_ok($$ update public.profiles set avatar_url = null where id = auth.uid() $$, 'a photo can be removed');
select throws_ok(
  $$ update public.profiles set avatar_url = 'https://tracker.example/pixel.jpg' where id = auth.uid() $$,
  '23514', null, 'an address elsewhere is refused');
select throws_ok(
  format($$ update public.profiles set avatar_url = 'https://abc.supabase.co/storage/v1/object/public/avatars/%s/00000000-0000-4000-8000-00000000000a.jpg' where id = auth.uid() $$, :hana),
  '23514', null, 'someone else''s folder is refused');
select throws_ok(
  format($$ update public.profiles set avatar_url = 'https://abc.supabase.co/storage/v1/object/public/avatars/%s/../x/00000000-0000-4000-8000-00000000000a.jpg' where id = auth.uid() $$, :jude),
  '23514', null, 'a path that climbs out is refused');

select throws_ok(
  format($$ insert into storage.objects (bucket_id, name) values ('avatars', '%s/page.html') $$, :jude),
  '42501', null, 'only {uuid}.jpg names can be uploaded');
select lives_ok(
  format($$ insert into storage.objects (bucket_id, name) select 'avatars', '%s/00000000-0000-4000-8000-00000000000' || i || '.jpg' from generate_series(0, 9) i $$, :jude),
  'ten files fit');
select throws_ok(
  format($$ insert into storage.objects (bucket_id, name) values ('avatars', '%s/00000000-0000-4000-8000-00000000000a.jpg') $$, :jude),
  '42501', null, 'an eleventh file is refused');
reset role;

-- ===========================================================================
-- Realtime and function privileges
-- ===========================================================================
select is(
  (select pubinsert and pubupdate and not pubdelete and not pubtruncate from pg_publication where pubname = 'supabase_realtime'),
  true, 'deletes, which RLS cannot filter, are not broadcast');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon can call no security definer function');
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private') and p.prosecdef
      and not coalesce(p.proconfig::text like '%search_path=%', false)),
  0, 'every security definer function pins its search_path');

select * from finish();
rollback;
