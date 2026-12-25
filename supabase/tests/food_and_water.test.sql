begin;
select plan(56);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c7000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Comida', 'srd-5.2', 'campaign', 'humano');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c7c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":5,"temporary":3},"equipment":[
     {"itemId":"rope","quantity":1,"equipped":false},
     {"itemId":"rations","quantity":3,"equipped":false},
     {"itemId":"waterskin","quantity":2,"equipped":false}]}'),
  ('c7c00000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Bruno","hitPoints":{"current":9,"temporary":0},"equipment":[
     {"itemId":"rations","quantity":1,"equipped":false},
     {"itemId":"torch","quantity":4,"equipped":false},
     {"itemId":"rations","quantity":2,"equipped":true}]}'),
  ('c7c00000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Suplente","hitPoints":{"current":1,"temporary":0},"equipment":[]}');
insert into public.character_wear (character_id, spent_hit_dice, days_without_food, hunger_levels, thirst_levels, empty_waterskins) values
  ('c7c00000-0000-0000-0000-000000000003', '{"8":1}', 3, 2, 1, 1);

create temp table made on commit drop as
select (public.board_create(
    'c7000000-0000-0000-0000-000000000001', 'Camino', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c7c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c7c00000-0000-0000-0000-000000000002","x":2,"y":2,"size":1,"category":"medium","label":"Bruno",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board;

create function pg_temp.boards() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', (select board from made),
    'version', (select version from public.boards where id = (select board from made)), 'tokens', '[]'::jsonb))
$$;
create function pg_temp.stamp(p_character text) returns text language sql as $$
  select updated_at::text from public.characters where id = p_character::uuid
$$;
create function pg_temp.sheet(p_character text, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('character_id', p_character, 'updated_at', pg_temp.stamp(p_character)) || p_extra
$$;
create function pg_temp.line(p_day int, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object(
    'actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'kind', 'rest', 'visibility', 'all',
    'body', jsonb_build_object('what', 'long', 'day', p_day, 'who', jsonb_build_array(jsonb_build_object('name', 'Aldara'))) || p_extra)
$$;
create function pg_temp.rest(p_key text, p_day int, p_sheets jsonb, p_wear jsonb) returns jsonb language sql as $$
  select public.rest_apply('c7000000-0000-0000-0000-000000000001', p_key::uuid, p_day, pg_temp.boards(), p_sheets, p_wear, pg_temp.line(p_day))
$$;
create function pg_temp.count_of(p_character text, p_item text) returns bigint language sql as $$
  select coalesce(sum((e ->> 'quantity')::int), 0) from public.characters ch,
    jsonb_array_elements(ch.data -> 'equipment') e where ch.id = p_character::uuid and e ->> 'itemId' = p_item
$$;
create function pg_temp.mode() returns text language sql as $$
  select needs from public.campaign_days where campaign_id = 'c7000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.wear(p_character text) returns jsonb language sql as $$
  select to_jsonb(w) - 'character_id' - 'sleepless_nights' - 'spent_features' from public.character_wear w where w.character_id = p_character::uuid
$$;

-- Nobody but the server reaches it.
select ok(not has_function_privilege('authenticated', 'public.rest_needs(uuid, text)', 'execute')
  and not has_function_privilege('anon', 'public.rest_needs(uuid, text)', 'execute'), 'a person cannot count the food of a table');
select ok(has_function_privilege('service_role', 'public.rest_needs(uuid, text)', 'execute'), 'the server can');

-- The line says what each ate, drank and saved.
select ok(public.game_event_body_ok('rest',
  '{"what":"long","day":4,"who":[{"name":"Aldara","food":"all","water":"half","save":{"total":12,"dc":10}},{"name":"Bruno","food":"none","water":"little","dies":true}],"needs":{"rations":2,"food_here":true,"water_near":true}}'),
  'a rest tells what was eaten and drunk');
select ok(public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"needs":{"rations":0}}'), 'and that none was spent');
select ok(not public.game_event_body_ok('rest', '{"what":"short","day":4,"who":[],"needs":{"rations":0}}'), 'only a day that ends has them');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"needs":{"rations":-1}}'), 'rations are not negative');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"needs":{}}'), 'and are always said');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"needs":{"rations":1,"food_here":false}}'), 'a place with food is a yes');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"needs":{"rations":1,"water_near":false}}'), 'and so is one with water');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"needs":{"rations":1,"extra":1}}'), 'with nothing else in it');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"needs":[]}'), 'it is an object');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"A","food":"lots"}]}'), 'food is all, half, little or none');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"A","water":"lots"}]}'), 'and so is water');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"A","save":{"total":12}}]}'), 'a save says its number and its difficulty');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"A","save":{"total":12,"dc":10,"x":1}}]}'), 'and nothing more');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"A","dies":false}]}'), 'dying is a yes');
select ok(public.game_event_body_ok('rest', '{"what":"spent","day":4,"who":[{"name":"A","die":8}]}'), 'what was there before still stands');

