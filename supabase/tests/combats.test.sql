begin;
select plan(128);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- Alice runs the table, with a person as game master at the first and the AI at the second; Bob and Dan play.
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Humano', 'srd-5.2', 'campaign', 'humano'),
  ('c4000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La IA', 'srd-5.2', 'campaign', 'ia');
insert into public.campaign_members (campaign_id, user_id, role)
select c.id, p.id, 'player'
from public.campaigns c, (values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid), ('dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid)
) as p(id)
where c.id::text like 'c4000000-%';

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c4c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":12,"temporary":0}}'),
  ('c4c00000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Brisa"}');
insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e400000-0000-0000-0000-000000000001', 'c4000000-0000-0000-0000-000000000001', 'ai', null, 3);
insert into public.seat_characters (seat_id, character_id, principal) values
  ('5e400000-0000-0000-0000-000000000001', 'c4c00000-0000-0000-0000-000000000002', true);

create temp table made on commit drop as
select
  (public.board_create(
    'c4000000-0000-0000-0000-000000000001', 'Posada', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c4c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,"hp_current":12,"hp_max":12},
      {"id":"22222222-2222-4222-8222-222222222222","side":"foe","owner_id":null,"character_id":null,"x":4,"y":4,"size":1,
       "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
       "hp_current":15,"hp_max":15},
      {"id":"33333333-3333-4333-8333-333333333333","side":"party","owner_id":null,"character_id":"c4c00000-0000-0000-0000-000000000002",
       "x":2,"y":1,"size":1,"category":"medium","label":"Brisa","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"44444444-4444-4444-8444-444444444444","side":"foe","owner_id":null,"character_id":null,"x":5,"y":5,"size":1,
       "category":"medium","label":"Goblin","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
       "hp_current":7,"hp_max":7},
      {"id":"55555555-5555-4555-8555-555555555555","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd",
       "character_id":null,"x":3,"y":3,"size":1,"category":"medium","label":"Dan","speed_feet":30,"light":null,
       "visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board,
  (public.board_create(
    'c4000000-0000-0000-0000-000000000001', 'Cueva', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"88888888-8888-4888-8888-888888888888","side":"party","owner_id":null,"character_id":null,"x":0,"y":0,"size":1,
       "category":"medium","label":"Inicio","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as other;

-- Both boards exist; the first one is the active one of the first table.
update public.campaigns set active_board_id = (select board from made)
  where id = 'c4000000-0000-0000-0000-000000000001';

create function pg_temp.board_version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;
create function pg_temp.combat() returns uuid language sql as $$
  select id from public.combats where campaign_id = 'c4000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.turn() returns public.turn_states language sql as $$
  select t from public.turn_states t where t.campaign_id = 'c4000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.seen() returns text language sql as $$
  select concat_ws(' ', phase, coalesce(gm_step, '-'), coalesce(acting_seat_id::text, '-'), coalesce(combat_id::text, '-'))
  from public.turn_states where campaign_id = 'c4000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.k(p_token text) returns public.combatants language sql as $$
  select k from public.combatants k where k.token_id = p_token::uuid
$$;
create function pg_temp.line(p_what text, p_who text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'actor_kind', 'ai_gm', 'kind', 'combat_effect', 'visibility', 'all',
    'body', jsonb_build_object('what', p_what, 'who', jsonb_build_object('token_id', p_who, 'name', 'Alguien'))
  ))
$$;
create function pg_temp.note(p_kind text) returns bigint language sql as $$
  select version from public.table_notices
  where campaign_id = 'c4000000-0000-0000-0000-000000000001' and kind = p_kind
$$;
create function pg_temp.say(p_user uuid, p_style text) returns bigint language sql as $$
  select (public.append_game_event('c4000000-0000-0000-0000-000000000001', 'person', p_user, null,
    'message', 'all', null, jsonb_build_object('style', p_style, 'text', 'Hola'), null) ->> 'seq')::bigint
$$;

-- The shape of what is kept.
select ok((select relrowsecurity from pg_class where oid = 'public.combats'::regclass), 'a combat has row level security on');
select ok((select relrowsecurity from pg_class where oid = 'public.combatants'::regclass), 'and so does its order');
select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename in ('combats', 'combatants')),
  0,
  'and neither has a policy: nobody reads them from the browser'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and table_name in ('combats', 'combatants') and grantee in ('anon', 'authenticated', 'public')),
  0,
  'and none a grant'
);
select is(
  (select array_agg(column_name::text) from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'turn_states' and grantee = 'authenticated'
      and privilege_type = 'SELECT' and column_name = 'combat_id'),
  array['combat_id'],
  'the turn says which combat it is in, which is nothing secret'
);
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('combat_begin', 'combat_join', 'combat_apply', 'combat_advance', 'combat_finish')
      and has_function_privilege('service_role', p.oid, 'execute')
      and not has_function_privilege('authenticated', p.oid, 'execute')
      and not has_function_privilege('anon', p.oid, 'execute')),
  5,
  'only the server runs the five functions of a combat'
);
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('combat_lock', 'combat_enter_turn', 'combat_set_combatants', 'combat_append_events',
        'combat_turn_user_acts')
      and (has_function_privilege('service_role', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0,
  'and nobody runs the helpers'
);
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'combat%' and p.proconfig = array['search_path=""']),
  (select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname like 'combat%'),
  'every one runs with an empty search path'
);

