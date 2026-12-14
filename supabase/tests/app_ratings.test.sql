begin;
create extension if not exists pgtap;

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

select plan(4);

\set mira '''6e000000-0000-4000-8000-000000000001'''
\set noah '''6e000000-0000-4000-8000-000000000002'''

insert into auth.users (id, email) values (:'mira', 'mira@example.test');
insert into auth.users (id, email) values (:'noah', 'noah@example.test');

select tests.as_user(:'mira');
select public.save_app_rating(5);
select is((select rating from public.app_ratings where user_id = :'mira'), 5, 'a user can create a rating');

select public.save_app_rating(2);
select is((select rating from public.app_ratings where user_id = :'mira'), 2, 'a user can update their rating');

select throws_ok($$ select public.save_app_rating(6) $$, 'AX422', null, 'invalid ratings are rejected');
reset role;

select tests.as_anon();
select throws_ok($$ select public.save_app_rating(4) $$, '42501', null, 'anon cannot call the rating RPC');
reset role;

select * from finish();
rollback;
