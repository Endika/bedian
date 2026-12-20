begin;
select plan(44);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('5e000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Busca', 'srd-5.2', 'campaign', 'humano'),
  ('5e000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Otra', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('5e000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

-- The whole map holds a secret door (the 6 of the second byte) and the snapshot a wall in its place.
create temp table made on commit drop as
select
  (public.board_create(
    '5e000000-0000-0000-0000-000000000001', 'Cripta', 2,
    '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQY=","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":null,"character_id":null,"x":3,"y":3,"size":1,
       "category":"medium","label":"Brisa","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"33333333-3333-4333-8333-333333333333","side":"party","owner_id":null,"character_id":null,"x":5,"y":5,"size":1,
       "category":"medium","label":"Cael","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board,
  (public.board_create(
    '5e000000-0000-0000-0000-000000000002', 'Ajena', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"99999999-9999-4999-8999-999999999999","side":"party","owner_id":null,"character_id":null,"x":1,"y":1,"size":1,
       "category":"medium","label":"Ajeno","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as other;
update public.campaigns set active_board_id = (select board from made)
  where id = '5e000000-0000-0000-0000-000000000001';

create function pg_temp.version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;
create function pg_temp.seq() returns int language sql as $$
  select coalesce((select max(seq)::int from public.game_events where campaign_id = '5e000000-0000-0000-0000-000000000001'), 0)
$$;
create function pg_temp.notices() returns int language sql as $$
  select coalesce((select sum(version)::int from public.table_notices where campaign_id = '5e000000-0000-0000-0000-000000000001'), 0)
$$;
create function pg_temp.lines() returns int language sql as $$
  select count(*)::int from public.game_events where campaign_id = '5e000000-0000-0000-0000-000000000001' and kind = 'combat_roll'
$$;
create function pg_temp.line(p_key text, p_token text, p_name text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'actor_kind', 'person', 'actor_user_id', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    'kind', 'combat_roll', 'visibility', 'all',
    'body', jsonb_build_object(
      'roll_id', p_key, 'what', 'check', 'who', jsonb_build_object('token_id', p_token, 'name', p_name),
      'spec', '1d20+2', 'total', 12, 'natural', 10, 'label', 'Buscar')))
$$;
create function pg_temp.marks(p_zone text, p_score int, p_dc int) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('zone_id', p_zone, 'score', p_score, 'dc', p_dc))
$$;
-- A search outside a combat, by Aldara unless another token is named.
create function pg_temp.search(p_key text, p_marks jsonb, p_bump boolean, p_token text default '11111111-1111-4111-8111-111111111111')
returns jsonb language sql as $$
  select public.board_search(
    '5e000000-0000-0000-0000-000000000001', (select board from made), pg_temp.version(), p_key::uuid,
    p_token::uuid, pg_temp.line(p_key, p_token, 'Alguien'), p_marks, p_bump)
$$;

-- Who may call what: only the server writes a search, and the helper is nobody's.
select ok(
  has_function_privilege('service_role', 'public.board_search(uuid, uuid, int, uuid, uuid, jsonb, jsonb, boolean, uuid, int, int, jsonb, jsonb, jsonb, int, text, uuid[])', 'execute')
    and not has_function_privilege('authenticated', 'public.board_search(uuid, uuid, int, uuid, uuid, jsonb, jsonb, boolean, uuid, int, int, jsonb, jsonb, jsonb, int, text, uuid[])', 'execute')
    and not has_function_privilege('anon', 'public.board_search(uuid, uuid, int, uuid, uuid, jsonb, jsonb, boolean, uuid, int, int, jsonb, jsonb, jsonb, int, text, uuid[])', 'execute'),
  'only the server writes a search'
);
select ok(
  not has_function_privilege('service_role', 'public.board_keep_search(uuid, uuid, jsonb, boolean, jsonb, jsonb, int, text, uuid[])', 'execute')
    and not has_function_privilege('authenticated', 'public.board_keep_search(uuid, uuid, jsonb, boolean, jsonb, jsonb, int, text, uuid[])', 'execute')
    and not has_function_privilege('anon', 'public.board_keep_search(uuid, uuid, jsonb, boolean, jsonb, jsonb, int, text, uuid[])', 'execute'),
  'the helper that keeps what it found is for no role at all'
);
select is(
  (select count(*)::int from pg_proc where proname = 'board_search' and pronamespace = 'public'::regnamespace),
  1, 'there is one function of that name'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok(
  $$ select public.board_search('5e000000-0000-0000-0000-000000000001', (select board from made), 1, 'e0000000-0000-4000-8000-0000000000aa',
       '11111111-1111-4111-8111-111111111111', '[]', '[]', false) $$,
  '42501', null, 'not even the player who searches writes it from the browser'
);
reset role;

-- The first line of a table makes its notices: it is not what is measured below.
select pg_temp.search('e0000000-0000-4000-8000-0000000000a0', '[]', false);

-- A search with nothing to find: one line, no mark, and the version of the board does not move.
create temp table before_nothing on commit drop as
select pg_temp.version() as v, pg_temp.seq() as s, pg_temp.notices() as n;
create temp table nothing_answer as
select pg_temp.search('e0000000-0000-4000-8000-000000000001', '[]', false) as answer;
create temp table nothing on commit drop as
select pg_temp.version() - (select v from before_nothing) as dv, pg_temp.seq() - (select s from before_nothing) as ds,
  pg_temp.notices() - (select n from before_nothing) as dn;
select is((select (answer ->> 'applied')::boolean from nothing_answer), true, 'a search is written');
select is((select (answer ->> 'board_version')::int from nothing_answer), pg_temp.version(), 'and answers the version of the board');
select is((select dv from nothing), 0, 'the version of the board does not move');
select is((select ds from nothing), 1, 'and the record has one line more');
select is((select count(*)::int from public.board_secret_marks where board_id = (select board from made)), 0, 'with no mark');

-- A search that fails writes exactly as far as anybody can tell: the same line, the same version, the same notices.
create temp table before_miss on commit drop as
select pg_temp.version() as v, pg_temp.seq() as s, pg_temp.notices() as n;
create temp table miss_answer as
select pg_temp.search('e0000000-0000-4000-8000-000000000002', pg_temp.marks('losa', 8, 15), false) as answer;
create temp table miss on commit drop as
select pg_temp.version() - (select v from before_miss) as dv, pg_temp.seq() - (select s from before_miss) as ds,
  pg_temp.notices() - (select n from before_miss) as dn;
select is((select dv from miss), (select dv from nothing), 'the version moves as it does for a search with nothing to find');
select is((select ds from miss), (select ds from nothing), 'the record, as well');
select is((select dn from miss), (select dn from nothing), 'and the notices of the table');
select is(
  (select answer - 'board_version' from miss_answer), (select answer - 'board_version' from nothing_answer),
  'and the answer'
);
select is(
  (select score || '/' || dc || '/' || found || '/' || how from public.board_secret_marks where zone_id = 'losa'),
  '8/15/false/search', 'the mark is kept for the game master, with how it came to be'
);

-- A search that finds: the version of the board moves, so the table asks again for what it found.
create temp table before_hit on commit drop as
select pg_temp.version() as v, pg_temp.seq() as s;
select pg_temp.search('e0000000-0000-4000-8000-000000000003', pg_temp.marks('losa', 17, 15), true);
select is(pg_temp.version() - (select v from before_hit), 1, 'it moves the version of the board once');
select is(pg_temp.seq() - (select s from before_hit), 1, 'with one line in the record, the same as a miss');
select is(
  (select score || '/' || found from public.board_secret_marks where zone_id = 'losa' and token_id = '11111111-1111-4111-8111-111111111111'),
  '17/true', 'the better score replaces the worse');

-- The same key writes nothing twice.
create temp table before_again on commit drop as
select pg_temp.version() as v, pg_temp.seq() as s;
select is(
  pg_temp.search('e0000000-0000-4000-8000-000000000003', pg_temp.marks('losa', 30, 15), true),
  '{"applied": false, "reason": "replayed"}'::jsonb, 'asking again with the key says it was done'
);
select is(pg_temp.version(), (select v from before_again), 'the version does not move');
select is(pg_temp.seq(), (select s from before_again), 'nor the record');
select is((select score from public.board_secret_marks where zone_id = 'losa'), 17, 'nor the marks');

-- A worse score does not take the place of a better one, whatever it finds.
select pg_temp.search('e0000000-0000-4000-8000-000000000004', pg_temp.marks('losa', 9, 15), false);
select is((select score from public.board_secret_marks where zone_id = 'losa'), 17, 'the best score is kept');

-- A step on a zone that warns has no score: a search that meets the zone writes one in its place.
insert into public.board_secret_marks (board_id, zone_id, token_id, score, dc, how)
  values ((select board from made), 'aviso', '11111111-1111-4111-8111-111111111111', null, null, 'step');
select pg_temp.search('e0000000-0000-4000-8000-000000000005', pg_temp.marks('aviso', 12, 10), true);
select is(
  (select score || '/' || how from public.board_secret_marks where zone_id = 'aviso'), '12/search',
  'it replaces what has no score'
);

-- Each character has its own mark.
select pg_temp.search('e0000000-0000-4000-8000-000000000006', pg_temp.marks('losa', 5, 15), false, '22222222-2222-4222-8222-222222222222');
select is((select count(*)::int from public.board_secret_marks where zone_id = 'losa'), 2, 'there is one for each character');

-- A secret door that the search found is revealed with it, in the same step.
create temp table before_door on commit drop as
select pg_temp.version() as v, pg_temp.seq() as s;
select public.board_search(
  '5e000000-0000-0000-0000-000000000001', (select board from made), pg_temp.version(), 'e0000000-0000-4000-8000-000000000007',
  '33333333-3333-4333-8333-333333333333', pg_temp.line('e0000000-0000-4000-8000-000000000007', '33333333-3333-4333-8333-333333333333', 'Cael'),
  pg_temp.marks('puerta', 18, 10), true,
  null, null, null, '[]',
  '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE=","zones":[],"tokens":[],"lights":[]}', 3, 'Ag==', '{}'
);
select is(
  (select data ->> 'edges' from public.board_secrets where board_id = (select board from made)), 'EQE=',
  'the whole map holds the door, no longer secret'
);
select is(
  (select map_snapshot ->> 'edges' from public.boards where id = (select board from made)), 'EQE=',
  'and players are shown it'
);
select ok(pg_temp.version() > (select v from before_door), 'the version of the board moves');
select is(pg_temp.seq() - (select s from before_door), 1, 'with the one line of the roll');
select is(
  (select explored from public.fog where board_id = (select board from made) and group_key = 'party'),
  public.fog_union('AQ==', 'Ag=='), 'and the sight with the door is recorded with the memory of the party'
);

-- What does not hold together is refused whole: nothing of the search is written.
create temp table before_bad on commit drop as
select pg_temp.version() as v, pg_temp.seq() as s, (select count(*) from public.board_secret_marks) as n;
select throws_ok(
  $$ select pg_temp.search('e0000000-0000-4000-8000-000000000008', pg_temp.marks('mala', 5, 99), false) $$,
  '23514', null, 'a difficulty no zone has is refused'
);
select throws_ok(
  $$ select pg_temp.search('e0000000-0000-4000-8000-000000000009', '{}', false) $$,
  '22023', null, 'marks that are not a list are refused'
);
select throws_ok(
  $$ select pg_temp.search('e0000000-0000-4000-8000-00000000000a', '[]', false, '99999999-9999-4999-8999-999999999999') $$,
  'P0002', null, 'a token that is not of the board is refused'
);
select throws_ok(
  $$ select public.board_search(
       '5e000000-0000-0000-0000-000000000001', (select board from made), pg_temp.version(), 'e0000000-0000-4000-8000-00000000000b',
       '11111111-1111-4111-8111-111111111111', pg_temp.line('e0000000-0000-4000-8000-00000000000b', '11111111-1111-4111-8111-111111111111', 'A'),
       '[]', false, null, null, null, '[]', '{"edges":"EQE=","zones":[],"tokens":[]}', null, null) $$,
  '22023', null, 'a map without its whole is refused'
);
select is(pg_temp.seq(), (select s from before_bad), 'none of them left a line');
select is((select count(*) from public.board_secret_marks), (select n from before_bad), 'nor a mark');

-- A board that is not at the version the caller saw is left alone.
select is(
  public.board_search(
    '5e000000-0000-0000-0000-000000000001', (select board from made), pg_temp.version() - 1, 'e0000000-0000-4000-8000-00000000000c',
    '11111111-1111-4111-8111-111111111111', pg_temp.line('e0000000-0000-4000-8000-00000000000c', '11111111-1111-4111-8111-111111111111', 'A'),
    pg_temp.marks('nueva', 20, 10), true),
  '{"applied": false, "reason": "stale"}'::jsonb, 'a search made on an old version is not written'
);
select is((select count(*)::int from public.board_secret_marks where zone_id = 'nueva'), 0, 'with no mark');

-- In a combat the search takes the action of the turn, whatever it finds.
select public.combat_begin('5e000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":10,"controller":"player"},
    {"token_id":"22222222-2222-4222-8222-222222222222","position":2,"initiative":8,"controller":"player"}]',
  '[]', null);
select is(
  pg_temp.search('e0000000-0000-4000-8000-00000000000d', '[]', false),
  '{"applied": false, "reason": "combat_running"}'::jsonb, 'with a combat on, a search outside it is not written'
);
create function pg_temp.fight(p_key text, p_marks jsonb, p_round int, p_position int, p_token text)
returns jsonb language sql as $$
  select public.board_search(
    '5e000000-0000-0000-0000-000000000001', (select board from made), pg_temp.version(), p_key::uuid,
    p_token::uuid, pg_temp.line(p_key, p_token, 'Alguien'), p_marks, false,
    (select id from public.combats where campaign_id = '5e000000-0000-0000-0000-000000000001'), p_round, p_position,
    jsonb_build_array(jsonb_build_object('token_id', p_token, 'action_used', true)))
$$;
create temp table before_turn on commit drop as
select pg_temp.version() as v, pg_temp.seq() as s;
select is(
  (pg_temp.fight('e0000000-0000-4000-8000-00000000000e', pg_temp.marks('turno', 7, 15), 1, 2, '22222222-2222-4222-8222-222222222222') ->> 'reason'),
  'turn_moved', 'a search in a turn that is not the one now is not written'
);
select is(pg_temp.seq(), (select s from before_turn), 'with no line');
select is((select count(*)::int from public.board_secret_marks where zone_id = 'turno'), 0, 'and no mark');
select is(
  (pg_temp.fight('e0000000-0000-4000-8000-00000000000f', pg_temp.marks('turno', 7, 15), 1, 1, '11111111-1111-4111-8111-111111111111') ->> 'applied')::boolean,
  true, 'a search in the turn is written'
);
select is(
  (select action_used from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'), true,
  'and the action is spent'
);
select is((select count(*)::int from public.board_secret_marks where zone_id = 'turno'), 1, 'with its mark');

select * from finish();
rollback;