-- The body of the new kinds.
select ok(public.game_event_body_ok('combat', '{"combat_id":"c4000000-0000-0000-0000-0000000000f1","step":"turn","round":2,"who":{"token_id":"11111111-1111-4111-8111-111111111111","name":"Aldara"},"group":2}'),
  'a turn of the combat names who and the group');
select ok(public.game_event_body_ok('combat', '{"combat_id":"c4000000-0000-0000-0000-0000000000f1","step":"end","round":3,"who":null,"reason":"no_foes","twin":"c4000000-0000-0000-0000-0000000000f2"}'),
  'the end may say why, and name nobody');
select ok(not public.game_event_body_ok('combat', '{"combat_id":"c4000000-0000-0000-0000-0000000000f1","step":"jump","round":2}'),
  'a step that is not one is refused');
select ok(not public.game_event_body_ok('combat', '{"combat_id":"c4000000-0000-0000-0000-0000000000f1","step":"turn","round":0}'),
  'and a round that is not the first or later');
select ok(not public.game_event_body_ok('combat', '{"combat_id":"c4000000-0000-0000-0000-0000000000f1","step":"turn","round":1,"extra":true}'),
  'and a key it does not know');
select ok(public.game_event_body_ok('combat_roll', '{"roll_id":"c4000000-0000-0000-0000-0000000000f3","what":"attack","who":{"token_id":"11111111-1111-4111-8111-111111111111","name":"Aldara"},"spec":"1d20+5","total":17,"natural":12,"label":"Espada","target":null,"against":15,"outcome":"hit","range":"melee","damage":{"roll_id":"c4000000-0000-0000-0000-0000000000f4","spec":"1d8+3","total":7,"damage_type_id":"slashing"},"group":1}'),
  'an attack is one line, with the roll and the damage; the target may be unknown');
select ok(not public.game_event_body_ok('combat_roll', '{"roll_id":"c4000000-0000-0000-0000-0000000000f3","what":"attack","spec":"1d20+5","total":17}'),
  'a roll must say who rolled, even if it is nobody known');
select ok(not public.game_event_body_ok('combat_roll', '{"roll_id":"c4000000-0000-0000-0000-0000000000f3","what":"attack","who":null,"spec":"1d20+5","total":17,"damage":{"roll_id":"c4000000-0000-0000-0000-0000000000f4","spec":"1d8","total":7}}'),
  'and the damage of a roll must name its type');
select ok(public.game_event_body_ok('combat_effect', '{"what":"condition_on","who":{"token_id":"22222222-2222-4222-8222-222222222222","name":"Orco"},"by":null,"condition_id":"prone"}'),
  'an effect names what happened and to whom');
select ok(not public.game_event_body_ok('combat_effect', '{"what":"explode","who":null}'),
  'an effect that is not one is refused');
select ok(not public.game_event_body_ok('combat_effect', '{"what":"action","who":null,"action_id":"fly"}'),
  'and an action that is not a dash, a disengage or a dodge');

