begin;
select plan(26);

-- The route of a patrol is for the server and the game master alone, and the step it stands at is written
-- with the walk of a round.
alter table public.game_events disable trigger turn_open_on_action;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-0000000000f9', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-0000000000f9', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-0000000000f9', 'a0000000-0000-0000-0000-0000000000f9', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0b000000-0000-0000-0000-0000000000f9', 'a0000000-0000-0000-0000-0000000000f9', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.board_secrets (board_id, data) values
  ('0a000000-0000-0000-0000-0000000000f9', '{}'),
  ('0b000000-0000-0000-0000-0000000000f9', '{}');
update public.campaigns set active_board_id = '0a000000-0000-0000-0000-0000000000f9'
  where id = 'a0000000-0000-0000-0000-0000000000f9';
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden, ambient_script) values
  ('f9a00000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-0000000000f9', 'ambient', 5, 6, 1, true, false, 'guardia'),
  ('f9b00000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-0000000000f9', 'ambient', 9, 9, 1, true, false, 'guardia');

create function pg_temp.route_of() returns jsonb language sql as $$
  select route from public.token_walks where token_id = 'f9a00000-0000-0000-0000-000000000001'
$$;
create function pg_temp.set_route(p_route jsonb) returns void language sql as $$
  select public.board_set_route('0a000000-0000-0000-0000-0000000000f9', 'f9a00000-0000-0000-0000-000000000001', p_route)
$$;

select is(has_function_privilege('authenticated', 'public.board_set_route(uuid, uuid, jsonb)', 'execute'), false, 'a signed-in person cannot set a route');
select is(has_function_privilege('anon', 'public.board_set_route(uuid, uuid, jsonb)', 'execute'), false, 'nor can anyone who is not');
select is(has_function_privilege('service_role', 'public.board_set_route(uuid, uuid, jsonb)', 'execute'), true, 'the server can');

-- A route is given to a token that has no place yet, with the one it stands on.
select pg_temp.set_route('[{"x":5,"y":6},{"x":9,"y":6}]');
select is(pg_temp.route_of(), '[{"x":5,"y":6},{"x":9,"y":6}]'::jsonb, 'the route is kept');
select is(
  (select array[home_x, home_y, last_x, last_y, leg] from public.token_walks where token_id = 'f9a00000-0000-0000-0000-000000000001'),
  array[5, 6, 5, 6, 0],
  'a token with no place is given the one it stands on, and starts from its first point'
);

-- The step is written with the walk of a round.
select is((public.turn_state_lock('a0000000-0000-0000-0000-0000000000f9')).answered_seq, 0::bigint, 'the turn of the table starts unanswered');
select public.board_apply_walks(
  '0a000000-0000-0000-0000-0000000000f9', (select version from public.boards where id = '0a000000-0000-0000-0000-0000000000f9'),
  '[{"id":"f9a00000-0000-0000-0000-000000000001","x":8,"y":6}]',
  '[{"id":"f9a00000-0000-0000-0000-000000000001","home_x":5,"home_y":6,"last_x":8,"last_y":6,"leg":3}]',
  'AQ==', '{}'
);
select is(
  (select array[last_x, leg] from public.token_walks where token_id = 'f9a00000-0000-0000-0000-000000000001'),
  array[8, 3],
  'the walk of a round writes the step of the patrol'
);
select is(pg_temp.route_of(), '[{"x":5,"y":6},{"x":9,"y":6}]'::jsonb, 'and leaves the route as it was');
update public.turn_states set answered_seq = answered_seq + 1 where campaign_id = 'a0000000-0000-0000-0000-0000000000f9';
select public.board_apply_walks(
  '0a000000-0000-0000-0000-0000000000f9', (select version from public.boards where id = '0a000000-0000-0000-0000-0000000000f9'),
  '[]',
  '[{"id":"f9a00000-0000-0000-0000-000000000001","home_x":5,"home_y":6,"last_x":8,"last_y":6}]',
  'AQ==', '{}'
);
select is(
  (select leg from public.token_walks where token_id = 'f9a00000-0000-0000-0000-000000000001'), 0,
  'a place that carries no step leaves it at 0'
);

-- A new route starts again from its first point; null takes it away.
update public.token_walks set leg = 5 where token_id = 'f9a00000-0000-0000-0000-000000000001';
select pg_temp.set_route('[{"x":1,"y":1},{"x":2,"y":2},{"x":3,"y":3}]');
select is(
  (select array[leg, home_x, last_x] from public.token_walks where token_id = 'f9a00000-0000-0000-0000-000000000001'),
  array[0, 5, 8],
  'a new route goes back to the first step and keeps the place'
);
select pg_temp.set_route(null);
select is(pg_temp.route_of(), null, 'null takes the route away');
select is((select count(*)::int from public.token_walks where token_id = 'f9a00000-0000-0000-0000-000000000001'), 1, 'and keeps the place');
select lives_ok(
  $$ select public.board_set_route('0b000000-0000-0000-0000-0000000000f9', 'f9b00000-0000-0000-0000-000000000001', null) $$,
  'taking the route from a token that has none is not an error'
);
select is((select count(*)::int from public.token_walks where token_id = 'f9b00000-0000-0000-0000-000000000001'), 0, 'and gives it no place');

-- What a route may be.
select lives_ok(
  $$ select pg_temp.set_route((select jsonb_agg(jsonb_build_object('x', 59, 'y', 0)) from generate_series(1, 20))) $$,
  'twenty cells, at the edge of the map'
);
select throws_ok(
  $$ select pg_temp.set_route((select jsonb_agg(jsonb_build_object('x', 1, 'y', 1)) from generate_series(1, 21))) $$,
  '22023', null, 'twenty-one are too many'
);
select throws_ok($$ select pg_temp.set_route('[]') $$, '22023', null, 'none is not a route, null is');
select throws_ok($$ select pg_temp.set_route('{"x":1,"y":1}') $$, '22023', null, 'an object is not a list');
select throws_ok($$ select pg_temp.set_route('[{"x":60,"y":1}]') $$, '22023', null, 'a cell off the map is refused');
select throws_ok($$ select pg_temp.set_route('[{"x":-1,"y":1}]') $$, '22023', null, 'so is a negative one');
select throws_ok($$ select pg_temp.set_route('[{"x":"a","y":1}]') $$, '22023', null, 'a cell that is no number');
select throws_ok($$ select pg_temp.set_route('[[1,1]]') $$, '22023', null, 'a cell that is no object');
select throws_ok(
  $$ select public.board_set_route('0b000000-0000-0000-0000-0000000000f9', 'f9a00000-0000-0000-0000-000000000001', '[{"x":1,"y":1}]') $$,
  'P0002', 'no such token', 'a token of another board is not found'
);

-- The step may be the longest round of a route: there and back along twenty points.
select lives_ok($$ update public.token_walks set leg = 37 $$, 'the step 37 of a round of 38 is kept');
select throws_ok($$ update public.token_walks set leg = 38 $$, '23514', null, 'and 38 is not');

-- No role of the web reads the routes.
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok($$ select route from public.token_walks $$, '42501', null, 'a player cannot read a route');
reset role;

select * from finish();
rollback;
