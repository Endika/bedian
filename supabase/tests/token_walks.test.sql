begin;
select plan(40);

-- Where a townsperson wanders and how a patrol goes are for the server alone, and the walk of a round is
-- written in one transaction that moves the board exactly one version.
alter table public.game_events disable trigger turn_open_on_action;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-0000000000f7', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-0000000000f7', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- Two boards that start alike: on the first somebody the party does not see walks, on the second nobody does.
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-0000000000f7', 'a0000000-0000-0000-0000-0000000000f7', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0b000000-0000-0000-0000-0000000000f7', 'a0000000-0000-0000-0000-0000000000f7', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.board_secrets (board_id, data) values
  ('0a000000-0000-0000-0000-0000000000f7', '{}'),
  ('0b000000-0000-0000-0000-0000000000f7', '{}');
update public.campaigns set active_board_id = '0a000000-0000-0000-0000-0000000000f7'
  where id = 'a0000000-0000-0000-0000-0000000000f7';

insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden, ambient_script) values
  ('f7a00000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-0000000000f7', 'party', 1, 1, 1, false, false, null),
  ('f7a00000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-0000000000f7', 'ambient', 5, 5, 1, true, false, 'guardia'),
  ('f7a00000-0000-0000-0000-000000000003', '0a000000-0000-0000-0000-0000000000f7', 'ambient', 9, 9, 1, false, false, 'guardia'),
  ('f7b00000-0000-0000-0000-000000000001', '0b000000-0000-0000-0000-0000000000f7', 'party', 1, 1, 1, false, false, null),
  ('f7b00000-0000-0000-0000-000000000002', '0b000000-0000-0000-0000-0000000000f7', 'ambient', 5, 5, 1, true, false, 'guardia'),
  ('f7b00000-0000-0000-0000-000000000003', '0b000000-0000-0000-0000-0000000000f7', 'ambient', 9, 9, 1, false, false, 'guardia');

create function pg_temp.version_of(p_board uuid) returns int language sql as $$
  select version from public.boards where id = p_board
$$;
create function pg_temp.notice_of(p_board uuid) returns bigint language sql as $$
  select version from public.table_notices
   where campaign_id = 'a0000000-0000-0000-0000-0000000000f7' and kind = 'board' and subject = p_board
$$;
create function pg_temp.seen_by_player(p_board uuid) returns text[] language plpgsql as $$
declare
  seen text[];
begin
  update public.campaigns set active_board_id = p_board where id = 'a0000000-0000-0000-0000-0000000000f7';
  set local role authenticated;
  set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
  select coalesce(array_agg(t.x || ',' || t.y order by t.x, t.y), '{}') into seen
    from public.tokens t where t.board_id = p_board;
  reset role;
  return seen;
end;
$$;
create function pg_temp.forget_notices() returns void language sql as $$
  select set_config('bedian.noticed.board_' || key, '', true) from (values
    ('0a0000000000000000000000000000f7'), ('0b0000000000000000000000000000f7')
  ) as keys (key)
$$;

