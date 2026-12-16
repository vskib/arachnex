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

select plan(10);

\set mira '''6e000000-0000-4000-8000-000000000001'''
\set noah '''6e000000-0000-4000-8000-000000000002'''

insert into auth.users (id, email, raw_user_meta_data) values (:mira, 'mira@example.test', '{"username":"r17_mira","display_name":"Mira"}');
insert into auth.users (id, email, raw_user_meta_data) values (:noah, 'noah@example.test', '{"username":"r17_noah","display_name":"Noah"}');

select tests.as_user(:mira);
select public.save_app_rating(5);
select is((select rating::int from public.app_ratings where user_id = :mira), 5, 'a user can create a rating');

select public.save_app_rating(2);
select is((select rating::int from public.app_ratings where user_id = :mira), 2, 'a user can update their rating');

select throws_ok($$ select public.save_app_rating(6) $$, 'AX422', null, 'invalid ratings are rejected');
reset role;

select tests.as_anon();
select throws_ok($$ select public.save_app_rating(4) $$, '42501', null, 'anon cannot call the rating RPC');
reset role;

select tests.as_user(:mira);
select public.save_app_rating(4, '  Add dark map tiles  ');
select is((select feedback from public.app_ratings where user_id = :mira), 'Add dark map tiles', 'feedback is saved trimmed');
select public.save_app_rating(2);
select is((select feedback from public.app_ratings where user_id = :mira), 'Add dark map tiles', 'leaving feedback out keeps it (older apps, star taps)');
select public.save_app_rating(4, '');
select is((select feedback from public.app_ratings where user_id = :mira), null, 'empty feedback clears it');
select throws_ok($$ select public.save_app_rating(4, repeat('x', 501)) $$, 'AX422', null, 'feedback over 500 is refused');
select public.save_app_rating(3, 'secret note');
reset role;

select is((select count(*)::int from information_schema.columns
            where table_schema = 'public' and table_name = 'app_ratings_public' and column_name = 'feedback'),
          0, 'the public view has no feedback');

select tests.as_user(:noah);
select is((select count(*)::int from public.app_ratings where user_id = :mira), 0, 'another user cannot read it');
reset role;

select * from finish();
rollback;