-- Starting a combat.
select is(pg_temp.note('combat'), null::bigint, 'a table with no combat has no notice of one');
create temp table begun on commit drop as
select public.combat_begin(
  'c4000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":2,"initiative":15,"initiative_bonus":2,"controller":"player"},
    {"token_id":"55555555-5555-4555-8555-555555555555","position":3,"initiative":12,"controller":"player"},
    {"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":18,"surprised":true,"controller":"gm"},
    {"token_id":"44444444-4444-4444-8444-444444444444","position":1,"initiative":18,"controller":"gm"},
    {"token_id":"33333333-3333-4333-8333-333333333333","position":4,"initiative":9,"controller":"companion",
     "seat_id":"5e400000-0000-0000-0000-000000000001"}]',
  jsonb_build_array(jsonb_build_object('actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'kind', 'combat', 'visibility', 'all', 'body', jsonb_build_object(
      'combat_id', 'c4000000-0000-0000-0000-0000000000f1', 'step', 'start', 'round', 1))),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
) as id;
select is((select id from begun), pg_temp.combat(), 'a combat is begun and says its id');
select is((select round || ' ' || turn_position || ' ' || turn_done from public.combats where id = pg_temp.combat()),
  '1 1 false', 'at the first round, at the first slot, with nothing done');
select is((select started_by from public.combats), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'started by whoever the server says');
select is((select count(*)::int from public.combatants where combat_id = pg_temp.combat()), 5, 'the order is kept');
select is((pg_temp.k('22222222-2222-4222-8222-222222222222')).surprised, true, 'with who is surprised');
select is((pg_temp.k('44444444-4444-4444-8444-444444444444')).position, 1, 'and a group sharing a slot');
select is((pg_temp.turn()).combat_id, pg_temp.combat(), 'the turn of the table points at it');
select is(split_part(pg_temp.seen(), ' ', 1) || ' ' || split_part(pg_temp.seen(), ' ', 2), 'gm person', 'the first slot is the game master''s: a person answers at this table');
select ok(pg_temp.note('combat') >= 1, 'and the table is told');
select is((select count(*)::int from public.game_events where campaign_id = 'c4000000-0000-0000-0000-000000000001' and kind = 'combat'), 1, 'the start is in the record');
select throws_ok(
  $$ select public.combat_begin('c4000000-0000-0000-0000-000000000001', (select board from made),
       '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":1,"controller":"player"}]', '[]') $$,
  '55000', 'combat_running', 'a table has one combat at a time'
);
select throws_ok(
  $$ select public.combat_begin('c4000000-0000-0000-0000-000000000002', (select board from made),
       '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":1,"controller":"gm"}]', '[]') $$,
  '22023', 'not_active_board', 'a combat is on the active board of its own table'
);

-- A combat keeps the group where it is.
select throws_ok(
  $$ select public.board_activate((select other from made)) $$,
  '55000', 'combat_running', 'another board cannot be activated while a combat is on'
);
select throws_ok(
  $$ select public.board_apply_transfer((select board from made), pg_temp.board_version(), (select other from made), 1,
       '[{"id":"55555555-5555-4555-8555-555555555555","x":1,"y":1}]', null, 1, null, 1, null, null, null, null) $$,
  '55000', 'combat_running', 'and tokens cannot be taken to another board'
);
select is((select active_board_id from public.campaigns where id = 'c4000000-0000-0000-0000-000000000001'), (select board from made),
  'which stays the active one');


-- The turn passes on, once, and what the next one spent last time is renewed.
update public.combatants set moved_feet = 20, action_used = true, reaction_used = true, dodging = true
  where token_id = '11111111-1111-4111-8111-111111111111';
create temp table before_turn on commit drop as select (pg_temp.turn()).round as turn_round, version from public.combats;
select is(public.combat_advance(pg_temp.combat(), 1, 3, 1, 4, '[]'), '{"applied": false, "reason": "turn_moved"}'::jsonb,
  'a turn that is not the one now is not passed on');