-- No role of the web reaches the walks.
select is(
  (select relrowsecurity from pg_class where oid = 'public.token_walks'::regclass), true,
  'the walks have row level security on'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'token_walks' and grantee in ('anon', 'authenticated', 'public')),
  0,
  'and no web role holds any right on them'
);
select is(
  (select count(*)::int from pg_policies where schemaname = 'public' and tablename = 'token_walks'),
  0,
  'nor is there a policy that lets one in'
);
select is(
  (select array_agg(tablename::text order by tablename) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'),
  array['table_notices'],
  'they are not published to Realtime: only the notices are'
);
select is(has_function_privilege('authenticated', 'public.board_apply_walks(uuid, int, jsonb, jsonb, text, uuid[])', 'execute'), false, 'a signed-in person cannot run the walk');
select is(has_function_privilege('anon', 'public.board_apply_walks(uuid, int, jsonb, jsonb, text, uuid[])', 'execute'), false, 'nor can anyone who is not');
select is(has_function_privilege('service_role', 'public.board_apply_walks(uuid, int, jsonb, jsonb, text, uuid[])', 'execute'), true, 'the server can');

-- A route is one to twenty cells, or none.
insert into public.token_walks (token_id, board_id, home_x, home_y, last_x, last_y, route) values
  ('f7a00000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-0000000000f7', 1, 1, 1, 1, '[{"x":1,"y":1}]');
select is((select count(*)::int from public.token_walks), 1, 'a route of one cell is kept');
select throws_ok(
  $$ update public.token_walks set route = '[]' $$, '23514', null, 'an empty route is refused'
);
select throws_ok(
  $$ update public.token_walks set route = (select jsonb_agg(jsonb_build_object('x', 1, 'y', 1)) from generate_series(1, 21)) $$,
  '23514', null, 'a route of twenty-one cells is refused'
);
select lives_ok(
  $$ update public.token_walks set route = (select jsonb_agg(jsonb_build_object('x', 1, 'y', 1)) from generate_series(1, 20)) $$,
  'one of twenty is not'
);
delete from public.token_walks;

-- The walk: on one board the townsperson out of sight moves and remembers its place, on the other nobody does.
select set_config('bedian.start_a', pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7')::text, true);
select set_config('bedian.start_b', pg_temp.version_of('0b000000-0000-0000-0000-0000000000f7')::text, true);
select is(pg_temp.seen_by_player('0a000000-0000-0000-0000-0000000000f7'), array['1,1', '5,5'], 'a player is shown the party and the townsperson in sight, and not the one out of it');
select is(pg_temp.seen_by_player('0b000000-0000-0000-0000-0000000000f7'), array['1,1', '5,5'], 'on the twin board too');

set constraints all immediate;
select pg_temp.forget_notices();
set constraints all deferred;

select is(
  public.board_apply_walks(
    '0a000000-0000-0000-0000-0000000000f7', current_setting('bedian.start_a')::int,
    '[{"id":"f7a00000-0000-0000-0000-000000000003","x":10,"y":9}]',
    '[{"id":"f7a00000-0000-0000-0000-000000000003","home_x":9,"home_y":9,"last_x":10,"last_y":9}]',
    'AQ==', array['f7a00000-0000-0000-0000-000000000002']::uuid[]
  ),
  current_setting('bedian.start_a')::int + 1,
  'the walk answers the version one higher'
);
select is(
  public.board_apply_walks(
    '0b000000-0000-0000-0000-0000000000f7', current_setting('bedian.start_b')::int,
    '[]', '[]', 'AQ==', array['f7b00000-0000-0000-0000-000000000002']::uuid[]
  ),
  current_setting('bedian.start_b')::int + 1,
  'and so does the one where nobody walks'
);
set constraints all immediate;
select is(
  pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7') - current_setting('bedian.start_a')::int,
  pg_temp.version_of('0b000000-0000-0000-0000-0000000000f7') - current_setting('bedian.start_b')::int,
  'the boards moved the same'
);
select is(
  pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7') - current_setting('bedian.start_a')::int, 1,
  'one version, however many tokens moved'
);
select is(
  pg_temp.notice_of('0a000000-0000-0000-0000-0000000000f7'),
  pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7')::bigint,
  'the notice carries the version the board ended at'
);
select is(
  pg_temp.notice_of('0b000000-0000-0000-0000-0000000000f7'),
  pg_temp.version_of('0b000000-0000-0000-0000-0000000000f7')::bigint,
  'on the twin board too, though nobody moved'
);
select is(
  pg_temp.notice_of('0a000000-0000-0000-0000-0000000000f7') - current_setting('bedian.start_a')::bigint,
  pg_temp.notice_of('0b000000-0000-0000-0000-0000000000f7') - current_setting('bedian.start_b')::bigint,
  'the two notices moved alike'
);
set constraints all deferred;
select is(pg_temp.seen_by_player('0a000000-0000-0000-0000-0000000000f7'), pg_temp.seen_by_player('0b000000-0000-0000-0000-0000000000f7'), 'what a player is shown is the same on both');
select is(
  (select array_agg(x || ',' || y order by id) from public.tokens where board_id = '0a000000-0000-0000-0000-0000000000f7'),
  array['1,1', '5,5', '10,9'],
  'the townsperson out of sight is where the walk put it'
);
select is(
  (select home_x || ',' || home_y || ',' || last_x || ',' || last_y from public.token_walks
    where token_id = 'f7a00000-0000-0000-0000-000000000003'),
  '9,9,10,9',
  'and the walk remembers its place and where it left it'
);
select is((select count(*)::int from public.token_walks where board_id = '0b000000-0000-0000-0000-0000000000f7'), 0, 'nothing is kept where nobody walked');
select is(
  (select array_agg(id::text order by id) from public.tokens where visible_to_party and side = 'ambient' and board_id = '0a000000-0000-0000-0000-0000000000f7'),
  array['f7a00000-0000-0000-0000-000000000002'],
  'the sight of the party is written with the walk'
);
select is(
  (select ambient_seq from public.board_secrets where board_id = '0a000000-0000-0000-0000-0000000000f7'),
  0::bigint,
  'and the answer it was done for'
);

-- The same answer again, for a step that is tried again or asked again: nothing moves.
select is(
  public.board_apply_walks(
    '0a000000-0000-0000-0000-0000000000f7', current_setting('bedian.start_a')::int + 1,
    '[{"id":"f7a00000-0000-0000-0000-000000000003","x":11,"y":9}]', '[]', 'AQ==', '{}'
  ),
  pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7'),
  'a walk for an answer already walked for answers the version as it is'
);
select is(
  (select x from public.tokens where id = 'f7a00000-0000-0000-0000-000000000003'), 10,
  'and moves nobody'
);
select is(
  public.board_apply_walks(
    '0a000000-0000-0000-0000-0000000000f7', 1, '[]', '[]', 'AQ==', '{}'
  ),
  pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7'),
  'not even to say that the version is stale'
);

-- The next answer walks again.
update public.turn_states set answered_seq = 7 where campaign_id = 'a0000000-0000-0000-0000-0000000000f7';
select throws_ok(
  format($$ select public.board_apply_walks('0a000000-0000-0000-0000-0000000000f7', %s, '[]', '[]', 'AQ==', '{}') $$,
    pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7') - 1),
  '40001', 'the board has changed', 'a version the board has left is refused'
);
select is(
  public.board_apply_walks(
    '0a000000-0000-0000-0000-0000000000f7', pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7'),
    '[{"id":"f7a00000-0000-0000-0000-000000000003","x":11,"y":9}]',
    '[{"id":"f7a00000-0000-0000-0000-000000000003","home_x":9,"home_y":9,"last_x":11,"last_y":9}]',
    'AQ==', '{}'
  ),
  pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7'),
  'the next answer walks, and the version is one higher'
);
select is(
  (select ambient_seq from public.board_secrets where board_id = '0a000000-0000-0000-0000-0000000000f7'), 7::bigint,
  'the board remembers the new answer'
);
select is(
  (select last_x from public.token_walks where token_id = 'f7a00000-0000-0000-0000-000000000003'), 11,
  'and the place is written over'
);

-- Only the tokens of the board are touched.
update public.turn_states set answered_seq = 8 where campaign_id = 'a0000000-0000-0000-0000-0000000000f7';
select public.board_apply_walks(
  '0a000000-0000-0000-0000-0000000000f7', pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7'),
  '[{"id":"f7b00000-0000-0000-0000-000000000003","x":20,"y":20}]',
  '[{"id":"f7b00000-0000-0000-0000-000000000003","home_x":20,"home_y":20,"last_x":20,"last_y":20}]',
  'AQ==', '{}'
);
select is(
  (select x from public.tokens where id = 'f7b00000-0000-0000-0000-000000000003'), 9,
  'a token of another board stays where it is'
);
select is((select count(*)::int from public.token_walks where token_id = 'f7b00000-0000-0000-0000-000000000003'), 0, 'and is not given a place');

-- A walk is a list of at most forty moves and forty places, on a board that is there.
update public.turn_states set answered_seq = 9 where campaign_id = 'a0000000-0000-0000-0000-0000000000f7';
select throws_ok(
  format($$ select public.board_apply_walks('0a000000-0000-0000-0000-0000000000f7', %s, %L, '[]', 'AQ==', '{}') $$,
    pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7'),
    (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'x', 1, 'y', 1)) from generate_series(1, 41))),
  '22023', null, 'forty-one moves are too many'
);
select throws_ok(
  format($$ select public.board_apply_walks('0a000000-0000-0000-0000-0000000000f7', %s, '[]', %L, 'AQ==', '{}') $$,
    pg_temp.version_of('0a000000-0000-0000-0000-0000000000f7'),
    (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'home_x', 1, 'home_y', 1, 'last_x', 1, 'last_y', 1)) from generate_series(1, 41))),
  '22023', null, 'and so are forty-one places'
);
select throws_ok(
  $$ select public.board_apply_walks('0a000000-0000-0000-0000-0000000000f7', 1, '{}', '[]', 'AQ==', '{}') $$,
  '22023', null, 'a list that is not a list is refused'
);
select throws_ok(
  $$ select public.board_apply_walks('00000000-0000-0000-0000-0000000000f7', 1, '[]', '[]', 'AQ==', '{}') $$,
  'P0002', 'no such board', 'a board that is not there is not found'
);

-- What a token owns goes with it.
delete from public.tokens where id = 'f7a00000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.token_walks where board_id = '0a000000-0000-0000-0000-0000000000f7'), 0, 'the place of a token that is removed is removed with it');

select * from finish();
rollback;
