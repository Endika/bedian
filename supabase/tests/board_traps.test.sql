begin;
select plan(53);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('7a000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Trampas', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('7a000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

create temp table made on commit drop as
select (public.board_create(
  '7a000000-0000-0000-0000-000000000001', 'Pasillo', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
     "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
     "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
    {"id":"22222222-2222-4222-8222-222222222222","side":"foe","owner_id":null,"character_id":null,"x":2,"y":4,"size":1,
     "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
     "hp_current":15,"hp_max":15}]',
  'AQ=='
)->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from made)
  where id = '7a000000-0000-0000-0000-000000000001';

create function pg_temp.version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;
create function pg_temp.state(p_zone text) returns public.board_secret_states language sql as $$
  select s from public.board_secret_states s where s.zone_id = p_zone and s.board_id = (select board from made)
$$;
create function pg_temp.lines() returns int language sql as $$
  select count(*)::int from public.game_events where campaign_id = '7a000000-0000-0000-0000-000000000001' and kind = 'narration'
$$;
create function pg_temp.trap(p_zone text, p_count int, p_rearms boolean, p_effect text, p_line text, p_text text default 'Aldara activa una trampa.')
returns jsonb language sql as $$
  select jsonb_build_object(
    'zone_id', p_zone, 'count', p_count, 'rearms', p_rearms, 'effect_key', p_effect, 'line_key', p_line,
    'events', jsonb_build_array(jsonb_build_object(
      'actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'kind', 'narration', 'visibility', 'all', 'body', jsonb_build_object('text', p_text))))
$$;
create function pg_temp.walk(p_x int, p_y int, p_steps text[] default '{}', p_trap jsonb default null)
returns int language sql as $$
  select public.board_move_noticing(
    (select board from made), '11111111-1111-4111-8111-111111111111', p_x, p_y, pg_temp.version(), 'AA==', '{}', '[]',
    null, null, null, null, null, null, null, p_steps, p_trap)
$$;

-- The shape: nobody of the web reads or writes the states, and they are not published.
select ok((select relrowsecurity from pg_class where oid = 'public.board_secret_states'::regclass), 'the states have row level security on');
select is((select count(*)::int from pg_policies where tablename = 'board_secret_states'), 0, 'and no policy');
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'board_secret_states' and grantee in ('anon', 'authenticated', 'public')),
  0, 'and no grant to anon, authenticated or public'
);
select is(
  (select count(*)::int from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'board_secret_states' and grantee in ('anon', 'authenticated', 'public')),
  0, 'nor to any column'
);
select is(
  (select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'board_secret_states'),
  0, 'they are not published to Realtime'
);
select col_is_pk('public', 'board_secret_states', array['board_id', 'zone_id'], 'a state is by board and zone');
select ok(
  not has_function_privilege('authenticated', 'public.board_trap_settle(uuid, text, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_secret_act(uuid, text, text, int, uuid[])', 'execute')
    and not has_function_privilege('anon', 'public.board_secret_act(uuid, text, text, int, uuid[])', 'execute')
    and has_function_privilege('service_role', 'public.board_secret_act(uuid, text, text, int, uuid[])', 'execute')
    and has_function_privilege('service_role', 'public.board_trap_settle(uuid, text, uuid)', 'execute'),
  'only the server settles a trap and acts on a zone'
);
select ok(
  not has_function_privilege('service_role', 'public.board_spring_trap(uuid, uuid, jsonb)', 'execute')
    and not has_function_privilege('service_role', 'public.board_keep_steps(uuid, uuid, text[])', 'execute'),
  'and springing a trap and keeping a step are not for any role, but for the moves that run them'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select * from public.board_secret_states $$, '42501', null, 'the game master cannot read the states from the browser');
select throws_ok($$ select public.board_secret_act((select board from made), 'z', 'rearm', 10, '{}') $$, '42501', null, 'nor act on a zone');
reset role;
set local role anon;
select throws_ok($$ select * from public.board_secret_states $$, '42501', null, 'anon cannot read them');
reset role;

-- A zone is armed until a row says it is not.
select is((select count(*)::int from public.board_secret_states where board_id = (select board from made)), 0, 'a trap that never went off has no row');

-- What a plain move does to the board, to compare with.
create temp table plain on commit drop as select pg_temp.version() as v;
select pg_temp.walk(1, 2);
update pg_temp.plain set v = pg_temp.version();
select pg_temp.walk(1, 1);
create temp table plain_step on commit drop as select pg_temp.version() - (select v from plain) as dv;

-- A walk into a trap writes the move, the state and the line, all together.
create temp table before_spring on commit drop as select pg_temp.version() as v, pg_temp.lines() as n;
select is(
  pg_temp.walk(2, 2, '{}', pg_temp.trap('losa', 1, false, '7a0e0000-0000-4000-8000-000000000001', '7a0f0000-0000-4000-8000-000000000001')),
  pg_temp.version(), 'a move that springs a trap answers the version of the board'
);
select is((select x || ',' || y from public.tokens where id = '11111111-1111-4111-8111-111111111111'), '2,2', 'and moves the token');
select is(
  ((pg_temp.state('losa')).armed, (pg_temp.state('losa')).times_sprung, (pg_temp.state('losa')).pending_key::text,
   (pg_temp.state('losa')).pending_token_id::text)::text,
  '(f,1,7a0e0000-0000-4000-8000-000000000001,11111111-1111-4111-8111-111111111111)',
  'the trap is not armed, has gone off once and waits for its effect on the token that walked'
);
select is(pg_temp.lines() - (select n from before_spring), 1, 'the record has the line');
select is(
  (select visibility || '/' || actor_kind || '/' || (body ->> 'text') || '/' || request_key::text from public.game_events
    where campaign_id = '7a000000-0000-0000-0000-000000000001' and kind = 'narration' order by seq desc limit 1),
  'all/person/Aldara activa una trampa./7a0f0000-0000-4000-8000-000000000001',
  'for everybody, signed by who was given, under its key'
);
select is(pg_temp.version() - (select v from before_spring), (select dv from plain_step), 'and the board moved as it does for any move');

-- The same trap does not go off twice.
create temp table before_again on commit drop as select pg_temp.version() as v, pg_temp.lines() as n;
select throws_ok(
  $$ select pg_temp.walk(3, 1, '{}', pg_temp.trap('losa', 2, false, '7a0e0000-0000-4000-8000-000000000002', '7a0f0000-0000-4000-8000-000000000002')) $$,
  '40001', 'the board has changed', 'a trap that is not armed does not go off'
);
select is((select x from public.tokens where id = '11111111-1111-4111-8111-111111111111'), 2, 'and leaves the move undone');
select is(pg_temp.lines(), (select n from before_again), 'and writes no line');
select throws_ok(
  $$ select pg_temp.walk(3, 1, '{}', pg_temp.trap('otra', 2, false, null, '7a0f0000-0000-4000-8000-000000000003')) $$,
  '40001', 'the board has changed', 'a count that is not the next one is refused too'
);
select is((select count(*)::int from public.board_secret_states where zone_id = 'otra'), 0, 'and leaves no state');

-- What is left to do is finished once, and only by its key.
select lives_ok($$ select public.board_trap_settle((select board from made), 'losa', '7a0e0000-0000-4000-8000-0000000000ff') $$, 'a key that is not the one waited on is let go');
select is((pg_temp.state('losa')).pending_key::text, '7a0e0000-0000-4000-8000-000000000001', 'the effect is still waiting');
select lives_ok($$ select public.board_trap_settle((select board from made), 'losa', '7a0e0000-0000-4000-8000-000000000001') $$, 'the key that is waited on settles it');
select is(((pg_temp.state('losa')).pending_key, (pg_temp.state('losa')).pending_token_id)::text, '(,)', 'leaves nothing to do');

-- The game master rearms and disarms without the table being told.
create temp table before_act on commit drop as select pg_temp.version() as v, pg_temp.lines() as n;
select public.board_secret_act((select board from made), 'losa', 'rearm', null, null);
select is((pg_temp.state('losa')).armed, true, 'a trap is rearmed');
select is(pg_temp.version() - (select v from before_act), 0, 'without the board moving');
select public.board_secret_act((select board from made), 'losa', 'disarm', null, null);
select is((pg_temp.state('losa')).armed, false, 'and disarmed');
select is((pg_temp.state('losa')).times_sprung, 1, 'the times it went off are kept');
select public.board_secret_act((select board from made), 'nueva', 'disarm', null, null);
select is((pg_temp.state('nueva')).armed, false, 'a trap that never went off may be disarmed as well');
select throws_ok($$ select public.board_secret_act((select board from made), 'losa', 'dance', null, null) $$, '22023', null, 'any other action is refused');
select throws_ok($$ select public.board_secret_act('99999999-9999-4999-8999-999999999999', 'losa', 'rearm', null, null) $$, 'P0002', 'no such board', 'and a board that is not there');

-- A trap that rearms is armed after it goes off, and one that is rearmed goes off again.
select public.board_secret_act((select board from made), 'losa', 'rearm', null, null);
select pg_temp.walk(3, 1, '{}', pg_temp.trap('losa', 2, true, null, '7a0f0000-0000-4000-8000-000000000004'));
select is(((pg_temp.state('losa')).armed, (pg_temp.state('losa')).times_sprung, (pg_temp.state('losa')).pending_key)::text, '(t,2,)', 'a trap that rearms is armed again, with no effect to wait for when it has none');
select pg_temp.walk(4, 1, '{}', pg_temp.trap('losa', 3, true, '7a0e0000-0000-4000-8000-000000000005', '7a0f0000-0000-4000-8000-000000000005'));
select throws_ok(
  $$ select pg_temp.walk(5, 1, '{}', pg_temp.trap('losa', 4, true, null, '7a0f0000-0000-4000-8000-000000000006')) $$,
  '40001', 'the board has changed', 'a trap whose effect is not finished does not go off again'
);

-- A line that is not a narration for everybody is refused, and the move with it.
select throws_ok(
  $$ select pg_temp.walk(5, 1, '{}', jsonb_set(pg_temp.trap('fosa', 1, false, null, '7a0f0000-0000-4000-8000-000000000007'),
       '{events,0,visibility}', '"gm"')) $$,
  '22023', null, 'the line of a trap is for everybody'
);
select throws_ok(
  $$ select pg_temp.walk(5, 1, '{}', pg_temp.trap('fosa', 1, false, null, '7a0f0000-0000-4000-8000-000000000007') || '{"extra":1}') $$,
  '22023', null, 'and a trap has the keys it has'
);
select is((select count(*)::int from public.board_secret_states where zone_id = 'fosa'), 0, 'neither leaves a state');

-- A step on a zone that warns has no score and no difficulty, and is kept once.
select pg_temp.walk(5, 1, '{aviso}');
select is(
  (select (m.score, m.dc, m.found, m.how)::text from public.board_secret_marks m where m.zone_id = 'aviso'),
  '(,,,step)', 'a step is a mark of how step without score, difficulty or find'
);
select pg_temp.walk(6, 1, '{aviso}');
select is((select count(*)::int from public.board_secret_marks where zone_id = 'aviso'), 1, 'and walking there again leaves the one');
select throws_ok(
  $$ insert into public.board_secret_marks (board_id, zone_id, token_id, score, dc, how)
     values ((select board from made), 'mal', '11111111-1111-4111-8111-111111111111', 5, 10, 'step') $$,
  '23514', null, 'a step with a score is not a step'
);
select throws_ok(
  $$ insert into public.board_secret_marks (board_id, zone_id, token_id, score, dc, how)
     values ((select board from made), 'mal', '11111111-1111-4111-8111-111111111111', null, null, 'passive') $$,
  '23514', null, 'and a mark that is not a step has a score'
);

-- The game master marks a trap as found: the table is told, by the tokens that are on the board.
create temp table before_found on commit drop as select pg_temp.version() as v;
select public.board_secret_act((select board from made), 'losa', 'found', 15,
  array['11111111-1111-4111-8111-111111111111', '99999999-9999-4999-8999-999999999999']::uuid[]);
select is(
  (select how || '/' || score || '/' || dc || '/' || found from public.board_secret_marks
    where zone_id = 'losa' and token_id = '11111111-1111-4111-8111-111111111111'),
  'gm/15/15/true', 'a trap marked as found is found, with the difficulty it asks'
);
select is((select count(*)::int from public.board_secret_marks where zone_id = 'losa'), 1, 'only for a token of the board');
select is(pg_temp.version() - (select v from before_found), 1, 'and the board moves');

-- The states go with their board.
delete from public.boards where id = (select board from made);
select is((select count(*)::int from public.board_secret_states where board_id = (select board from made)), 0, 'and a board takes all of them');

-- In a combat the move that provokes attacks carries the trap and the step too, all or nothing.
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('7a000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Pelea', 'srd-5.2', 'campaign', 'humano');
create temp table fight on commit drop as
select (public.board_create(
  '7a000000-0000-0000-0000-000000000002', 'Posada', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"55555555-5555-4555-8555-555555555555","side":"party","owner_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
     "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Dan",
     "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,"hp_current":10,"hp_max":10},
    {"id":"66666666-6666-4666-8666-666666666666","side":"foe","owner_id":null,"character_id":null,"x":2,"y":1,"size":1,
     "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
     "hp_current":15,"hp_max":15}]',
  'AQ=='
)->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from fight)
  where id = '7a000000-0000-0000-0000-000000000002';
select public.combat_begin(
  '7a000000-0000-0000-0000-000000000002', (select board from fight),
  '[{"token_id":"55555555-5555-4555-8555-555555555555","position":1,"initiative":15,"controller":"gm"},
    {"token_id":"66666666-6666-4666-8666-666666666666","position":2,"initiative":10,"controller":"gm"}]',
  jsonb_build_array(jsonb_build_object('actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    'kind', 'combat', 'visibility', 'all', 'body', jsonb_build_object(
      'combat_id', '7a0c0000-0000-4000-8000-0000000000f1', 'step', 'start', 'round', 1))),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
);
create function pg_temp.fight_move(p_key text, p_version int, p_steps text[], p_trap jsonb)
returns int language sql as $$
  select public.board_move_attacked(
    (select board from fight), '55555555-5555-4555-8555-555555555555', 1, 2, p_version, 'AA==', '{}',
    (select id from public.combats where campaign_id = '7a000000-0000-0000-0000-000000000002'), 1, 1, 5, p_key::uuid,
    '[{"id":"55555555-5555-4555-8555-555555555555","hp_current":6}]', '[]',
    '[{"token_id":"66666666-6666-4666-8666-666666666666","reaction_used":true}]',
    jsonb_build_array(jsonb_build_object('actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
      'kind', 'combat_effect', 'visibility', 'all', 'body', jsonb_build_object('what', 'damage', 'amount', 4,
        'who', jsonb_build_object('token_id', '55555555-5555-4555-8555-555555555555', 'name', 'Dan')))),
    false, '[]', null, null, null, p_steps, p_trap)
