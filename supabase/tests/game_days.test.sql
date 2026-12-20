begin;
select plan(44);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c8000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Dias', 'srd-5.2', 'campaign', 'humano'),
  ('c8000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Otra', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('c8000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c8c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":5,"temporary":3}}'),
  ('c8c00000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Bruno","hitPoints":{"current":9,"temporary":0}}'),
  ('c8c00000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Suplente","hitPoints":{"current":1,"temporary":0}}');

create temp table made on commit drop as
select
  (public.board_create(
    'c8000000-0000-0000-0000-000000000001', 'Posada', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c8c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c8c00000-0000-0000-0000-000000000002","x":2,"y":2,"size":1,"category":"medium","label":"Bruno",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as first_board,
  (public.board_create(
    'c8000000-0000-0000-0000-000000000001', 'Bosque', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"33333333-3333-4333-8333-333333333333","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c8c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as second_board;
update public.tokens set exhaustion = 2 where character_id = 'c8c00000-0000-0000-0000-000000000001';

create function pg_temp.version(p_board uuid) returns int language sql as $$
  select version from public.boards where id = p_board
$$;
create function pg_temp.stamp(p_character text) returns text language sql as $$
  select updated_at::text from public.characters where id = p_character::uuid
$$;
create function pg_temp.boards(p_tokens_first jsonb, p_tokens_second jsonb) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('id', (select first_board from made), 'version', pg_temp.version((select first_board from made)),
      'tokens', p_tokens_first),
    jsonb_build_object('id', (select second_board from made), 'version', pg_temp.version((select second_board from made)),
      'tokens', p_tokens_second))
$$;
create function pg_temp.sheets() returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('character_id', 'c8c00000-0000-0000-0000-000000000001', 'updated_at', pg_temp.stamp('c8c00000-0000-0000-0000-000000000001'), 'current', 20, 'temporary', 0),
    jsonb_build_object('character_id', 'c8c00000-0000-0000-0000-000000000002', 'updated_at', pg_temp.stamp('c8c00000-0000-0000-0000-000000000002')))
$$;
create function pg_temp.line(p_day int) returns jsonb language sql as $$
  select jsonb_build_object(
    'actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'kind', 'rest', 'visibility', 'all',
    'body', jsonb_build_object('what', 'long', 'day', p_day, 'who', jsonb_build_array(
      jsonb_build_object('name', 'Aldara', 'hp', 15, 'exhaustion', jsonb_build_object('from', 2, 'to', 1)))))
$$;
create function pg_temp.rest(p_key text, p_day int, p_boards jsonb, p_sheets jsonb, p_wear jsonb) returns jsonb language sql as $$
  select public.rest_apply('c8000000-0000-0000-0000-000000000001', p_key::uuid, p_day, p_boards, p_sheets, p_wear, pg_temp.line(p_day))
$$;
create function pg_temp.tired() returns jsonb language sql as $$
  select '[{"id":"11111111-1111-4111-8111-111111111111","exhaustion":1}]'::jsonb
$$;
create function pg_temp.tired_too() returns jsonb language sql as $$
  select '[{"id":"33333333-3333-4333-8333-333333333333","exhaustion":1}]'::jsonb
$$;
create function pg_temp.hp(p_character text) returns text language sql as $$
  select data #>> '{hitPoints,current}' from public.characters where id = p_character::uuid
$$;

-- Nobody but the server reaches it.
select ok(not has_function_privilege('authenticated', 'public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)', 'execute'),
  'a person cannot rest the table');
select ok(not has_function_privilege('anon', 'public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)', 'execute'),
  'nor can a stranger');
select ok(has_function_privilege('service_role', 'public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)', 'execute'),
  'the server can');
select ok(not has_table_privilege('authenticated', 'public.campaign_days', 'select')
  and not has_table_privilege('authenticated', 'public.campaign_days', 'insert')
  and not has_table_privilege('authenticated', 'public.campaign_days', 'update')
  and not has_table_privilege('authenticated', 'public.campaign_days', 'delete'),
  'the browser touches no day');
select ok(not has_table_privilege('authenticated', 'public.character_wear', 'select')
  and not has_table_privilege('authenticated', 'public.character_wear', 'insert')
  and not has_table_privilege('authenticated', 'public.character_wear', 'update')
  and not has_table_privilege('authenticated', 'public.character_wear', 'delete'),
  'nor what a character has spent');
select ok(not has_table_privilege('anon', 'public.campaign_days', 'select')
  and not has_table_privilege('anon', 'public.character_wear', 'select'), 'a stranger reads neither');
select ok(has_table_privilege('service_role', 'public.campaign_days', 'select')
  and has_table_privilege('service_role', 'public.character_wear', 'select'), 'the server reads both');

-- The new kind of line says only what it should.
select ok(public.game_event_body_ok('rest',
  '{"what":"long","day":4,"who":[{"name":"Aldara","hp":15,"exhaustion":{"from":2,"to":1},"wakes":true},{"name":"Bruno"}]}'),
  'a rest names who recovered what');
select ok(public.game_event_body_ok('rest', '{"what":"long","day":1,"who":[]}'), 'a rest that nobody needed is a line too');
select ok(not public.game_event_body_ok('rest', '{"what":"nap","day":4,"who":[]}'), 'a rest is long, short or a die spent');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":0,"who":[]}'), 'days start at 1');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":{}}'), 'the group is a list');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"extra":1}'), 'with nothing else in it');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"Aldara","hp":-1}]}'), 'nobody loses hit points resting');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"Aldara","exhaustion":{"from":7,"to":6}}]}'),
  'exhaustion stops at 6');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"Aldara","wakes":false}]}'), 'waking is a yes');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":""}]}'), 'and everybody has a name');
