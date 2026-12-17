begin;
select plan(23);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'public' and table_name = 'tokens' and column_name in ('hp_current', 'hp_max')
      and is_nullable = 'YES' and data_type = 'integer'),
  2,
  'a token may have no hit points'
);

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Cueva', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"foe","x":1,"y":1,"size":1,"category":"medium","label":"Orco",
     "speed_feet":30,"visible_to_party":true,"hidden":false,"hp_current":15,"hp_max":15},
    {"id":"22222222-2222-4222-8222-222222222222","side":"party","x":2,"y":2,"size":1,"category":"medium","label":"Aldara",
     "speed_feet":30,"visible_to_party":true,"hidden":false,"hp_current":-3,"hp_max":20},
    {"id":"33333333-3333-4333-8333-333333333333","side":"neutral","x":3,"y":3,"size":1,"category":"medium","label":"Posadero",
     "speed_feet":30,"visible_to_party":true,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

select is(
  (select hp_current || '/' || hp_max from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  '15/15',
  'a board made with a token that has hit points keeps them'
);
select is(
  (select hp_current || '/' || hp_max from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '-3/20',
  'a token may be below zero'
);
select ok(
  (select hp_current is null and hp_max is null from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  'a token made with none has none'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":4,"y":4,"size":1,"category":"medium",
     "label":"Goblin","speed_feet":30,"visible_to_party":false,"hidden":false,"hp_current":7,"hp_max":10},
    {"id":"55555555-5555-4555-8555-555555555555","side":"foe","x":5,"y":5,"size":1,"category":"medium",
     "label":"Rata","speed_feet":30,"visible_to_party":false,"hidden":false}]',
  'AQ==', '{}');
select is(
  (select hp_current || '/' || hp_max from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  '7/10',
  'placing keeps the hit points of a token'
);
select ok(
  (select hp_current is null and hp_max is null from public.tokens where id = '55555555-5555-4555-8555-555555555555'),
  'a token placed with none has none'
);

select public.board_apply_patch((select board_id from made), '44444444-4444-4444-8444-444444444444',
  'foe', false, 'Goblin', null, public.tmp_version(), 'AQ==', '{}', 3, 10);
select is(
  (select hp_current || '/' || hp_max from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  '3/10',
  'the patch sets the hit points'
);
select public.board_apply_patch((select board_id from made), '44444444-4444-4444-8444-444444444444',
  'foe', false, 'Goblin', null, public.tmp_version(), 'AQ==', '{}', null, null);
select ok(
  (select hp_current is null and hp_max is null from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  'the patch takes them away with none'
);
select public.board_apply_patch((select board_id from made), '44444444-4444-4444-8444-444444444444',
  'foe', false, 'Goblin', null, public.tmp_version(), 'AQ==', '{}');
select ok(
  (select hp_current is null and hp_max is null from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  'a caller that does not know hit points leaves the token with none'
);

select throws_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 5, null) $$,
    (select board_id from made), public.tmp_version()),
  '23514', null, 'a current value with no maximum is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', null, 5) $$,
    (select board_id from made), public.tmp_version()),
  '23514', null, 'a maximum with no current value is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 0, 0) $$,
    (select board_id from made), public.tmp_version()),
  '23514', null, 'a maximum of zero is refused'
);
select lives_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 1, 1) $$,
    (select board_id from made), public.tmp_version()),
  'a maximum of one is accepted'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 10000, 10000) $$,
    (select board_id from made), public.tmp_version()),
  '23514', null, 'a maximum of ten thousand is refused'
);
select lives_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 9999, 9999) $$,
    (select board_id from made), public.tmp_version()),
  'a maximum of 9999 is accepted'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', 10, 9) $$,
    (select board_id from made), public.tmp_version()),
  '23514', null, 'more than the maximum is refused'
);
select lives_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', -9999, 9) $$,
    (select board_id from made), public.tmp_version()),
  'minus 9999 is accepted'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, %s, 'AQ==', '{}', -10000, 9) $$,
    (select board_id from made), public.tmp_version()),
  '23514', null, 'minus ten thousand is refused'
);

select ok(
  (select bool_and(prosecdef and proconfig = array['search_path=""']) from pg_proc where oid in (
     'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)'::regprocedure,
     'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])'::regprocedure,
     'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int)'::regprocedure))
  and has_function_privilege('service_role', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int)', 'execute')
  and not has_function_privilege('authenticated', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int)', 'execute')
  and not has_function_privilege('authenticated', 'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])', 'execute')
  and not has_function_privilege('authenticated', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int)', 'execute'),
  'only the server sets hit points: the functions keep their empty search path and their grants'
);

select ok(
  not has_column_privilege('authenticated', 'public.tokens', 'hp_current', 'select')
  and not has_column_privilege('authenticated', 'public.tokens', 'hp_max', 'select')
  and not has_column_privilege('authenticated', 'public.tokens', 'hp_current', 'update')
  and not has_column_privilege('authenticated', 'public.tokens', 'hp_max', 'update')
  and has_column_privilege('authenticated', 'public.tokens', 'label', 'select'),
  'nobody who is not the server reads or writes the hit points of a token by the table'
);

select set_config('tmp.board', (select board_id::text from made), true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select hp_current, hp_max from public.tokens $$,
  '42501', null, 'a player asking for the hit points of the tokens is refused: the numbers of a foe never reach them'
);
select throws_ok(
  $$ update public.tokens set hp_current = 99, hp_max = 99 $$,
  '42501', null, 'a player cannot set hit points'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, '11111111-1111-4111-8111-111111111111', 'foe', false, 'Orco', null, 1, 'AQ==', '{}', 1, 1) $$,
    current_setting('tmp.board')),
  '42501', null, 'nor through the function of the game master'
);
reset role;

select * from finish();
rollback;
