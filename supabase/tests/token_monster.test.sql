begin;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

select is(
  (select is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'tokens' and column_name = 'monster_id'),
  'YES',
  'a token may have no creature'
);

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Cueva', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"foe","x":1,"y":1,"size":1,"category":"medium","label":"Araña",
     "speed_feet":30,"visible_to_party":false,"hidden":false,"monster_id":"giant-spider"},
    {"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":2,"y":2,"size":1,"category":"medium","label":"Orco",
     "speed_feet":30,"visible_to_party":false,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

select is(
  (select monster_id from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'giant-spider',
  'a board made with a token of the bestiary keeps its creature'
);
select is(
  (select monster_id from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  null,
  'a token made with no creature has none'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":3,"size":1,"category":"medium",
     "label":"Goblin","speed_feet":30,"visible_to_party":false,"hidden":false,"monster_id":"goblin-warrior"},
    {"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":4,"y":4,"size":1,"category":"medium",
     "label":"Rata","speed_feet":30,"visible_to_party":false,"hidden":false}]',
  'AQ==', '{}');

select is(
  (select monster_id from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  'goblin-warrior',
  'placing keeps the creature of a token of the bestiary'
);
select is(
  (select monster_id from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  null,
  'a token placed with no creature has none'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"55555555-5555-4555-8555-555555555555","side":"foe","x":5,"y":5,"size":1,"category":"medium",
     "label":"Goblin","speed_feet":30,"visible_to_party":false,"hidden":false,"monster_id":"goblin-warrior",
     "copy_of":"33333333-3333-4333-8333-333333333333"}]',
  'AQ==', '{}');
select is(
  (select monster_id from public.tokens where id = '55555555-5555-4555-8555-555555555555'),
  'goblin-warrior',
  'an illusory copy is the same creature as its original'
);

select public.board_apply_patch((select board_id from made), '33333333-3333-4333-8333-333333333333',
  'foe', true, 'Goblin jefe', null, public.tmp_version(), 'AQ==', '{}', null, null, '{}', 0);
select is(
  (select monster_id from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  'goblin-warrior',
  'renaming a token leaves its creature as it was'
);

select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"66666666-6666-4666-8666-666666666666","side":"foe","x":6,"y":6,
    "size":1,"category":"medium","label":"Eco","speed_feet":30,"visible_to_party":false,"hidden":false,
    "monster_id":"Giant Spider"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'a creature is a slug, not free text'
);
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"77777777-7777-4777-8777-777777777777","side":"foe","x":7,"y":7,
    "size":1,"category":"medium","label":"Eco","speed_feet":30,"visible_to_party":false,"hidden":false,
    "monster_id":""}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'an empty creature is refused'
);
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"88888888-8888-4888-8888-888888888888","side":"foe","x":8,"y":8,
    "size":1,"category":"medium","label":"Eco","speed_feet":30,"visible_to_party":false,"hidden":false,
    "monster_id":"%s"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version(), repeat('a', 61)),
  '23514',
  null,
  'a creature of sixty-one characters is refused'
);
select lives_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"99999999-9999-4999-8999-999999999999","side":"foe","x":9,"y":9,
    "size":1,"category":"medium","label":"Eco","speed_feet":30,"visible_to_party":false,"hidden":false,
    "monster_id":"%s"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version(), repeat('a', 60)),
  'a creature of sixty characters is accepted'
);

select ok(
  (select bool_and(prosecdef and proconfig = array['search_path=""'])
     from pg_proc where oid in (
       'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)'::regprocedure,
       'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])'::regprocedure))
  and has_function_privilege('service_role', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
  and has_function_privilege('service_role', 'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])', 'execute')
  and not has_function_privilege('authenticated', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])', 'execute'),
  'the rewritten functions keep their empty search path and their grants'
);

select ok(
  not has_column_privilege('authenticated', 'public.tokens', 'monster_id', 'select')
  and has_column_privilege('authenticated', 'public.tokens', 'label', 'select')
  and has_column_privilege('authenticated', 'public.tokens', 'darkvision_feet', 'select')
  and has_column_privilege('service_role', 'public.tokens', 'monster_id', 'select'),
  'a player reads every column of a token but its creature'
);

set local role authenticated;
select throws_ok(
  $$ select monster_id from public.tokens $$,
  '42501',
  null,
  'a player asking for the creature of a token is refused'
);
reset role;

select * from finish();
rollback;
