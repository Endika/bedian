begin;
select plan(30);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c7000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Oportunidad', 'srd-5.2', 'campaign', 'humano');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c7c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Dan","hitPoints":{"current":10,"temporary":0}}');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('c7000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

create temp table made on commit drop as
select (public.board_create(
  'c7000000-0000-0000-0000-000000000001', 'Posada', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"55555555-5555-4555-8555-555555555555","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
     "character_id":"c7c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Dan",
     "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
    {"id":"22222222-2222-4222-8222-222222222222","side":"foe","owner_id":null,"character_id":null,"x":2,"y":1,"size":1,
     "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
     "hp_current":15,"hp_max":15}]',
  'AQ=='
)->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from made)
  where id = 'c7000000-0000-0000-0000-000000000001';

select public.combat_begin(
  'c7000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"55555555-5555-4555-8555-555555555555","position":1,"initiative":15,"controller":"player"},
    {"token_id":"22222222-2222-4222-8222-222222222222","position":2,"initiative":10,"controller":"gm"}]',
  jsonb_build_array(jsonb_build_object('actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'kind', 'combat', 'visibility', 'all', 'body', jsonb_build_object(
      'combat_id', 'c7000000-0000-0000-0000-0000000000f1', 'step', 'start', 'round', 1))),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
);

create function pg_temp.board_version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;
create function pg_temp.combat() returns uuid language sql as $$
  select id from public.combats where campaign_id = 'c7000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.k(p_token text) returns public.combatants language sql as $$
  select k from public.combatants k where k.token_id = p_token::uuid
$$;
create function pg_temp.line() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'kind', 'combat_effect', 'visibility', 'all',
    'body', jsonb_build_object('what', 'damage', 'amount', 4, 'who', jsonb_build_object(
      'token_id', '55555555-5555-4555-8555-555555555555', 'name', 'Dan'))))
$$;
create function pg_temp.attacked(p_key text, p_version int, p_round int, p_tokens jsonb, p_fell boolean,
  p_sheets jsonb default '[]')
returns int language sql as $$
  select public.board_move_attacked(
    (select board from made), '55555555-5555-4555-8555-555555555555', 1, 2, p_version, 'AA==', '{}',
    pg_temp.combat(), p_round, 1, 5, p_key::uuid, p_tokens, p_sheets,
    '[{"token_id":"22222222-2222-4222-8222-222222222222","reaction_used":true}]', pg_temp.line(), p_fell)
$$;

-- What is kept.
select is((pg_temp.k('55555555-5555-4555-8555-555555555555')).hold_reaction, false, 'a creature does not hold its reaction by default');
select is((pg_temp.k('55555555-5555-4555-8555-555555555555')).fell_round, null, 'and has not fallen in a turn');
select ok(not has_function_privilege('authenticated', 'public.combat_hold_reaction(uuid, uuid, boolean)', 'execute'),
  'a person cannot flip the switch but through the server');
select ok(has_function_privilege('service_role', 'public.combat_hold_reaction(uuid, uuid, boolean)', 'execute'), 'the server can');
select ok(not has_function_privilege('authenticated',
  'public.board_move_attacked(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int, uuid, jsonb, jsonb, jsonb, jsonb, boolean)', 'execute'),
  'nor make a move that provokes an attack');
select ok(has_function_privilege('service_role',
  'public.board_move_attacked(uuid, uuid, int, int, int, text, uuid[], uuid, int, int, int, uuid, jsonb, jsonb, jsonb, jsonb, boolean)', 'execute'),
  'the server can');

