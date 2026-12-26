begin;
select plan(34);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select is(
  (select string_agg(column_name || ':' || data_type || ':' || is_nullable || ':' || column_default, ' ' order by column_name)
     from information_schema.columns
    where table_schema = 'public' and table_name = 'tokens'
      and column_name in ('conditions', 'exhaustion', 'death_successes', 'death_failures', 'stable')),
  'conditions:ARRAY:NO:''{}''::text[] death_failures:smallint:NO:0 death_successes:smallint:NO:0 exhaustion:smallint:NO:0 stable:boolean:NO:false',
  'a token has no conditions, no exhaustion and no death saves at first'
);

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Cueva', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
     "speed_feet":30,"visible_to_party":true,"hidden":false,"conditions":["prone","poisoned"],"exhaustion":2,
     "death_successes":1,"death_failures":2,"stable":true},
    {"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":2,"y":2,"size":1,"category":"medium","label":"Orco",
     "speed_feet":30,"visible_to_party":true,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

select is(
  (select conditions::text || ' ' || exhaustion || ' ' || death_successes || ' ' || death_failures || ' ' || stable
     from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  '{prone,poisoned} 2 1 2 true',
  'a board made with a token that has them keeps them'
);
select is(
  (select conditions::text || ' ' || exhaustion || ' ' || death_successes || ' ' || death_failures || ' ' || stable
     from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '{} 0 0 0 false',
  'a token made with none has none'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":3,"size":1,"category":"medium","label":"Rata",
     "speed_feet":30,"hidden":false,"conditions":["grappled"],"exhaustion":6,"death_successes":3,"death_failures":3,"stable":true},
    {"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":4,"y":4,"size":1,"category":"medium","label":"Lobo",
     "speed_feet":30,"hidden":false}]',
  'AQ==', '{}');
select is(
  (select conditions::text || ' ' || exhaustion || ' ' || death_successes || ' ' || death_failures || ' ' || stable
     from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  '{grappled} 6 3 3 true',
  'placing keeps what a token comes with, up to the most'
);
select is(
  (select conditions::text || ' ' || exhaustion || ' ' || death_successes || ' ' || death_failures || ' ' || stable
     from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  '{} 0 0 0 false',
  'a token placed with none has none'
);

select is(
  public.board_apply_patch((select board_id from made), '22222222-2222-4222-8222-222222222222',
    'foe', false, 'Orco', null, public.tmp_version(), 'AQ==', '{}', 5, 9, array['frightened', 'blinded'], 3),
  public.tmp_version(),
  'the patch with conditions answers the new version of the board'
);
select is(
  (select conditions::text || ' ' || exhaustion || ' ' || hp_current || '/' || hp_max
     from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '{frightened,blinded} 3 5/9',
  'and sets the conditions, the exhaustion and the hit points'
);
select public.board_apply_patch((select board_id from made), '22222222-2222-4222-8222-222222222222',
  'foe', false, 'Orco', null, public.tmp_version(), 'AQ==', '{}', 5, 9, '{}', 0);
select is(
  (select conditions::text || ' ' || exhaustion from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '{} 0',
  'empty conditions and no exhaustion take them away'
);
select public.board_apply_patch((select board_id from made), '22222222-2222-4222-8222-222222222222',
  'foe', false, 'Orco', null, public.tmp_version(), 'AQ==', '{}', 5, 9, array['prone'], 1);
select public.board_apply_patch((select board_id from made), '22222222-2222-4222-8222-222222222222',
  'foe', false, 'Orco', null, public.tmp_version(), 'AQ==', '{}', 4, 9);
select is(
  (select conditions::text || ' ' || exhaustion || ' ' || hp_current from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '{prone} 1 4',
  'the patch from before them leaves them as they are'
);
select public.board_apply_patch((select board_id from made), '11111111-1111-4111-8111-111111111111',
  'party', false, 'Aldara', null, public.tmp_version(), 'AQ==', '{}', null, null, array['prone'], 0);
select is(
  (select death_successes || ' ' || death_failures || ' ' || stable from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  '1 2 true',
  'the patch does not touch the death saves'
);
select public.board_apply_patch((select board_id from made), '11111111-1111-4111-8111-111111111111',
  'party', false, 'Aldara', null, public.tmp_version(), 'AQ==', '{}', 0, 9, array['prone'], 0);
select is(
  (select death_successes || ' ' || death_failures || ' ' || stable from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  '1 2 true',
  'nor when it leaves the token at 0 hit points'
);
select public.board_apply_patch((select board_id from made), '11111111-1111-4111-8111-111111111111',
  'party', false, 'Aldara', null, public.tmp_version(), 'AQ==', '{}', 1, 9, array['prone'], 0);
select is(
  (select death_successes || ' ' || death_failures || ' ' || stable from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  '0 0 false',
  'but a token that is given hit points keeps none of them'
);
update public.tokens set death_successes = 1, death_failures = 2, stable = true where id = '11111111-1111-4111-8111-111111111111';
select throws_ok(
  format($$ select public.board_apply_patch(%L, '22222222-2222-4222-8222-222222222222', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 5, 9, '{}', 0) $$,
    (select board_id from made), public.tmp_version() - 1),
  '40001', null, 'a version the board is not at is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '99999999-9999-4999-8999-999999999999', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 5, 9, '{}', 0) $$,
    (select board_id from made), public.tmp_version()),
  'P0002', null, 'a token that is not on the board is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '22222222-2222-4222-8222-222222222222', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 5, 9, '{}', 7) $$,
    (select board_id from made), public.tmp_version()),
  '23514', null, 'an exhaustion above six is refused'
);

select lives_ok(
  $$ update public.tokens set conditions = array['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p']
       where id = '22222222-2222-4222-8222-222222222222' $$,
  'sixteen conditions are the most that is taken'
);
select throws_ok(
  $$ update public.tokens set conditions = array['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q']
       where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'seventeen are not'
);
select lives_ok(
  $$ update public.tokens set conditions = array['half-cover-2'] where id = '22222222-2222-4222-8222-222222222222' $$,
  'a condition is a slug'
);
select throws_ok(
  $$ update public.tokens set conditions = array['Prone'] where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'one in capitals is refused'
);
select throws_ok(
  $$ update public.tokens set conditions = array['two words'] where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so is one with a space'
);
select throws_ok(
  $$ update public.tokens set conditions = array['-prone'] where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so is one that starts with a dash'
);
select throws_ok(
  $$ update public.tokens set conditions = array['prone', null] where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so is an empty one'
);
select throws_ok(
  $$ update public.tokens set conditions = array[repeat('a', 41)] where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so is one of more than forty characters'
);
select lives_ok(
  $$ update public.tokens set conditions = array[repeat('a', 40)] where id = '22222222-2222-4222-8222-222222222222' $$,
  'and one of forty is taken'
);
select throws_ok(
  $$ update public.tokens set conditions = '{{"a"},{"b"}}' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'conditions are a list, not a table'
);
select throws_ok(
  $$ update public.tokens set death_successes = 4 where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'four death successes are refused'
);
select throws_ok(
  $$ update public.tokens set death_failures = -1 where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a negative count of death failures is refused'
);
select throws_ok(
  $$ update public.tokens set exhaustion = -1 where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a negative exhaustion is refused'
);

select ok(not has_function_privilege('authenticated', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)', 'execute'), 'a person cannot patch a token but through the server');
select ok(has_function_privilege('service_role', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)', 'execute'), 'the server can');

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select conditions from public.tokens $$,
  '42501', null, 'a player asking for the conditions of the tokens is refused: the board function tells them'
);
select throws_ok(
  $$ select death_failures from public.tokens $$,
  '42501', null, 'nor the death saves'
);
select throws_ok(
  $$ update public.tokens set conditions = '{}' $$,
  '42501', null, 'a player cannot set conditions, not even on their own token'
);
select throws_ok(
  $$ update public.tokens set exhaustion = 0 $$,
  '42501', null, 'nor the exhaustion'
);
reset role;

select * from finish();
rollback;
