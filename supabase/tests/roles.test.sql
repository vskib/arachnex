-- Role changes and ownership transfer (pgTAP). Everything is rolled back.
--
-- Cast: olga (owner of Family), adam (admin), mia (member), lena (left),
-- oscar (owns his own circle, not in Family).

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

\set olga  '''0e000000-0000-4000-8000-000000000001'''
\set adam  '''0e000000-0000-4000-8000-000000000002'''
\set mia   '''0e000000-0000-4000-8000-000000000003'''
\set lena  '''0e000000-0000-4000-8000-000000000004'''
\set oscar '''0e000000-0000-4000-8000-000000000005'''

insert into auth.users (id, email, raw_user_meta_data) values
  (:olga,  'olga@roles.test',  '{"username":"rolga","display_name":"Olga"}'),
  (:adam,  'adam@roles.test',  '{"username":"radam","display_name":"Adam"}'),
  (:mia,   'mia@roles.test',   '{"username":"rmia","display_name":"Mia"}'),
  (:lena,  'lena@roles.test',  '{"username":"rlena","display_name":"Lena"}'),
  (:oscar, 'oscar@roles.test', '{"username":"roscar","display_name":"Oscar"}');

select tests.as_user(:olga);
select public.create_circle('Family') as family \gset
reset role;
select tests.as_user(:oscar);
select public.create_circle('Oscars') as oscars \gset
reset role;

insert into public.circle_members (circle_id, user_id, role, status) values
  (:'family', :adam, 'admin', 'active'),
  (:'family', :mia, 'member', 'active'),
  (:'family', :lena, 'member', 'left'),
  (:'oscars', :adam, 'admin', 'active');

create function tests.role_of(p_circle uuid, p_user uuid) returns text language sql as
  $$ select role from public.circle_members where circle_id = p_circle and user_id = p_user $$;

-- ---------------------------------------------------------------------------
-- Who may call
-- ---------------------------------------------------------------------------
select tests.as_anon();
select throws_ok($$ select public.set_member_role(gen_random_uuid(), gen_random_uuid(), 'admin') $$, '42501', null, 'anon cannot change roles');
select throws_ok($$ select public.transfer_ownership(gen_random_uuid(), gen_random_uuid()) $$, '42501', null, 'anon cannot transfer');
reset role;

select tests.as_user(:adam);
select throws_ok(format($$ select public.set_member_role(%L, %L, 'admin') $$, :'family', :mia), 'AX403', null, 'an admin cannot promote');
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :adam), 'AX403', null, 'an admin cannot take ownership');
reset role;

select tests.as_user(:mia);
select throws_ok(format($$ select public.set_member_role(%L, %L, 'member') $$, :'family', :adam), 'AX403', null, 'a member cannot demote');
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :adam), 'AX403', null, 'a member cannot transfer');
reset role;

select tests.as_user(:oscar);
select throws_ok(format($$ select public.set_member_role(%L, %L, 'admin') $$, :'family', :mia), 'AX404', null, 'an outsider cannot see the circle to promote');
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :mia), 'AX404', null, 'an outsider cannot see the circle to transfer');
reset role;

-- ---------------------------------------------------------------------------
-- set_member_role
-- ---------------------------------------------------------------------------
select tests.as_user(:olga);
select lives_ok(format($$ select public.set_member_role(%L, %L, 'admin') $$, :'family', :mia), 'owner promotes a member');
reset role;
select is(tests.role_of(:'family', :mia), 'admin', 'mia is now an admin');
select is(
  (select count(*)::int from public.activity_logs
    where circle_id = :'family' and event_type = 'member_role_changed' and actor_id = :olga
      and metadata @> jsonb_build_object('user_id', :mia::uuid, 'display_name', 'Mia', 'role', 'admin')),
  1, 'the promotion is logged, so other phones refresh');

select tests.as_user(:olga);
select throws_ok(format($$ select public.set_member_role(%L, %L, 'owner') $$, :'family', :mia), 'AX422', null, 'owner is not a role you can set');
select throws_ok(format($$ select public.set_member_role(%L, %L, null) $$, :'family', :mia), 'AX422', null, 'a null role is rejected');
select throws_ok(format($$ select public.set_member_role(%L, %L, 'member') $$, :'family', :olga), 'AX409', null, 'the owner cannot demote themselves');
select throws_ok(format($$ select public.set_member_role(%L, %L, 'admin') $$, :'family', :lena), 'AX404', null, 'someone who left cannot be promoted');
select throws_ok(format($$ select public.set_member_role(%L, %L, 'admin') $$, :'family', :oscar), 'AX404', null, 'a member of another circle cannot be promoted');
reset role;

insert into public.circle_invitations (circle_id, created_by, token_hash, expires_at) values
  (:'family', :adam, sha256('roles-test-family'), now() + interval '1 day'),
  (:'oscars', :adam, sha256('roles-test-oscars'), now() + interval '1 day');

select tests.as_user(:olga);
select lives_ok(format($$ select public.set_member_role(%L, %L, 'member') $$, :'family', :adam), 'owner demotes an admin');
reset role;
select is(tests.role_of(:'family', :adam), 'member', 'adam is now a member');
select is(
  (select count(*)::int from public.activity_logs
    where circle_id = :'family' and event_type = 'member_role_changed' and actor_id = :olga
      and metadata @> jsonb_build_object('user_id', :adam::uuid, 'role', 'member')),
  1, 'the demotion is logged');
select is((select status from public.circle_invitations where token_hash = sha256('roles-test-family')), 'revoked', 'their invitation here is cancelled');
select is((select status from public.circle_invitations where token_hash = sha256('roles-test-oscars')), 'active', 'their invitation to another circle is untouched');

-- ---------------------------------------------------------------------------
-- transfer_ownership
-- ---------------------------------------------------------------------------
select tests.as_user(:olga);
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :olga), 'AX409', null, 'cannot transfer to yourself');
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :lena), 'AX404', null, 'cannot transfer to someone who left');
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :oscar), 'AX404', null, 'cannot transfer to a member of another circle');
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', gen_random_uuid()), 'AX404', null, 'cannot transfer to a stranger');
reset role;

-- mia at the owned-circle limit
select tests.as_user(:mia);
do $$ begin for i in 1..10 loop perform public.create_circle('Mias ' || i); end loop; end $$;
reset role;
select tests.as_user(:olga);
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :mia), 'AX429', null, 'cannot transfer to someone at the circle limit');
reset role;
select is(tests.role_of(:'family', :olga), 'owner', 'a refused transfer leaves the owner in place');
select is(tests.role_of(:'family', :mia), 'admin', 'and leaves the target as they were');
delete from public.circles where name like 'Mias %';

select tests.as_user(:olga);
select lives_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :mia), 'owner transfers the circle');
reset role;
select is(tests.role_of(:'family', :mia), 'owner', 'mia owns the circle');
select is(tests.role_of(:'family', :olga), 'admin', 'olga is now an admin');
select is(
  (select count(*)::int from public.activity_logs
    where circle_id = :'family' and event_type = 'owner_changed' and actor_id is null
      and metadata = jsonb_build_object('user_id', :mia::uuid, 'display_name', 'Mia')),
  1, 'the transfer is logged once, in the shape delete_account uses');

select tests.as_user(:olga);
select throws_ok(format($$ select public.transfer_ownership(%L, %L) $$, :'family', :adam), 'AX403', null, 'the previous owner cannot transfer again');
reset role;
select is(tests.role_of(:'family', :mia), 'owner', 'and mia still owns it');

select * from finish();
rollback;
