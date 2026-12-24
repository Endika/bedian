begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

create function pg_temp.play_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.keep(p_place uuid, p_data jsonb) returns void language sql as $$
  insert into public.place_townsfolk (campaign_id, place_id, data)
  values ('a0000000-0000-0000-0000-000000000001', p_place, p_data)
  on conflict (campaign_id, place_id) do update set data = excluded.data;
$$;

select pg_temp.play_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select lives_ok($$ select pg_temp.keep('10000000-0000-0000-0000-000000000001', '{"people":[],"talks":[]}') $$, 'the gm keeps the people of a place');
select lives_ok($$ select pg_temp.keep('10000000-0000-0000-0000-000000000001', '{"people":[1],"talks":[]}') $$, 'and changes them');
select results_eq($$ select data -> 'people' from public.place_townsfolk $$, $$ values ('[1]'::jsonb) $$, 'which they read');
select throws_ok($$ select pg_temp.keep('10000000-0000-0000-0000-000000000001', '[]') $$, '23514', null, 'only an object is kept');
select throws_ok($$ select pg_temp.keep('10000000-0000-0000-0000-000000000001', jsonb_build_object('a', repeat('a', 32768))) $$, '23514', null, 'and no more than 32 KB');
select throws_ok($$ select pg_temp.keep(gen_random_uuid(), '{}') from generate_series(1, 80) $$, '23514', null, 'nor of more places than there may be');

select pg_temp.play_as('dddddddd-dddd-dddd-dddd-dddddddddddd');
select is_empty($$ select 1 from public.place_townsfolk $$, 'a player reads nothing of it');
select throws_ok($$ select pg_temp.keep('10000000-0000-0000-0000-000000000002', '{}') $$, '42501', null, 'nor writes it');

reset role;
delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001';
select is_empty($$ select 1 from public.place_townsfolk $$, 'it goes with the campaign');

select * from finish();
rollback;
