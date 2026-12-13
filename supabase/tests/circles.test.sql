-- ARACHNEX Phase 2 function tests (pgTAP): circles, invitations,
-- membership and sharing consent. Everything is rolled back.
--
-- Cast: olga (owner), adam (admin), mia (member), nate and nina
-- (newcomers), oscar (outsider with his own circle).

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

\set olga  '''0a000000-0000-4000-8000-000000000001'''
\set adam  '''0a000000-0000-4000-8000-000000000002'''
\set mia   '''0a000000-0000-4000-8000-000000000003'''
\set nate  '''0a000000-0000-4000-8000-000000000004'''
\set nina  '''0a000000-0000-4000-8000-000000000005'''
\set oscar '''0a000000-0000-4000-8000-000000000006'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:olga,  'olga@example.test',  '{"username":"olga","display_name":"Olga"}'),
  (:adam,  'adam@example.test',  '{"username":"adam","display_name":"Adam"}'),
  (:mia,   'mia@example.test',   '{"username":"mia","display_name":"Mia"}'),
  (:nate,  'nate@example.test',  '{"username":"nate","display_name":"Nate"}'),
  (:nina,  'nina@example.test',  '{"username":"nina","display_name":"Nina"}'),
  (:oscar, 'oscar@example.test', '{"username":"oscar","display_name":"Oscar"}');

-- ===========================================================================
-- create_circle
-- ===========================================================================
select tests.as_anon();
select throws_ok($$ select public.create_circle('Nope') $$, '42501', null, 'anon cannot call create_circle');
reset role;

select tests.as_user(:olga);
select public.create_circle('  Family  ', 'Our people') as family \gset
select throws_ok($$ select public.create_circle('   ') $$, 'AX422', null, 'blank circle name is rejected');
select throws_ok(format($$ select public.create_circle(%L) $$, repeat('x', 61)), 'AX422', null, 'circle name over 60 chars is rejected');
reset role;

select is((select name from public.circles where id = :'family'), 'Family', 'circle name is trimmed');
select is((select created_by from public.circles where id = :'family'), :olga::uuid, 'creator is taken from the session');
select is(
  (select role || '/' || status from public.circle_members where circle_id = :'family' and user_id = :olga),
  'owner/active', 'creator becomes the active owner');
select is(
  (select enabled from public.location_shares where circle_id = :'family' and user_id = :olga),
  false, 'creating a circle does not turn sharing on');
select is(
  (select count(*)::int from public.activity_logs where circle_id = :'family' and event_type = 'circle_created'),
  1, 'circle creation is logged');

-- owned-circle limit (10)
select tests.as_user(:olga);
do $$ begin for i in 2..10 loop perform public.create_circle('Spare ' || i); end loop; end $$;
select throws_ok($$ select public.create_circle('Eleventh') $$, 'AX429', null, 'a user can own at most 10 circles');
reset role;
delete from public.circles where name like 'Spare %';

-- make adam an admin and mia a member (fixture, as postgres)
insert into public.circle_members (circle_id, user_id, role) values (:'family', :adam, 'admin'), (:'family', :mia, 'member');
insert into public.location_shares (circle_id, user_id) values (:'family', :adam), (:'family', :mia);

select tests.as_user(:oscar);
select public.create_circle('Oscar solo') as solo \gset
reset role;

-- ===========================================================================
-- create_invitation
-- ===========================================================================
select tests.as_user(:mia);
select throws_ok(format($$ select public.create_invitation(%L) $$, :'family'), 'AX403', null, 'plain members cannot create invitations');
reset role;
select tests.as_user(:oscar);
select throws_ok(format($$ select public.create_invitation(%L) $$, :'family'), 'AX403', null, 'outsiders cannot create invitations');
reset role;

select tests.as_user(:olga);
select public.create_invitation(:'family') ->> 'token' as tok1 \gset
select throws_ok(format($$ select public.create_invitation(%L, 0) $$, :'family'), 'AX422', null, 'expiry under 1 hour is rejected');
select throws_ok(format($$ select public.create_invitation(%L, 721) $$, :'family'), 'AX422', null, 'expiry over 30 days is rejected');
select throws_ok(format($$ select public.create_invitation(%L, 24, 0) $$, :'family'), 'AX422', null, 'zero uses is rejected');
select throws_ok(format($$ select public.create_invitation(%L, 24, 51) $$, :'family'), 'AX422', null, 'more than 50 uses is rejected');
reset role;

select ok(:'tok1' ~ '^[A-Za-z0-9_-]{43}$', 'token is 43 url-safe characters (256 bits)');
select is(
  (select count(*)::int from public.circle_invitations where token_hash = extensions.digest(:'tok1', 'sha256')),
  1, 'only the SHA-256 of the token is stored');
select is(
  (select count(*)::int from public.circle_invitations i
    where exists (select 1 from jsonb_each_text(to_jsonb(i)) kv where kv.value like '%' || :'tok1' || '%')),
  0, 'the plain token appears in no column');
select is(
  (select max_uses || '/' || status from public.circle_invitations where token_hash = extensions.digest(:'tok1', 'sha256')),
  '1/active', 'invitations are single-use by default');
select ok(
  (select expires_at between now() + interval '167 hours' and now() + interval '169 hours'
     from public.circle_invitations where token_hash = extensions.digest(:'tok1', 'sha256')),
  'default expiry is 7 days');

select tests.as_user(:adam);
select public.create_invitation(:'family', 24, 2) ->> 'token' as tok_multi \gset
reset role;
select is(
  (select created_by from public.circle_invitations where token_hash = extensions.digest(:'tok_multi', 'sha256')),
  :adam::uuid, 'admins can create invitations');

-- ===========================================================================
-- preview_invitation
-- ===========================================================================
select tests.as_anon();
select throws_ok(format($$ select public.preview_invitation(%L) $$, :'tok1'), '42501', null, 'anon cannot preview invitations');
reset role;

select tests.as_user(:nate);
select is(
  public.preview_invitation(:'tok1') - 'expires_at' - 'circle_id',
  '{"circle_name":"Family","inviter_display_name":"Olga","inviter_username":"olga","member_count":3,"already_member":false}'::jsonb,
  'preview shows circle name, inviter and size');
select throws_ok($$ select public.preview_invitation('not-a-token') $$, 'AX404', null, 'malformed token is not found');
select throws_ok(format($$ select public.preview_invitation(%L) $$, repeat('Z', 43)), 'AX404', null, 'well-formed unknown token is not found');
select is_empty(format($$ select 1 from public.circles where id = %L $$, :'family'), 'previewing does not grant access to the circle');
reset role;

-- ===========================================================================
-- accept_invitation
-- ===========================================================================
select tests.as_user(:nate);
select is(public.accept_invitation(:'tok1') ->> 'already_member', 'false', 'nate accepts the invitation');
select isnt_empty(format($$ select 1 from public.circles where id = %L $$, :'family'), 'after accepting, the circle is visible');
select is(public.accept_invitation(:'tok1') ->> 'already_member', 'true', 'accepting again as a member is harmless');
select is(public.preview_invitation(:'tok1') ->> 'already_member', 'true', 'preview of a used link tells a member he is already in');
reset role;

select is(
  (select role || '/' || status from public.circle_members where circle_id = :'family' and user_id = :nate),
  'member/active', 'invitee joins as a plain active member');
select is(
  (select enabled from public.location_shares where circle_id = :'family' and user_id = :nate),
  false, 'joining does not turn sharing on');
select is(
  (select uses || '/' || status from public.circle_invitations where token_hash = extensions.digest(:'tok1', 'sha256')),
  '1/exhausted', 'single-use invitation is exhausted after one accept (re-accept did not consume)');
select is(
  (select metadata ->> 'display_name' from public.activity_logs where circle_id = :'family' and event_type = 'member_joined' and actor_id = :nate),
  'Nate', 'join is logged with a name snapshot');

select tests.as_user(:nina);
select throws_ok(format($$ select public.accept_invitation(%L) $$, :'tok1'), 'AX412', null, 'a used single-use invitation is rejected');
select throws_ok(format($$ select public.preview_invitation(%L) $$, :'tok1'), 'AX412', null, 'preview of a used invitation is rejected');
select throws_ok(format($$ select public.accept_invitation(%L) $$, repeat('Q', 43)), 'AX404', null, 'unknown token cannot be accepted');
reset role;

-- multi-use: 2 uses
select tests.as_user(:nina);
select is(public.accept_invitation(:'tok_multi') ->> 'already_member', 'false', 'first use of a 2-use invitation');
reset role;
select is(
  (select uses || '/' || status from public.circle_invitations where token_hash = extensions.digest(:'tok_multi', 'sha256')),
  '1/active', 'multi-use invitation stays active until used up');

-- expired invitation (inserted directly with a known token)
insert into public.circle_invitations (circle_id, created_by, token_hash, expires_at, created_at)
values (:'family', :olga, extensions.digest(repeat('e', 43), 'sha256'), now() - interval '1 minute', now() - interval '2 days');
select tests.as_user(:oscar);
select throws_ok(format($$ select public.accept_invitation(%L) $$, repeat('e', 43)), 'AX410', null, 'expired invitation is rejected');
select throws_ok(format($$ select public.preview_invitation(%L) $$, repeat('e', 43)), 'AX410', null, 'expired invitation cannot be previewed');
reset role;

-- codes: a second key to the same invitation
select tests.as_user(:olga);
select public.create_invitation(:'family', 24, 1) as inv \gset
reset role;
select :'inv'::jsonb ->> 'code' as code, :'inv'::jsonb ->> 'token' as code_tok \gset
select ok(:'code' ~ '^[0-9A-HJKMNP-TV-Z]{8}$', 'an invitation also has an 8-character code');
select is(
  (select count(*)::int from public.circle_invitations
    where code_hash = extensions.digest(:'code', 'sha256') and token_hash = extensions.digest(:'code_tok', 'sha256')),
  1, 'only the SHA-256 of the code is stored, on the same invitation as the link');
select tests.as_user(:olga);
select throws_ok($$ select code_hash from public.circle_invitations $$, '42501', null, 'clients cannot read code hashes');
reset role;
select tests.as_user(:oscar);
select is(public.preview_invitation(:'code') ->> 'circle_name', 'Family', 'a code previews the invitation');
select throws_ok($$ select public.accept_invitation('00000000') $$, 'AX404', null, 'an unknown code is not found');
reset role;
select id as code_inv_id from public.circle_invitations where code_hash = extensions.digest(:'code', 'sha256') \gset
select tests.as_user(:olga);
select public.revoke_invitation(:'code_inv_id');
reset role;
select tests.as_user(:oscar);
select throws_ok(format($$ select public.accept_invitation(%L) $$, :'code'), 'AX411', null, 'cancelling an invitation cancels its code too');
reset role;

-- ===========================================================================
-- revoke_invitation
-- ===========================================================================
select id as multi_id from public.circle_invitations where token_hash = extensions.digest(:'tok_multi', 'sha256') \gset
select tests.as_user(:mia);
select throws_ok(format($$ select public.revoke_invitation(%L) $$, :'multi_id'), 'AX404', null, 'plain members cannot revoke invitations');
reset role;
select tests.as_user(:oscar);
select throws_ok(format($$ select public.revoke_invitation(%L) $$, :'multi_id'), 'AX404', null, 'outsiders cannot revoke (and learn nothing)');
reset role;

select tests.as_user(:olga);
select lives_ok(format($$ select public.revoke_invitation(%L) $$, :'multi_id'), 'owner can revoke an invitation');
reset role;
select tests.as_user(:oscar);
select throws_ok(format($$ select public.accept_invitation(%L) $$, :'tok_multi'), 'AX411', null, 'revoked invitation is rejected');
reset role;

-- ===========================================================================
-- set_location_sharing
-- ===========================================================================
select tests.as_user(:mia);
select throws_ok(format($$ select public.set_location_sharing(%L, 'loud') $$, :'family'), 'AX422', null, 'unknown sharing mode is rejected');
select throws_ok(format($$ select public.set_location_sharing(%L, 'paused') $$, :'family'), 'AX409', null, 'cannot pause sharing that is off');
select is(public.set_location_sharing(:'family', 'on'), 'on', 'member turns sharing on');
select is(public.set_location_sharing(:'family', 'on'), 'on', 'turning on twice is idempotent');
reset role;
select is(
  (select count(*)::int from public.activity_logs where actor_id = :mia and event_type = 'sharing_enabled'),
  1, 'idempotent call logs no duplicate activity');
select ok(
  (select enabled and started_at is not null and paused_at is null from public.location_shares where circle_id = :'family' and user_id = :mia),
  'on = enabled with a start time');

insert into public.member_locations (circle_id, user_id, location, recorded_at)
values (:'family', :mia, 'SRID=4326;POINT(121.0 14.6)', now());

select tests.as_user(:olga);
select isnt_empty(format($$ select 1 from public.member_locations where user_id = %L $$, :mia), 'owner sees mia while she shares');
reset role;

select tests.as_user(:mia);
select is(public.set_location_sharing(:'family', 'paused'), 'paused', 'member pauses sharing');
reset role;
select ok(
  (select not enabled and paused_at is not null from public.location_shares where circle_id = :'family' and user_id = :mia),
  'paused = disabled with a pause time');
select tests.as_user(:olga);
select is_empty(format($$ select 1 from public.member_locations where user_id = %L $$, :mia), 'paused location is hidden from others');
reset role;
select is((select count(*)::int from public.member_locations where user_id = :mia), 1, 'paused location is kept (hidden), not deleted');

select tests.as_user(:mia);
select is(public.set_location_sharing(:'family', 'off'), 'off', 'member stops sharing');
reset role;
select is((select count(*)::int from public.member_locations where user_id = :mia), 0, 'stopping deletes the stored location');
select ok(
  (select not enabled and started_at is null and paused_at is null from public.location_shares where circle_id = :'family' and user_id = :mia),
  'off = disabled, no start or pause time');
select set_eq(
  format($$ select event_type from public.activity_logs where actor_id = %L and circle_id = %L $$, :mia, :'family'),
  array['sharing_enabled', 'sharing_paused', 'sharing_stopped'],
  'each sharing change is logged once');

select tests.as_user(:oscar);
select throws_ok(format($$ select public.set_location_sharing(%L, 'on') $$, :'family'), 'AX404', null, 'non-members cannot set sharing for a circle');
reset role;

-- ===========================================================================
-- remove_member
-- ===========================================================================
select tests.as_user(:mia);
select throws_ok(format($$ select public.remove_member(%L, %L) $$, :'family', :nate), 'AX403', null, 'plain members cannot remove anyone');
reset role;
select tests.as_user(:adam);
select throws_ok(format($$ select public.remove_member(%L, %L) $$, :'family', :olga), 'AX403', null, 'admins cannot remove the owner');
select throws_ok(format($$ select public.remove_member(%L, %L) $$, :'family', :adam), 'AX409', null, 'removing yourself is refused (use leave)');
select public.create_invitation(:'family') ->> 'token' as adam_tok \gset
reset role;

-- nate shares and has a location before removal
select tests.as_user(:nate);
select public.set_location_sharing(:'family', 'on');
reset role;
insert into public.member_locations (circle_id, user_id, location, recorded_at)
values (:'family', :nate, 'SRID=4326;POINT(121.0 14.6)', now());

select tests.as_user(:adam);
select lives_ok(format($$ select public.remove_member(%L, %L) $$, :'family', :nate), 'admins can remove plain members');
select throws_ok(format($$ select public.remove_member(%L, %L) $$, :'family', :nate), 'AX404', null, 'removing an already-removed member is not found');
reset role;

select is((select status from public.circle_members where circle_id = :'family' and user_id = :nate), 'removed', 'removed member is marked removed');
select is((select enabled from public.location_shares where circle_id = :'family' and user_id = :nate), false, 'removal turns sharing off');
select is((select count(*)::int from public.member_locations where user_id = :nate), 0, 'removal deletes the stored location');
select is(
  (select metadata ->> 'display_name' from public.activity_logs where event_type = 'member_removed' and metadata ->> 'user_id' = :nate),
  'Nate', 'removal is logged with a name snapshot');

select tests.as_user(:nate);
select is_empty(format($$ select 1 from public.circles where id = %L $$, :'family'), 'removed member loses access to the circle');
reset role;

select tests.as_user(:oscar);
select throws_ok(format($$ select public.remove_member(%L, %L) $$, :'family', :mia), 'AX404', null, 'outsiders cannot remove members');
reset role;

select tests.as_user(:olga);
select lives_ok(format($$ select public.remove_member(%L, %L) $$, :'family', :adam), 'owner can remove an admin');
reset role;
select is(
  (select status from public.circle_invitations where token_hash = extensions.digest(:'adam_tok', 'sha256')),
  'revoked', 'a removed admin''s open invitations are revoked');

-- ===========================================================================
-- rejoin after removal: fresh membership, consent reset
-- ===========================================================================
update public.location_shares set enabled = true, started_at = now() where circle_id = :'family' and user_id = :nate;
select tests.as_user(:olga);
select public.create_invitation(:'family') ->> 'token' as rejoin_tok \gset
reset role;
select tests.as_user(:nate);
select is(public.accept_invitation(:'rejoin_tok') ->> 'already_member', 'false', 'removed member can rejoin with a new invitation');
reset role;
select is(
  (select role || '/' || status from public.circle_members where circle_id = :'family' and user_id = :nate),
  'member/active', 'rejoining restores active plain membership');
select is((select enabled from public.location_shares where circle_id = :'family' and user_id = :nate), false, 'old sharing consent does not carry over on rejoin');

-- ===========================================================================
-- leave_circle
-- ===========================================================================
select tests.as_user(:olga);
select throws_ok(format($$ select public.leave_circle(%L) $$, :'family'), 'AX409', null, 'owner cannot leave while others remain');
reset role;

select tests.as_user(:mia);
select is(public.leave_circle(:'family') ->> 'circle_deleted', 'false', 'member leaves');
select throws_ok(format($$ select public.leave_circle(%L) $$, :'family'), 'AX404', null, 'cannot leave twice');
reset role;
select is((select status from public.circle_members where circle_id = :'family' and user_id = :mia), 'left', 'leaver is marked left');
select is(
  (select metadata ->> 'display_name' from public.activity_logs where event_type = 'member_left' and actor_id = :mia),
  'Mia', 'leaving is logged with a name snapshot');

select tests.as_user(:oscar);
select is(public.leave_circle(:'solo') ->> 'circle_deleted', 'true', 'last member (owner) leaving deletes the circle');
reset role;
select is((select count(*)::int from public.circles where id = :'solo'), 0, 'deleted circle is gone');

-- ===========================================================================
-- API surface
-- ===========================================================================
select tests.as_anon();
select throws_ok($$ select public.accept_invitation('x') $$, '42501', null, 'anon cannot accept invitations');
select throws_ok($$ select public.set_location_sharing(gen_random_uuid(), 'on') $$, '42501', null, 'anon cannot change sharing');
reset role;
select tests.as_user(:olga);
select throws_ok($$ select private.new_invitation_token() $$, '42501', null, 'token generator is not callable by clients');
select throws_ok($$ select private.new_invitation_code() $$, '42501', null, 'code generator is not callable by clients');
select throws_ok($$ select private.detach_member(gen_random_uuid(), gen_random_uuid()) $$, '42501', null, 'internal helpers are not callable by clients');
reset role;

select * from finish();
rollback;