-- The switch.
create temp table before_hold on commit drop as select version from public.combats where id = pg_temp.combat();
select is(public.combat_hold_reaction(pg_temp.combat(), '22222222-2222-4222-8222-222222222222', true), true, 'the switch is flipped');
select is((pg_temp.k('22222222-2222-4222-8222-222222222222')).hold_reaction, true, 'and kept, out of its turn');
select is((select version from public.combats where id = pg_temp.combat()), (select version from before_hold) + 1, 'the combat moves, so the table is told');
select is(public.combat_hold_reaction(pg_temp.combat(), '22222222-2222-4222-8222-222222222222', false), true, 'it is flipped back');
select is((pg_temp.k('22222222-2222-4222-8222-222222222222')).hold_reaction, false, 'and kept');
select is(public.combat_hold_reaction(pg_temp.combat(), '99999999-9999-4999-8999-999999999999', true), false, 'a creature that is not in the order has none');
select is(public.combat_hold_reaction('99999999-9999-4999-8999-999999999999', '22222222-2222-4222-8222-222222222222', true), false, 'nor a combat that is not there');
select is(public.combat_hold_reaction(pg_temp.combat(), '22222222-2222-4222-8222-222222222222', null), false, 'and a switch that is neither is refused');

-- A move that provokes, all or nothing.
create temp table before_move on commit drop as select pg_temp.board_version() as v;
select throws_ok(
  $$ select pg_temp.attacked('c7000000-0000-4000-8000-0000000000a1', (select v from before_move), 1,
       '[{"id":"99999999-9999-4999-8999-999999999999","hp_current":1}]', true) $$,
  'P0002', 'no such token', 'a change that cannot be made stops the whole move');
select is((select x || ',' || y from public.tokens where id = '55555555-5555-4555-8555-555555555555'), '1,1', 'the creature has not moved');
select is((pg_temp.k('55555555-5555-4555-8555-555555555555')).moved_feet, 0, 'nor spent feet');
select is((pg_temp.k('55555555-5555-4555-8555-555555555555')).fell_round, null, 'nor fallen');
select throws_ok(
  $$ select pg_temp.attacked('c7000000-0000-4000-8000-0000000000a2', (select v from before_move), 2, '[]', false) $$,
  '55000', 'the turn has moved', 'a turn that has moved stops it');
select throws_ok(
  $$ select pg_temp.attacked('c7000000-0000-4000-8000-0000000000a3', (select v from before_move) + 5, 1, '[]', false) $$,
  '40001', 'the board has changed', 'and so does a board that has');
select is((select (data #>> '{hitPoints,current}')::int from public.characters where id = 'c7c00000-0000-0000-0000-000000000001'), 10, 'with no damage written');

create temp table moved on commit drop as
select pg_temp.attacked('c7000000-0000-4000-8000-0000000000a4', (select v from before_move), 1,
  '[{"id":"55555555-5555-4555-8555-555555555555","hp_current":0}]', true,
  '[{"character_id":"c7c00000-0000-0000-0000-000000000001","current":0,"temporary":0}]') as v;
select is((select v from moved), pg_temp.board_version(), 'the move that is made says the version of the board');
select is((select x || ',' || y from public.tokens where id = '55555555-5555-4555-8555-555555555555'), '1,2', 'the creature moved');
select is((pg_temp.k('55555555-5555-4555-8555-555555555555')).moved_feet, 5, 'spent the feet it walked');
select is((select (data #>> '{hitPoints,current}')::int from public.characters where id = 'c7c00000-0000-0000-0000-000000000001'), 0, 'a character took the damage on its sheet');
select is((select hp_current from public.tokens where id = '55555555-5555-4555-8555-555555555555'), null, 'its token, which has none of its own, was left as it was');
select is((pg_temp.k('22222222-2222-4222-8222-222222222222')).reaction_used, true, 'and the one that attacked has spent its reaction');
select is((pg_temp.k('55555555-5555-4555-8555-555555555555')).fell_round, 1, 'and the fall is kept with its round');
select is(
  (select count(*)::int from public.game_events
    where campaign_id = 'c7000000-0000-0000-0000-000000000001' and request_key = 'c7000000-0000-4000-8000-0000000000a4'),
  1, 'the line is in the record under the key');
select throws_ok(
  $$ select pg_temp.attacked('c7000000-0000-4000-8000-0000000000a4', pg_temp.board_version(), 1, '[]', false) $$,
  '40001', 'the board has changed', 'asking again with the key attacks nothing twice');

select * from finish();
rollback;