-- A table counts nothing until it is told to.
select is((select count(*)::int from public.campaign_days where campaign_id = 'c7000000-0000-0000-0000-000000000001'), 0,
  'a table starts with no row');
select throws_ok($$ select public.rest_needs('c7000000-0000-0000-0000-000000000001', 'sometimes') $$,
  '22023', 'food and water are counted or they are not', 'it is on or it is off');
select throws_ok($$ select public.rest_needs('c7000000-0000-0000-0000-000000000001', null) $$,
  '22023', 'food and water are counted or they are not', 'and it is one of them');
select throws_ok($$ select public.rest_needs('c7000000-0000-0000-0000-000000000009', 'count') $$,
  'P0002', 'no such campaign', 'the campaign must exist');

-- Counters of a table that does not count are stale; what a rest wrote before stays as it is.
select is(
  pg_temp.rest('e7000000-0000-4000-8000-000000000001', 1,
    jsonb_build_array(pg_temp.sheet('c7c00000-0000-0000-0000-000000000001', '{"take":{"rations":1}}')), '[]'),
  '{"applied": false, "reason": "stale"}'::jsonb, 'rations taken at a table that was not counting were read before it was turned off');
select is(
  pg_temp.rest('e7000000-0000-4000-8000-000000000001', 1, '[]',
    '[{"character_id":"c7c00000-0000-0000-0000-000000000001","empty_waterskins":1}]'),
  '{"applied": false, "reason": "stale"}'::jsonb, 'and so are the counters');
select is(pg_temp.count_of('c7c00000-0000-0000-0000-000000000001', 'rations'), 3::bigint, 'nothing was taken');
select is(
  pg_temp.rest('e7000000-0000-4000-8000-000000000002', 1, '[]',
    '[{"character_id":"c7c00000-0000-0000-0000-000000000001","spent_hit_dice":{"8":1}}]'),
  '{"applied": true, "day": 2}'::jsonb, 'a rest that does not count is made as it always was');
select is(pg_temp.wear('c7c00000-0000-0000-0000-000000000001'),
  '{"spent_hit_dice":{"8":1},"days_without_food":0,"hunger_levels":0,"thirst_levels":0,"empty_waterskins":0}'::jsonb,
  'with the counters at 0');
select is(pg_temp.mode(), 'off', 'and the table is still not counting');

-- Counting starts everything at 0.
select is(public.rest_needs('c7000000-0000-0000-0000-000000000001', 'count'), '{"mode":"count"}'::jsonb, 'the game master turns it on');
select is(pg_temp.wear('c7c00000-0000-0000-0000-000000000003'),
  '{"spent_hit_dice":{"8":1},"days_without_food":3,"hunger_levels":2,"thirst_levels":1,"empty_waterskins":1}'::jsonb,
  'somebody who is not at the table is left as they are');
update public.character_wear set days_without_food = 2, hunger_levels = 1, thirst_levels = 1, empty_waterskins = 1
  where character_id = 'c7c00000-0000-0000-0000-000000000001';
