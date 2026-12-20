begin;
select plan(34);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('5d000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('5d000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

-- The whole map holds a secret door (the 6 of the second byte) and the snapshot a wall in its place.
create temp table made on commit drop as
select
  (public.board_create(
    '5d000000-0000-0000-0000-000000000001', 'Cripta', 2,
    '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQY=","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":null,"character_id":null,"x":3,"y":3,"size":1,
       "category":"medium","label":"Brisa","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from made)
  where id = '5d000000-0000-0000-0000-000000000001';

create function pg_temp.version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;
create function pg_temp.footprint() returns text language sql as $$
  select coalesce((select max(seq)::text from public.game_events where campaign_id = '5d000000-0000-0000-0000-000000000001'), '-')
    || '/' || coalesce((select sum(version)::text from public.table_notices where campaign_id = '5d000000-0000-0000-0000-000000000001'), '-')
$$;
create function pg_temp.secret_edges() returns text language sql as $$
  select data ->> 'edges' from public.board_secrets where board_id = (select board from made)
$$;
create function pg_temp.shown_edges() returns text language sql as $$
  select map_snapshot ->> 'edges' from public.boards where id = (select board from made)
$$;

-- Who may call what: only the server moves a token and marks what it noticed, and the helper is nobody's.
select ok(
  has_function_privilege('service_role', 'public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb)', 'execute'),
  'only the server moves, marks and reveals'
);
select is(
  (select count(*)::int from pg_proc where proname = 'board_move_noticing' and pronamespace = 'public'::regnamespace),
  1, 'there is one function of that name, so a call with fewer arguments is not ambiguous'
);
select ok(
  not has_function_privilege('service_role', 'public.board_keep_marks(uuid, uuid, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_keep_marks(uuid, uuid, jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.board_keep_marks(uuid, uuid, jsonb)', 'execute'),
  'the helper that keeps the marks is for no role of the web, nor for the server'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 2, 1, 1, 'AA==', '{}', '[]',
       null, null, null, null, '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE="}', 2) $$,
  '42501', null, 'not even the game master reveals a door from the browser'
);
reset role;

-- A move that finds nothing writes as it did: the map is left as it was.
create temp table before_quiet on commit drop as select pg_temp.version() as v, pg_temp.footprint() as f;
select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 2, 1, pg_temp.version(), 'AA==', '{}',
  '[{"zone_id":"losa","score":5,"dc":10}]');
create temp table quiet on commit drop as select pg_temp.version() - (select v from before_quiet) as dv, pg_temp.footprint() as f;
select is(pg_temp.secret_edges(), 'EQY=', 'a move without a door leaves the whole map as it was');
select is(pg_temp.shown_edges(), 'EQE=', 'and what players are shown');
select is((select count(*)::int from public.board_secret_marks where zone_id = 'losa' and not found), 1, 'and keeps its marks');

-- A move that finds a door reveals it in the same transaction.
create temp table before_loud on commit drop as select pg_temp.version() as v, pg_temp.footprint() as f;
create temp table answer as
select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 3, 1, pg_temp.version(), 'Ag==', '{}',
  '[{"zone_id":"puerta","score":17,"dc":10}]', null, null, null, null,
  '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE=","zones":[],"tokens":[],"lights":[]}', 3) as v;
select is((select v from answer), pg_temp.version(), 'a move that reveals a door answers the version of the board');
select is((select x || ',' || y from public.tokens where id = '11111111-1111-4111-8111-111111111111'), '3,1', 'the token has moved');
select is((select found from public.board_secret_marks where zone_id = 'puerta'), true, 'its mark is kept');
select is(pg_temp.secret_edges(), 'EQE=', 'the whole map holds the door, no longer secret');
select is(pg_temp.shown_edges(), 'EQE=', 'and players are shown it');
select is(
  (select schema_version from public.boards where id = (select board from made)), 3,
  'with the schema version it was written in'
);
select is(
  pg_temp.version() - (select v from before_loud), (select dv from quiet) + 1,
  'the version of the board moves once more, as for any door that changes'
);
select is(split_part(pg_temp.footprint(), '/', 1), split_part((select f from before_loud), '/', 1), 'and no line is added to the record');
select is(
  (select explored from public.fog where board_id = (select board from made) and group_key = 'party'),
  public.fog_union('AQ==', 'Ag=='),
  'the sight of the move is recorded with the memory of the party, in the same step'
);