$$;
select throws_ok(
  $$ select pg_temp.fight_move('7a0b0000-0000-4000-8000-000000000001', (select version from public.boards where id = (select board from fight)),
       '{}', pg_temp.trap('losa', 2, false, null, '7a0f0000-0000-4000-8000-000000000011')) $$,
  '40001', 'the board has changed', 'a trap that cannot go off undoes the whole move and its attacks'
);
select is((select y from public.tokens where id = '55555555-5555-4555-8555-555555555555'), 1, 'the walker is where it was');
select is((select hp_current from public.tokens where id = '55555555-5555-4555-8555-555555555555'), 10, 'and was not hurt');
select is((select count(*)::int from public.game_events where campaign_id = '7a000000-0000-0000-0000-000000000002'), 1, 'and no line was written but that of the start');
select lives_ok(
  $$ select pg_temp.fight_move('7a0b0000-0000-4000-8000-000000000002', (select version from public.boards where id = (select board from fight)),
       '{aviso}', pg_temp.trap('losa', 1, false, '7a0e0000-0000-4000-8000-000000000012', '7a0f0000-0000-4000-8000-000000000012')) $$,
  'a trap that can goes off with the attacks'
);
select is(
  ((select armed from public.board_secret_states where board_id = (select board from fight) and zone_id = 'losa'),
   (select count(*)::int from public.board_secret_marks where board_id = (select board from fight) and how = 'step'),
   (select count(*)::int from public.game_events where campaign_id = '7a000000-0000-0000-0000-000000000002'
     and kind in ('narration', 'combat_effect')))::text,
  '(f,1,2)', 'the state, the step and the lines of the trap and of the attack are written together'
);

select * from finish();
rollback;