select public.rest_needs('c7000000-0000-0000-0000-000000000001', 'count');
select is((select hunger_levels from public.character_wear where character_id = 'c7c00000-0000-0000-0000-000000000001'), 1,
  'turning it on when it is on starts nothing over');
select public.rest_needs('c7000000-0000-0000-0000-000000000001', 'off');
select public.rest_needs('c7000000-0000-0000-0000-000000000001', 'count');
select is(pg_temp.wear('c7c00000-0000-0000-0000-000000000001'),
  '{"spent_hit_dice":{"8":1},"days_without_food":0,"hunger_levels":0,"thirst_levels":0,"empty_waterskins":0}'::jsonb,
  'turned on again, every counter is at 0 and the dice stay spent');
select ok((select count(*) from public.table_notices where campaign_id = 'c7000000-0000-0000-0000-000000000001' and kind = 'days') > 0,
  'and the table is told');

-- A rest at a counting table takes the rations and writes the counters, all or nothing.
select is(
  pg_temp.rest('e7000000-0000-4000-8000-000000000003', 2,
    jsonb_build_array(
      pg_temp.sheet('c7c00000-0000-0000-0000-000000000001', '{"take":{"rations":1}}'),
      pg_temp.sheet('c7c00000-0000-0000-0000-000000000002', '{"take":{"rations":2,"torch":1}}')),
    '[{"character_id":"c7c00000-0000-0000-0000-000000000001","days_without_food":0,"hunger_levels":1,"thirst_levels":0,"empty_waterskins":2},
      {"character_id":"c7c00000-0000-0000-0000-000000000002","days_without_food":1}]'),
  '{"applied": true, "day": 3}'::jsonb, 'the day ends with food');
select is(pg_temp.count_of('c7c00000-0000-0000-0000-000000000001', 'rations'), 2::bigint, 'a ration was taken');
select is(pg_temp.count_of('c7c00000-0000-0000-0000-000000000001', 'rope'), 1::bigint, 'and no more than that');
select is(pg_temp.count_of('c7c00000-0000-0000-0000-000000000002', 'rations'), 1::bigint, 'rations are taken from the first stack, then the next');
select is((select jsonb_array_length(data -> 'equipment') from public.characters where id = 'c7c00000-0000-0000-0000-000000000002'), 2,
  'a stack that runs out is gone');
select is(pg_temp.count_of('c7c00000-0000-0000-0000-000000000002', 'torch'), 3::bigint, 'and other things are taken the same way');
select is((select (data -> 'equipment' -> 0 ->> 'itemId') from public.characters where id = 'c7c00000-0000-0000-0000-000000000002'), 'torch',
  'in the order they were in');
select is(pg_temp.wear('c7c00000-0000-0000-0000-000000000001'),
  '{"spent_hit_dice":{"8":1},"days_without_food":0,"hunger_levels":1,"thirst_levels":0,"empty_waterskins":2}'::jsonb,
  'the counters are written and what was spent is not touched');
select is((select days_without_food from public.character_wear where character_id = 'c7c00000-0000-0000-0000-000000000002'), 1,
  'a character without a row gets one');
select is((select hunger_levels from public.character_wear where character_id = 'c7c00000-0000-0000-0000-000000000002'), 0,
  'with the rest of its counters at 0');

-- Nothing is written when a sheet changed meanwhile, or when it does not carry what is taken.
create temp table seen as select pg_temp.sheet('c7c00000-0000-0000-0000-000000000001', '{"take":{"rations":1}}') as one,
  pg_temp.sheet('c7c00000-0000-0000-0000-000000000002', '{"take":{"torch":1}}') as two;
update public.characters set data = jsonb_set(data, '{hitPoints,current}', '1') where id = 'c7c00000-0000-0000-0000-000000000002';
select is(
  pg_temp.rest('e7000000-0000-4000-8000-000000000004', 3, jsonb_build_array((select one from seen), (select two from seen)),
    '[{"character_id":"c7c00000-0000-0000-0000-000000000001","hunger_levels":2}]'),
  '{"applied": false, "reason": "stale"}'::jsonb, 'a sheet that changed makes it stale');