-- A map to write comes whole or not at all.
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, pg_temp.version(), 'AA==', '{}', '[]',
       null, null, null, null, '{"edges":"EQE=","zones":[],"tokens":[]}', null, null) $$,
  '22023', null, 'a snapshot without the whole map is refused'
);
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, pg_temp.version(), 'AA==', '{}', '[]',
       null, null, null, null, null, '{"edges":"EQE="}', 3) $$,
  '22023', null, 'nor the whole map without the snapshot'
);
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, pg_temp.version(), 'AA==', '{}', '[]',
       null, null, null, null, '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE="}', null) $$,
  '22023', null, 'nor both without the schema version'
);
select is((select x from public.tokens where id = '11111111-1111-4111-8111-111111111111'), 3, 'and the token has not moved');

-- A snapshot that still holds a secret door is refused whole: no move, no mark, no door.
create temp table before_leak on commit drop as
select pg_temp.version() as v, pg_temp.footprint() as f, (select count(*) from public.board_secret_marks) as n;
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, pg_temp.version(), 'AA==', '{}',
       '[{"zone_id":"fuga","score":25,"dc":10}]', null, null, null, null,
       '{"edges":"EQY=","zones":[],"tokens":[]}', '{"edges":"EQE=","zones":[],"tokens":[],"lights":[]}', 3) $$,
  '23514', null, 'a snapshot that shows a secret door is refused'
);
select is((select x from public.tokens where id = '11111111-1111-4111-8111-111111111111'), 3, 'the move is not made');
select is((select count(*)::int from public.board_secret_marks where zone_id = 'fuga'), 0, 'nor the marks written');

-- Two on the same version: the second finds the board changed and leaves nothing.
create temp table same as select pg_temp.version() as v;
select public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 3, 2, (select v from same), 'AA==', '{}',
  '[{"zone_id":"primera","score":11,"dc":10}]', null, null, null, null,
  '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE=","zones":[],"tokens":[],"lights":[]}', 3);
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, (select v from same), 'AA==', '{}',
       '[{"zone_id":"segunda","score":11,"dc":10}]', null, null, null, null,
       '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE=","zones":[],"tokens":[],"lights":[]}', 3) $$,
  '40001', 'the board has changed', 'the second of two that find it at once is refused'
);
select is(
  (select array_agg(zone_id order by zone_id) from public.board_secret_marks where zone_id in ('primera', 'segunda')),
  array['primera'], 'and leaves no mark'
);

-- An unknown board or token raises and writes nothing.
select throws_ok(
  $$ select public.board_move_noticing('99999999-9999-4999-8999-999999999999', '11111111-1111-4111-8111-111111111111', 4, 1, 1, 'AA==', '{}', '[]') $$,
  'P0002', 'no such board', 'a board that is not there is refused'
);
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '99999999-9999-4999-8999-999999999999', 4, 1, pg_temp.version(), 'AA==', '{}', '[]',
       null, null, null, null, '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE=","zones":[],"tokens":[],"lights":[]}', 3) $$,
  'P0002', 'no such token', 'so is a token that is not there'
);

-- The marks keep their own rules: a list of at most 800, checked with the move.
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, pg_temp.version(), 'AA==', '{}', '{}') $$,
  '22023', null, 'the marks must be a list'
);
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 4, 3, pg_temp.version(), 'AA==', '{}',
       (select jsonb_agg(jsonb_build_object('zone_id', 'exceso' || g, 'score', 5, 'dc', 10)) from generate_series(1, 801) g)) $$,
  '22023', null, 'one of 801 is refused'
);
select is((select y from public.tokens where id = '22222222-2222-4222-8222-222222222222'), 2, 'and does not move the token');

-- In a combat the door goes with the feet.
select public.combat_begin(
  '5d000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":15,"controller":"player"}]', '[]'
);
create function pg_temp.combat() returns uuid language sql as $$
  select id from public.combats where campaign_id = '5d000000-0000-0000-0000-000000000001'
$$;
update public.board_secrets set data = jsonb_set(data, '{edges}', '"EQY="') where board_id = (select board from made);
select is(
  public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, pg_temp.version(), 'AA==', '{}',
    '[{"zone_id":"combate","score":14,"dc":10}]', pg_temp.combat(), 1, 1, 5,
    '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE=","zones":[],"tokens":[],"lights":[]}', 3),
  pg_temp.version(), 'a move in a combat that finds a door is made'
);
select is((select moved_feet from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'), 5, 'it spends the feet');
select is(pg_temp.secret_edges(), 'EQE=', 'and reveals the door');
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 5, 1, pg_temp.version(), 'AA==', '{}', '[]',
       pg_temp.combat(), 2, 1, 5, '{"edges":"EQE=","zones":[],"tokens":[]}', '{"edges":"EQE="}', 3) $$,
  '55000', 'the turn has moved', 'in a turn that is not the one now it is refused'
);

select * from finish();
rollback;
