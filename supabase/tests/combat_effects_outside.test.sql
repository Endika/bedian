begin;
select plan(25);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c6000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Efectos', 'srd-5.2', 'campaign', 'ia'),
  ('c6000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Otra', 'srd-5.2', 'campaign', 'ia');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('c6000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c6c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":12,"temporary":0}}');

create temp table made on commit drop as
select
  (public.board_create(
    'c6000000-0000-0000-0000-000000000001', 'Posada', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c6c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"foe","owner_id":null,"character_id":null,"x":4,"y":4,"size":1,
       "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
       "hp_current":15,"hp_max":15},
      {"id":"44444444-4444-4444-8444-444444444444","side":"foe","owner_id":null,"character_id":null,"x":5,"y":5,"size":1,
       "category":"medium","label":"Goblin","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
       "hp_current":7,"hp_max":7}]',
    'AQ=='
  )->>'id')::uuid as board,
  (public.board_create(
    'c6000000-0000-0000-0000-000000000002', 'Ajena', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[]', 'AQ=='
  )->>'id')::uuid as other;
update public.campaigns set active_board_id = (select board from made)
  where id = 'c6000000-0000-0000-0000-000000000001';

create function pg_temp.version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;
create function pg_temp.line(p_what text, p_who text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'actor_kind', 'ai_gm', 'kind', 'combat_effect', 'visibility', 'all',
    'body', jsonb_build_object('what', p_what, 'amount', 3, 'who', jsonb_build_object('token_id', p_who, 'name', 'Alguien'))
  ))
$$;
create function pg_temp.effects(p_key text, p_version int, p_tokens jsonb, p_sheets jsonb) returns jsonb language sql as $$
  select public.board_apply_effects(
    'c6000000-0000-0000-0000-000000000001', (select board from made), p_version, p_key::uuid,
    p_tokens, p_sheets, pg_temp.line('damage', '22222222-2222-4222-8222-222222222222'))
$$;

-- Nobody but the server runs it.
select ok(not has_function_privilege('authenticated', 'public.board_apply_effects(uuid, uuid, int, uuid, jsonb, jsonb, jsonb)', 'execute'),
  'a person cannot write effects');
select ok(has_function_privilege('service_role', 'public.board_apply_effects(uuid, uuid, int, uuid, jsonb, jsonb, jsonb)', 'execute'),
  'the server can');
select ok(not has_function_privilege('service_role', 'public.combat_write_tokens(uuid, jsonb)', 'execute'),
  'the helpers are nobody''s');

-- Without a combat the creatures, the sheet and the record change together.
create temp table first_ as select pg_temp.version() as v;
select is(
  (pg_temp.effects('e6000000-0000-4000-8000-000000000001', (select v from first_),
    '[{"id":"22222222-2222-4222-8222-222222222222","hp_current":12},{"id":"11111111-1111-4111-8111-111111111111","hp_current":9,"conditions":["prone"]}]',
    '[{"character_id":"c6c00000-0000-0000-0000-000000000001","current":9}]') ->> 'applied')::boolean,
  true, 'effects outside a combat are applied');