select is(pg_temp.count_of('c7c00000-0000-0000-0000-000000000001', 'rations'), 2::bigint, 'and the rations of the other are still there');
select is((select hunger_levels from public.character_wear where character_id = 'c7c00000-0000-0000-0000-000000000001'), 1, 'and its counters');
select throws_ok(
  $$ select pg_temp.rest('e7000000-0000-4000-8000-000000000005', 3,
       jsonb_build_array(pg_temp.sheet('c7c00000-0000-0000-0000-000000000001', '{"take":{"rations":3}}')), '[]') $$,
  '22023', 'that sheet does not carry what the rest takes', 'nobody gives what it has not got');
select is(pg_temp.count_of('c7c00000-0000-0000-0000-000000000001', 'rations'), 2::bigint, 'and it takes nothing');
select throws_ok(
  $$ select pg_temp.rest('e7000000-0000-4000-8000-000000000006', 3,
       jsonb_build_array(pg_temp.sheet('c7c00000-0000-0000-0000-000000000001', '{"take":{"rations":0}}')), '[]') $$,
  '22023', 'a sheet of a rest is {character_id, updated_at, current, temporary, take}', 'what is taken is at least one');
select throws_ok(
  $$ select pg_temp.rest('e7000000-0000-4000-8000-000000000007', 3,
       jsonb_build_array(pg_temp.sheet('c7c00000-0000-0000-0000-000000000001', '{"take":{"rations":"1"}}')), '[]') $$,
  '22023', 'a sheet of a rest is {character_id, updated_at, current, temporary, take}', 'and a number');
select throws_ok(
  $$ select pg_temp.rest('e7000000-0000-4000-8000-000000000008', 3,
       jsonb_build_array(pg_temp.sheet('c7c00000-0000-0000-0000-000000000001', '{"take":[]}')), '[]') $$,
  '22023', 'a sheet of a rest is {character_id, updated_at, current, temporary, take}', 'by id');
select throws_ok(
  $$ select pg_temp.rest('e7000000-0000-4000-8000-000000000009', 3, '[]',
       '[{"character_id":"c7c00000-0000-0000-0000-000000000001","gold":1}]') $$,
  '22023', 'the wear of a rest is {character_id, spent_hit_dice, and the counters of food, water and sleep}', 'the wear says nothing else');

-- The line that says it is kept with the day.
select is(
  public.rest_apply('c7000000-0000-0000-0000-000000000001', 'e7000000-0000-4000-8000-00000000000a', 3, pg_temp.boards(), '[]', '[]',
    pg_temp.line(3, '{"needs":{"rations":3,"food_here":true},"who":[{"name":"Aldara","food":"little","save":{"total":9,"dc":10},"dies":true}]}')),
  '{"applied": true, "day": 4}'::jsonb, 'a day that tells what was eaten ends');
select is((select body #> '{who,0,save}' from public.game_events
  where campaign_id = 'c7000000-0000-0000-0000-000000000001' and request_key = 'e7000000-0000-4000-8000-00000000000a'),
  '{"dc": 10, "total": 9}'::jsonb, 'and it is in the record');

-- The export carries them.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is((select e -> 'empty_waterskins' from jsonb_array_elements(public.export_character_wear()) e
  where e ->> 'character_id' = 'c7c00000-0000-0000-0000-000000000001'), '2'::jsonb, 'a person takes their counters with their data');

-- Turning it off lets go of what hunger held, and keeps the waterskins as they are.
select public.rest_needs('c7000000-0000-0000-0000-000000000001', 'off');
select is(pg_temp.wear('c7c00000-0000-0000-0000-000000000001'),
  '{"spent_hit_dice":{"8":1},"days_without_food":0,"hunger_levels":0,"thirst_levels":0,"empty_waterskins":2}'::jsonb,
  'off, nothing holds the exhaustion back');
select is(pg_temp.mode(), 'off', 'and the table does not count');

select * from finish();
rollback;