select throws_ok(
  $$ select public.combat_advance(pg_temp.combat(), 1, 1, 1, 1, '[]') $$,
  '22023', 'that is not the turn that follows', 'nor is a turn that does not follow'
);
select throws_ok(
  $$ select public.combat_advance(pg_temp.combat(), 1, 1, 3, 2, '[]') $$,
  '22023', 'that is not the turn that follows', 'nor one that skips a round'
);
select throws_ok(
  $$ select public.combat_advance(pg_temp.combat(), 1, 1, 1, 9, '[]') $$,
  '22023', 'that is not the turn that follows', 'nor a slot that is not in the order'
);
select is(
  public.combat_advance(pg_temp.combat(), 1, 1, 1, 2, jsonb_build_array(jsonb_build_object(
    'actor_kind', 'ai_gm', 'kind', 'combat', 'visibility', 'all', 'body', jsonb_build_object(
      'combat_id', 'c4000000-0000-0000-0000-0000000000f1', 'step', 'turn', 'round', 1,
      'who', jsonb_build_object('token_id', '11111111-1111-4111-8111-111111111111', 'name', 'Aldara'))))),
  '{"applied": true, "round": 1, "position": 2}'::jsonb,
  'the turn goes to the next slot'
);
select is((select turn_position from public.combats), 2, 'which is the one in turn');
select ok((select version from public.combats) > (select version from before_turn), 'and the combat is a new version');
select is(public.combat_advance(pg_temp.combat(), 1, 1, 1, 2, '[]'), '{"applied": false, "reason": "turn_moved"}'::jsonb,
  'asked twice it passes once');