select is((select hp_current from public.tokens where id = '22222222-2222-4222-8222-222222222222'), 12, 'a token changes');
select is((select conditions from public.tokens where id = '11111111-1111-4111-8111-111111111111'), array['prone'], 'with its conditions');
select is((select data #>> '{hitPoints,current}' from public.characters where id = 'c6c00000-0000-0000-0000-000000000001'), '9', 'and the sheet');
select ok((select hp_current is null and hp_max is null from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'which alone has the hit points of a character: its token has none of its own');
select is(pg_temp.version(), (select v from first_) + 1, 'the board moves by one');
select is(
  (select count(*)::int from public.game_events
    where campaign_id = 'c6000000-0000-0000-0000-000000000001' and request_key = 'e6000000-0000-4000-8000-000000000001'),
  1, 'and the line is in the record under the key');
select is(
  pg_temp.effects('e6000000-0000-4000-8000-000000000001', (select v from first_) + 1, '[]', '[]'),
  '{"applied": false, "reason": "replayed"}'::jsonb, 'asking again with the key changes nothing');
select is(
  pg_temp.effects('e6000000-0000-4000-8000-000000000002', (select v from first_), '[]', '[]'),
  '{"applied": false, "reason": "stale"}'::jsonb, 'a board that moved is stale');
select is(
  (select count(*)::int from public.game_events where campaign_id = 'c6000000-0000-0000-0000-000000000001' and kind = 'combat_effect'),
  1, 'and it wrote nothing');
select is(
  (pg_temp.effects('e6000000-0000-4000-8000-000000000003', (select v from first_) + 1, '[]', '[]') ->> 'board_version')::int,
  (select v from first_) + 1, 'a line alone leaves the board where it is');
select throws_ok(
  $$ select public.board_apply_effects('c6000000-0000-0000-0000-000000000001', (select other from made), 1,
       'e6000000-0000-4000-8000-000000000004', '[]', '[]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  '22023', 'that is not a board of this campaign', 'the board must be the campaign''s');
select throws_ok(
  $$ select public.board_apply_effects('c6000000-0000-0000-0000-000000000001', (select board from made), 1,
       'e6000000-0000-4000-8000-000000000005', '[]', '[]', '[]') $$,
  '22023', 'an effect has a key, lists and at least one line', 'there is always a line');

-- Whoever is pushed changes place, and keeps the rest.
select pg_temp.effects('e6000000-0000-4000-8000-000000000007', pg_temp.version(),
  '[{"id":"44444444-4444-4444-8444-444444444444","x":6,"y":3}]', '[]');
select is((select array[x, y, hp_current] from public.tokens where id = '44444444-4444-4444-8444-444444444444'), array[6, 3, 7],
  'a token that is pushed is somewhere else');
select is((select array[x, y] from public.tokens where id = '22222222-2222-4222-8222-222222222222'), array[4, 4],
  'and one that only is hurt stays where it was');
select throws_ok(
  $$ select pg_temp.effects('e6000000-0000-4000-8000-000000000008', pg_temp.version(),
       '[{"id":"44444444-4444-4444-8444-444444444444","x":7}]', '[]') $$,
  '22023', 'a token change is {id, hp_current, conditions, ...}', 'a place has two coordinates');

-- A combat is the turn of the table: what happens then goes through combat_apply.
select public.combat_begin('c6000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":10,"controller":"player"},
    {"token_id":"22222222-2222-4222-8222-222222222222","position":2,"initiative":8,"controller":"gm"}]',
  '[]', null);
select is(
  pg_temp.effects('e6000000-0000-4000-8000-000000000006', pg_temp.version(), '[]', '[]'),
  '{"applied": false, "reason": "combat_running"}'::jsonb, 'with a combat on nothing is written outside it');

-- A creature that joins ahead of the turn renumbers it, and the turn stays where it was.
create function pg_temp.combat() returns uuid language sql as $$
  select id from public.combats where campaign_id = 'c6000000-0000-0000-0000-000000000001'
$$;
select public.combat_advance(pg_temp.combat(), 1, 1, 1, 2, '[]');
update public.combats set turn_done = true where id = pg_temp.combat();
create temp table before_ as
  select round, phase from public.turn_states where campaign_id = 'c6000000-0000-0000-0000-000000000001';
select is(
  public.combat_join(pg_temp.combat(), 1, 2,
    '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":10,"controller":"player"},
      {"token_id":"44444444-4444-4444-8444-444444444444","position":2,"initiative":9,"controller":"gm"},
      {"token_id":"22222222-2222-4222-8222-222222222222","position":3,"initiative":8,"controller":"gm"}]', '[]'),
  '{"applied": true, "round": 1, "position": 3}'::jsonb, 'the turn goes with its creatures to their new slot');
select is((select turn_done from public.combats where id = pg_temp.combat()), true, 'it is not begun again: what it had done stays done');
select is((select round from public.turn_states where campaign_id = 'c6000000-0000-0000-0000-000000000001'),
  (select round from before_), 'and the table is not given the turn anew');
-- Only when its creatures are gone does the turn go on to the next slot and begin.
select is(
  public.combat_join(pg_temp.combat(), 1, 3,
    '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":10,"controller":"player"},
      {"token_id":"44444444-4444-4444-8444-444444444444","position":2,"initiative":9,"controller":"gm"}]', '[]'),
  '{"applied": true, "round": 1, "position": 1}'::jsonb, 'a turn whose creatures all leave goes to another slot');
select is((select turn_done from public.combats where id = pg_temp.combat()), false, 'and begins');

select * from finish();
rollback;