select ok(public.game_event_body_ok('gm_mode', '{"mode":"ia"}'), 'the other kinds still stand');

-- A rest writes everything or nothing. It begins at day 1 with no row.
select is((select count(*)::int from public.campaign_days where campaign_id = 'c8000000-0000-0000-0000-000000000001'), 0,
  'a table has no row for its day until it moves');
create temp table first_ as select
  pg_temp.version((select first_board from made)) as first_v, pg_temp.version((select second_board from made)) as second_v;
select is(
  pg_temp.rest('e8000000-0000-4000-8000-000000000001', 1, pg_temp.boards(pg_temp.tired(), pg_temp.tired_too()), pg_temp.sheets(),
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","spent_hit_dice":{}}]'),
  '{"applied": true, "day": 2}'::jsonb, 'the day ends');
select is(pg_temp.hp('c8c00000-0000-0000-0000-000000000001'), '20', 'the sheet has all its hit points');
select is((select data #>> '{hitPoints,temporary}' from public.characters where id = 'c8c00000-0000-0000-0000-000000000001'), '0',
  'and no temporary ones');
select is(pg_temp.hp('c8c00000-0000-0000-0000-000000000002'), '9', 'a sheet without numbers is left as it is');
select is((select array_agg(exhaustion order by id) from public.tokens where character_id = 'c8c00000-0000-0000-0000-000000000001'),
  array[1::smallint, 1::smallint], 'the character is less tired in both boards');
select is(pg_temp.version((select first_board from made)), (select first_v from first_) + 1, 'a board that changed moves by one');
select is(pg_temp.version((select second_board from made)), (select second_v from first_) + 1, 'and so does the other');
select is((select spent_hit_dice from public.character_wear where character_id = 'c8c00000-0000-0000-0000-000000000001'), '{}'::jsonb,
  'what was spent is given back');
select is((select day from public.campaign_days where campaign_id = 'c8000000-0000-0000-0000-000000000001'), 2, 'the day moved');
select is(
  (select body #>> '{who,0,name}' from public.game_events
    where campaign_id = 'c8000000-0000-0000-0000-000000000001' and kind = 'rest'
      and request_key = 'e8000000-0000-4000-8000-000000000001'),
  'Aldara', 'and the line is in the record under the key');
select is((select count(*)::int from public.table_notices where campaign_id = 'c8000000-0000-0000-0000-000000000001' and kind = 'days'), 1,
  'and the table is told once');

-- The same key is one day.
select is(
  pg_temp.rest('e8000000-0000-4000-8000-000000000001', 1, pg_temp.boards('[]', '[]'), pg_temp.sheets(), '[]'),
  '{"applied": false, "reason": "replayed"}'::jsonb, 'asking again with the key changes nothing');
select is((select day from public.campaign_days where campaign_id = 'c8000000-0000-0000-0000-000000000001'), 2, 'the day stays');
-- Another key that saw the day before is late.
select is(
  pg_temp.rest('e8000000-0000-4000-8000-000000000002', 1, pg_temp.boards('[]', '[]'), pg_temp.sheets(), '[]'),
  '{"applied": false, "reason": "day_moved"}'::jsonb, 'a second key for the same day finds it gone');

-- One sheet that changed meanwhile and none is written.
create temp table seen as select pg_temp.sheets() as sheets, pg_temp.boards(pg_temp.tired(), '[]') as boards;
update public.characters set data = jsonb_set(data, '{hitPoints,current}', '1') where id = 'c8c00000-0000-0000-0000-000000000002';
select is(
  public.rest_apply('c8000000-0000-0000-0000-000000000001', 'e8000000-0000-4000-8000-000000000003', 2,
    (select boards from seen), (select sheets from seen), '[]', pg_temp.line(2)),
  '{"applied": false, "reason": "stale"}'::jsonb, 'a sheet that changed makes the rest stale');
select is(pg_temp.hp('c8c00000-0000-0000-0000-000000000001'), '20', 'and the other sheet was not written');
select is((select day from public.campaign_days where campaign_id = 'c8000000-0000-0000-0000-000000000001'), 2, 'nor the day');
select is((select count(*)::int from public.game_events where kind = 'rest' and campaign_id = 'c8000000-0000-0000-0000-000000000001'), 1,
  'nor the record');

-- A board that moved, or one that the caller did not see.
create temp table boards_seen as select pg_temp.boards('[]', '[]') as boards;
update public.boards set version = version + 1 where id = (select second_board from made);
select is(
  public.rest_apply('c8000000-0000-0000-0000-000000000001', 'e8000000-0000-4000-8000-000000000004', 2,
    (select boards from boards_seen), pg_temp.sheets(), '[]', pg_temp.line(2)),
  '{"applied": false, "reason": "stale"}'::jsonb, 'a board that moved is stale');
select is(
  public.rest_apply('c8000000-0000-0000-0000-000000000001', 'e8000000-0000-4000-8000-000000000005', 2,
    jsonb_build_array(pg_temp.boards('[]', '[]') -> 0), pg_temp.sheets(), '[]', pg_temp.line(2)),
  '{"applied": false, "reason": "stale"}'::jsonb, 'and so is a board the caller never read');

-- Refusals that raise.
select throws_ok(
  $$ select public.rest_apply('c8000000-0000-0000-0000-000000000001', 'e8000000-0000-4000-8000-000000000006', 2,
       pg_temp.boards('[]', '[]'), '[{"character_id":"c8c00000-0000-0000-0000-000000000003","updated_at":"2020-01-01"}]', '[]', pg_temp.line(2)) $$,
  'P0002', 'no such character at this table', 'only a character with a token rests');
select throws_ok(
  $$ select public.rest_apply('c8000000-0000-0000-0000-000000000001', 'e8000000-0000-4000-8000-000000000007', 2,
       pg_temp.boards('[]', '[]'), '[]', '[]', '{"kind":"narration"}') $$,
  '22023', 'a rest has a key, a day, lists and its line', 'the line is a rest');
select throws_ok(
  $$ select public.rest_apply('c8000000-0000-0000-0000-000000000009', 'e8000000-0000-4000-8000-000000000008', 1,
       '[]', '[]', '[]', pg_temp.line(1)) $$,
  'P0002', 'no such campaign', 'the campaign must exist');

-- Not with a combat on.
update public.campaigns set active_board_id = (select first_board from made) where id = 'c8000000-0000-0000-0000-000000000001';
select public.combat_begin('c8000000-0000-0000-0000-000000000001', (select first_board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":10,"controller":"player"}]', '[]', null);
select is(
  pg_temp.rest('e8000000-0000-4000-8000-000000000009', 2, pg_temp.boards('[]', '[]'), pg_temp.sheets(), '[]'),
  '{"applied": false, "reason": "combat_running"}'::jsonb, 'a combat on stops the rest');
select is(
  pg_temp.rest('e8000000-0000-4000-8000-000000000001', 1, pg_temp.boards('[]', '[]'), pg_temp.sheets(), '[]'),
  '{"applied": false, "reason": "replayed"}'::jsonb, 'but a rest that was done is still said to be');

select * from finish();
rollback;