select is(
  (select moved_feet || ' ' || action_used || ' ' || reaction_used || ' ' || dodging
     from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'),
  '0 false false false', 'what the slot spent in its last turn is renewed');
select is(pg_temp.seen(), 'players - - ' || pg_temp.combat(),
  'a slot of a player gives the table to the players');
select ok((pg_temp.turn()).round > (select turn_round from before_turn), 'in a turn of the table of its own');
select is((select count(*)::int from public.game_events where campaign_id = 'c4000000-0000-0000-0000-000000000001' and kind = 'combat'), 2,
  'and the line of the turn is in the record');

-- Only the owner of a token of the slot in turn opens an answer.
select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', 'action');
select is((pg_temp.turn()).phase, 'players', 'what a player says out of their turn opens nothing');
select pg_temp.say('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'action');
select is((pg_temp.turn()).phase, 'players', 'nor what the game master does');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ooc');
select is((pg_temp.turn()).phase, 'players', 'nor what the player in turn says out of character');
select is(public.turn_open('c4000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 1), false,
  'turn_open itself refuses someone out of turn');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select is(pg_temp.seen(), 'gm person - ' || pg_temp.combat(),
  'what the player in turn does opens an answer, inside the turn');
select is((select turn_position from public.combats), 2, 'which is still that turn');
update public.campaigns set gm_mode = 'ia' where id = 'c4000000-0000-0000-0000-000000000001';
update public.turn_states set gm_step = 'ai' where campaign_id = 'c4000000-0000-0000-0000-000000000001';
select is(public.claim_turn_step('c4000000-0000-0000-0000-000000000001', 150) -> 'combat' ->> 'kind', 'answer',
  'the step of the AI in a turn of a player is the answer to what they did');
select ok((pg_temp.turn()).lease_id is not null, 'and the step holds a lease');
select public.finish_turn_step('c4000000-0000-0000-0000-000000000001', (pg_temp.turn()).lease_id, '[]', null);
update public.campaigns set gm_mode = 'humano' where id = 'c4000000-0000-0000-0000-000000000001';
update public.turn_states set phase = 'players', gm_step = null where campaign_id = 'c4000000-0000-0000-0000-000000000001';

-- What happens in a turn is kept in one transaction.
create temp table v on commit drop as select pg_temp.board_version() as board;
create temp table applied on commit drop as
select public.combat_apply(
  pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a1', (select board from made), (select board from v),
  '[{"id":"22222222-2222-4222-8222-222222222222","hp_current":8,"conditions":["prone"],"exhaustion":1,"death_failures":1,"stable":false}]',
  '[{"character_id":"c4c00000-0000-0000-0000-000000000001","current":9,"temporary":3}]',
  '[{"token_id":"11111111-1111-4111-8111-111111111111","attacks_made":1,"action_used":true}]',
  pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')
) as r;
select is((select r from applied), jsonb_build_object('applied', true, 'board_version', (select board from v) + 1),
  'an action is applied and says the new version of the board');
select is(pg_temp.board_version(), (select board from v) + 1, 'which is the version of the board');
select is((select hp_current || ' ' || conditions::text || ' ' || exhaustion || ' ' || death_failures from public.tokens
  where id = '22222222-2222-4222-8222-222222222222'), '8 {prone} 1 1', 'the token has its hit points and its conditions');
select is((select data -> 'hitPoints' from public.characters where id = 'c4c00000-0000-0000-0000-000000000001'),
  '{"current": 9, "temporary": 3}'::jsonb, 'the sheet of the character has its hit points, and the temporary ones');
select is((select attacks_made || ' ' || action_used from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'),
  '1 true', 'what was spent is counted');
select is((select count(*)::int from public.game_events where campaign_id = 'c4000000-0000-0000-0000-000000000001'
  and kind = 'combat_effect' and request_key = 'c4000000-0000-0000-0000-0000000000a1'), 1, 'and the line of it is in the record, under the key');
select is(
  public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a1', (select board from made), pg_temp.board_version(),
    '[{"id":"22222222-2222-4222-8222-222222222222","hp_current":1}]', '[]',
    '[{"token_id":"11111111-1111-4111-8111-111111111111","attacks_made":1}]',
    pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')),
  '{"applied": false, "reason": "replayed"}'::jsonb,
  'the same request again changes nothing'
);
select is((select hp_current from public.tokens where id = '22222222-2222-4222-8222-222222222222'), 8, 'not the hit points');
select is((select attacks_made from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'), 1::smallint, 'nor what was spent');
select is(
  public.combat_apply(pg_temp.combat(), 1, 4, 'c4000000-0000-0000-0000-0000000000a2', (select board from made), pg_temp.board_version(),
    '[]', '[]', '[]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')),
  '{"applied": false, "reason": "turn_moved"}'::jsonb,
  'an action for a turn that is not the one now is not applied'
);
select is(
  public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a3', (select board from made), (select board from v),
    '[{"id":"22222222-2222-4222-8222-222222222222","hp_current":1}]', '[]', '[]',
    pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')),
  '{"applied": false, "reason": "stale"}'::jsonb,
  'nor one made on a board that has since changed'
);
select is((select hp_current from public.tokens where id = '22222222-2222-4222-8222-222222222222'), 8, 'which leaves the token as it was');
select is(
  public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a4', (select board from made), pg_temp.board_version(),
    '[]', '[]', '[{"token_id":"11111111-1111-4111-8111-111111111111","attacks_made":1,"moved_feet":10}]',
    pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) -> 'applied',
  'true'::jsonb, 'a second action'
);
select is((select attacks_made || ' ' || moved_feet from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'),
  '2 10', 'adds to what was spent');

-- What is spent moves the version of the board once, even when no token changes.
create temp table before_spend on commit drop as select pg_temp.board_version() as board;
create temp table spend_only on commit drop as
select public.combat_apply(
  pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000b1', (select board from made), (select board from before_spend),
  '[]', '[]', '[{"token_id":"11111111-1111-4111-8111-111111111111","bonus_used":true}]',
  pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')
) as r;
select is((select r from spend_only), jsonb_build_object('applied', true, 'board_version', (select board from before_spend) + 1),
  'a spend with no token change says the new version of the board');
select is(pg_temp.board_version(), (select board from before_spend) + 1, 'which moved once');
select is(
  public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000b2', (select board from made), (select board from before_spend),
    '[]', '[]', '[{"token_id":"11111111-1111-4111-8111-111111111111","attacks_made":1}]',
    pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')),
  '{"applied": false, "reason": "stale"}'::jsonb,
  'a second spend made on the old version is stale'
);
select is((select attacks_made from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'), 2::smallint,
  'and spends nothing');
create temp table before_nothing on commit drop as select pg_temp.board_version() as board;
select public.combat_apply(
  pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000b3', (select board from made), (select board from before_nothing),
  '[]', '[]', '[]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222'));
select is(pg_temp.board_version(), (select board from before_nothing), 'an apply that changes and spends nothing leaves the version');
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a5', (select board from made), pg_temp.board_version(),
       '[{"id":"22222222-2222-4222-8222-222222222222","hp_current":-1000000}]', '[]', '[]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  '23514', null, 'hit points out of range are refused'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a6', (select board from made), pg_temp.board_version(),
       '[{"id":"22222222-2222-4222-8222-222222222222","name":"x"}]', '[]', '[]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  '22023', null, 'a key of a token that is not one is refused'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a7', (select board from made), pg_temp.board_version(),
       '[{"id":"99999999-9999-4999-8999-999999999999","hp_current":1}]', '[]', '[]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  'P0002', 'no such token', 'a token that is not on the board is refused'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a8', (select board from made), pg_temp.board_version(),
       '[]', '[{"character_id":"c4c00000-0000-0000-0000-0000000000ff","current":1}]', '[]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  'P0002', 'no such character on this board', 'nor a sheet of someone who is not there'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000a9', (select board from made), pg_temp.board_version(),
       '[]', '[]', '[{"token_id":"99999999-9999-4999-8999-999999999999","attacks_made":1}]', pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  'P0002', 'no such combatant', 'nor what is spent by someone who is not in the order'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000aa', (select board from made), pg_temp.board_version(),
       '[]', '[]', '[]', '[{"actor_kind":"ai_gm","kind":"narration","visibility":"all","body":{"text":"Hola"}}]') $$,
  '22023', 'an event that is not of a combat', 'a line of the record that is not about a combat is refused'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000ab', (select board from made), pg_temp.board_version(),
       '[]', '[]', '[]', '[{"actor_kind":"ai_gm","kind":"combat_effect","visibility":"all","body":{"what":"explode","who":null}}]') $$,
  '23514', null, 'and so is one whose body is not right'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, null, (select board from made), pg_temp.board_version(), '[]', '[]', '[]',
       pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  '22023', null, 'an action with no key is refused'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000ac', (select board from made), pg_temp.board_version(), '[]', '[]', '[]', '[]') $$,
  '22023', null, 'and so is one with no line to carry the key'
);
select throws_ok(
  $$ select public.combat_apply(pg_temp.combat(), 1, 2, 'c4000000-0000-0000-0000-0000000000ad', (select other from made), 1, '[]', '[]', '[]',
       pg_temp.line('damage', '22222222-2222-4222-8222-222222222222')) $$,
  '22023', 'that is not the board of this combat', 'or one on another board'
);

-- A move spends its feet in the same transaction.
select throws_ok(
  $$ select public.board_apply_move((select board from made), '22222222-2222-4222-8222-222222222222', 4, 5, pg_temp.board_version(), 'AA==', '{}',
       pg_temp.combat(), 1, 2, 5) $$,
  '55000', 'it is not the turn of that token', 'a token that is not of the slot in turn does not move'
);
select throws_ok(
  $$ select public.board_apply_move((select board from made), '11111111-1111-4111-8111-111111111111', 2, 2, pg_temp.board_version(), 'AA==', '{}',
       pg_temp.combat(), 2, 2, 5) $$,
  '55000', 'the turn has moved', 'nor does one in a turn that is not the one now'
);
select throws_ok(
  $$ select public.board_apply_move((select board from made), '11111111-1111-4111-8111-111111111111', 2, 2, pg_temp.board_version(), 'AA==', '{}',
       pg_temp.combat(), 1, 2, 5000) $$,
  '22023', null, 'nor one that costs what a move cannot'
);
select throws_ok(
  $$ select public.board_apply_move((select board from made), '11111111-1111-4111-8111-111111111111', 2, 2, 1, 'AA==', '{}',
       pg_temp.combat(), 1, 2, 5) $$,
  '40001', 'the board has changed', 'nor one on a board that has changed'
);
select is((pg_temp.k('11111111-1111-4111-8111-111111111111')).moved_feet, 10, 'and none of those spent anything');
select is(
  public.board_apply_move((select board from made), '11111111-1111-4111-8111-111111111111', 2, 2, pg_temp.board_version(), 'AA==', '{}',
    pg_temp.combat(), 1, 2, 5),
  pg_temp.board_version(), 'a move of the token in turn is made, and says the version of the board'
);
select is((select x || ',' || y from public.tokens where id = '11111111-1111-4111-8111-111111111111'), '2,2', 'the token is there');
select is((pg_temp.k('11111111-1111-4111-8111-111111111111')).moved_feet, 15, 'and has spent the feet');

-- Companions have their slot.
select is(public.combat_advance(pg_temp.combat(), 1, 2, 1, 4, '[]'), '{"applied": true, "round": 1, "position": 4}'::jsonb,
  'the turn goes on to a companion');
select is(pg_temp.seen(), 'companions - 5e400000-0000-0000-0000-000000000001 ' || pg_temp.combat(),
  'and the table to its seat');
select is(public.combat_advance(pg_temp.combat(), 1, 4, 2, 1, '[]'), '{"applied": true, "round": 2, "position": 1}'::jsonb,
  'then the next round begins');
select is(pg_temp.seen(), 'gm person - ' || pg_temp.combat(), 'with the game master, and no seat');

-- Others join, and others leave.
insert into public.tokens (id, board_id, side, x, y, size, category, label, hp_current, hp_max)
values ('66666666-6666-4666-8666-666666666666', (select board from made), 'foe', 6, 6, 1, 'medium', 'Lobo', 11, 11);
select is(public.combat_advance(pg_temp.combat(), 2, 1, 2, 2, '[]'), '{"applied": true, "round": 2, "position": 2}'::jsonb, 'back to the player');
select is(
  public.combat_join(pg_temp.combat(), 1, 2,
    '[{"token_id":"11111111-1111-4111-8111-111111111111","position":2,"initiative":15,"controller":"player"}]', '[]'),
  '{"applied": false, "reason": "turn_moved"}'::jsonb,
  'the order of a combat is not changed from an old turn'
);
select is(
  public.combat_join(pg_temp.combat(), 2, 2,
    '[{"token_id":"11111111-1111-4111-8111-111111111111","position":2,"initiative":15,"controller":"player"},
      {"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":18,"controller":"gm"},
      {"token_id":"66666666-6666-4666-8666-666666666666","position":5,"initiative":3,"controller":"gm"},
      {"token_id":"33333333-3333-4333-8333-333333333333","position":4,"initiative":9,"controller":"companion",
       "seat_id":"5e400000-0000-0000-0000-000000000001"}]',
    jsonb_build_array(jsonb_build_object('actor_kind', 'ai_gm', 'kind', 'combat_effect', 'visibility', 'all',
      'body', jsonb_build_object('what', 'action', 'who', null, 'action_id', 'dodge')))),
  '{"applied": true, "round": 2, "position": 2}'::jsonb,
  'a creature joins and another leaves, and the turn stays with the same slot'
);
select is((select array_agg(position order by position, token_id::text) from public.combatants), array[1, 2, 4, 5], 'the order is the new one');
select is((pg_temp.k('11111111-1111-4111-8111-111111111111')).moved_feet, 0, 'and what is spent by the others is not lost (renewed at this turn)');
select is(
  public.combat_join(pg_temp.combat(), 2, 2,
    '[{"token_id":"11111111-1111-4111-8111-111111111111","position":6,"initiative":15,"controller":"player"},
      {"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":18,"controller":"gm"}]', '[]'),
  '{"applied": true, "round": 2, "position": 6}'::jsonb,
  'a slot that is moved takes its turn with it'
);
select throws_ok(
  $$ select public.combat_join(pg_temp.combat(), 2, 6, '[]', '[]') $$,
  '22023', 'the order of a combat is a list of 1 to 200', 'an order cannot be empty'
);
select throws_ok(
  $$ select public.combat_join(pg_temp.combat(), 2, 6, '[{"token_id":"99999999-9999-4999-8999-999999999999","position":1,"initiative":1,"controller":"gm"}]', '[]') $$,
  'P0002', 'no such token', 'nor hold what is not on the board'
);
select throws_ok(
  $$ select public.combat_join(pg_temp.combat(), 2, 6, '[{"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":1,"controller":"companion","seat_id":null}]', '[]') $$,
  '23514', null, 'a companion needs its seat'
);

-- A token that leaves the board leaves the order.
delete from public.tokens where id = '22222222-2222-4222-8222-222222222222';
select is((select count(*)::int from public.combatants), 1, 'and so does one that is taken off the board');

-- The end, which takes off the conditions that end with it from those that fought.
update public.tokens set conditions = '{poisoned,prone,frightened}'
  where id in ('11111111-1111-4111-8111-111111111111', '55555555-5555-4555-8555-555555555555');
select is(public.combat_finish(pg_temp.combat(), jsonb_build_array(jsonb_build_object('actor_kind', 'ai_gm', 'kind', 'combat',
  'visibility', 'all', 'body', jsonb_build_object('combat_id', 'c4000000-0000-0000-0000-0000000000f1', 'step', 'end', 'round', 2, 'reason', 'gm'))), '{prone,frightened,stunned}'),
  true, 'a combat ends');
select is((select conditions from public.tokens where id = '11111111-1111-4111-8111-111111111111'), '{poisoned}'::text[],
  'and takes off who fought what ends with it');
select is((select conditions from public.tokens where id = '55555555-5555-4555-8555-555555555555'),
  '{poisoned,prone,frightened}'::text[], 'but not off who did not fight');
select is((select count(*)::int from public.combats) + (select count(*)::int from public.combatants), 0, 'with its order');
select is(pg_temp.seen(), 'players - - -', 'and the table is with the players');
select is((select count(*)::int from public.game_events where campaign_id = 'c4000000-0000-0000-0000-000000000001'
  and kind = 'combat' and body ->> 'step' = 'end'), 1, 'the end is in the record');
select is(public.combat_finish('c4000000-0000-0000-0000-0000000000f9', '[]'), false, 'one that is over is not over again');
select lives_ok(
  $$ select public.board_activate((select other from made)) $$,
  'the group can be taken to another board again'
);
select lives_ok(
  $$ select public.board_apply_transfer((select other from made), (select version from public.boards where id = (select other from made)),
       (select board from made), pg_temp.board_version(),
       '[{"id":"88888888-8888-4888-8888-888888888888","x":0,"y":1}]', null, 1, null, 1, 'AA==', '{}', 'AA==', '{}') $$,
  'and tokens too'
);
update public.campaigns set active_board_id = (select board from made) where id = 'c4000000-0000-0000-0000-000000000001';

-- A step of the AI that holds the lease finishes the turn itself.
update public.turn_states set phase = 'gm', gm_step = 'ai', busy_until = now() + interval '1 minute', lease_id = gen_random_uuid(),
  round = 40 where campaign_id = 'c4000000-0000-0000-0000-000000000001';
create temp table begun2 on commit drop as
select public.combat_begin(
  'c4000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":15,"controller":"player"}]', '[]'
) as id;
select is(pg_temp.seen() || ' ' || (pg_temp.turn()).round, 'gm ai - ' || (select id from begun2) || ' 40',
  'a combat begun in the step of the AI does not take the turn until that step is over');
select is((select started_by from public.combats), null::uuid, 'and nobody started it, if the server says nobody did');
select is(public.combat_finish((select id from begun2), '[]'), true, 'when it ends in that step');
select is(pg_temp.seen(), 'gm ai - -', 'the step is left to finish the turn');
update public.turn_states set busy_until = null, lease_id = null, phase = 'players', gm_step = null
  where campaign_id = 'c4000000-0000-0000-0000-000000000001';

-- The server may give the id of the combat, so the lines that open it can name it.
create temp table begun_with_id on commit drop as
select public.combat_begin(
  'c4000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":15,"controller":"gm"}]', '[]',
  null, 'c4000000-0000-0000-0000-0000000000a1'
) as id;
select is((select id from begun_with_id), 'c4000000-0000-0000-0000-0000000000a1'::uuid, 'a combat may be begun under an id of the server');
select is(public.combat_finish((select id from begun_with_id), '[]'), true, 'and ends as any other');

-- A board that goes takes its combat with it.
create temp table begun3 on commit drop as
select public.combat_begin(
  'c4000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":15,"controller":"gm"}]', '[]'
) as id;
select is((pg_temp.turn()).phase, 'gm', 'a combat in a slot of the game master');
delete from public.boards where id = (select board from made);
select is((select count(*)::int from public.combats), 0, 'a board that is deleted takes its combat with it');
select is(pg_temp.seen(), 'players - - -', 'and the table is back with the players');

-- Closed to the browser.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select * from public.combats $$, '42501', null, 'not even the game master reads a combat');
select throws_ok($$ select * from public.combatants $$, '42501', null, 'or its order');
select throws_ok($$ select public.combat_finish('c4000000-0000-0000-0000-0000000000f9', '[]') $$, '42501', null, 'or ends one');
select is((select count(*)::int from public.turn_states where combat_id is null), 1, 'the turn is read all the same');
reset role;
select * from finish();
rollback;
