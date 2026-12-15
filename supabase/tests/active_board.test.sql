begin;
select plan(41);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'player@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'other@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Table', 'srd-5.2', 'campaign'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Other table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- Two boards of the table (one lit, one in preparation) and one of the other table.
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0b000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.tokens (id, board_id, side, x, y, size) values
  ('f0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001', 'ambient', 1, 1, 1),
  ('f0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-000000000002', 'ambient', 1, 1, 1);
insert into public.fog (board_id, group_key, explored) values
  ('0a000000-0000-0000-0000-000000000001', 'party', 'AQ=='),
  ('0a000000-0000-0000-0000-000000000002', 'party', 'AQ==');

select col_is_null('public', 'campaigns', 'active_board_id', 'a campaign may have no active board');
select is(
  (select active_board_id from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  null,
  'a new campaign starts with none'
);

select lives_ok(
  $$ update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001'
      where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'the table owner can point it at a board of the campaign'
);
select throws_ok(
  $$ update public.campaigns set active_board_id = '0b000000-0000-0000-0000-000000000001'
      where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'a board of another campaign cannot be the active one'
);
select throws_ok(
  $$ update public.campaigns set active_board_id = '0a000000-0000-0000-0000-0000000000ff'
      where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23503', null, 'neither can a board that does not exist'
);

-- The function: who may call it and what it does.
select ok(
  not has_function_privilege('authenticated', 'public.board_activate(uuid)', 'execute')
    and not has_function_privilege('anon', 'public.board_activate(uuid)', 'execute'),
  'nobody signed in or anonymous activates a board'
);
select ok(
  has_function_privilege('service_role', 'public.board_activate(uuid)', 'execute'),
  'the service role can'
);
select ok(
  (select prosecdef and proconfig = array['search_path=""'] from pg_proc
    where oid = 'public.board_activate(uuid)'::regprocedure),
  'it runs as its owner with an empty search path'
);
select lives_ok(
  $$ select public.board_activate('0a000000-0000-0000-0000-000000000002') $$,
  'it switches the board'
);
select is(
  (select active_board_id from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  '0a000000-0000-0000-0000-000000000002'::uuid,
  'and the campaign now plays on it'
);
select is(
  (select active_board_id from public.campaigns where id = 'b0000000-0000-0000-0000-000000000001'),
  null,
  'without touching any other campaign'
);
select throws_ok(
  $$ select public.board_activate('0a000000-0000-0000-0000-0000000000ff') $$,
  'P0002', null, 'a board that is not there is refused'
);

-- Nobody writes the column through the REST API.
select ok(
  not has_column_privilege('authenticated', 'public.campaigns', 'active_board_id', 'update')
    and not has_column_privilege('authenticated', 'public.campaigns', 'active_board_id', 'insert')
    and not has_column_privilege('anon', 'public.campaigns', 'active_board_id', 'update'),
  'no role of the API holds a write privilege on the column'
);
select is(
  (select count(*)::int from pg_policies where tablename = 'boards'), 4,
  'the boards still have one read policy and three for the game master'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select throws_ok(
  $$ update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001'
      where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'the game master cannot write it by hand'
);
select throws_ok(
  $$ select public.board_activate('0a000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'nor call the function that does'
);
select is(
  (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 2,
  'the game master reads every board of the campaign, active or not'
);
select is(
  (select count(*)::int from public.tokens), 2, 'and their tokens'
);
select is(
  (select count(*)::int from public.fog), 2, 'and their fog'
);

select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select throws_ok(
  $$ update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001'
      where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'a player cannot write it either'
);
select is(
  (select array_agg(id order by id) from public.boards),
  array['0a000000-0000-0000-0000-000000000002'::uuid],
  'a player reads the active board and no other, not even the name of one in preparation'
);
select is(
  (select array_agg(id order by id) from public.tokens),
  array['f0000000-0000-0000-0000-000000000002'::uuid],
  'only the tokens of the active board'
);
select is(
  (select array_agg(board_id order by board_id) from public.fog),
  array['0a000000-0000-0000-0000-000000000002'::uuid],
  'only the fog of the active board'
);
select is(
  (select count(*)::int from public.boards where id = '0a000000-0000-0000-0000-000000000001'), 0,
  'asking for the board in preparation by its id finds nothing'
);
reset role;

-- A person who is no member sees no board of the table, active or not.
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is(
  (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0,
  'a stranger reads no board of the table'
);
reset role;

-- Without an active board a player reads none.
update public.campaigns set active_board_id = null where id = 'a0000000-0000-0000-0000-000000000001';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select is((select count(*)::int from public.boards), 0, 'with no active board a player reads no board');
select is((select count(*)::int from public.tokens), 0, 'and no token');
reset role;

-- Deleting the active board takes the column back to null and keeps the campaign.
select public.board_activate('0a000000-0000-0000-0000-000000000001');
delete from public.boards where id = '0a000000-0000-0000-0000-000000000001';
select is(
  (select active_board_id from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  null,
  'deleting the active board leaves the campaign with none'
);
select is(
  (select count(*)::int from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'), 1,
  'and the campaign is still there'
);

-- Deleting a campaign with an active board still works.
select public.board_activate('0a000000-0000-0000-0000-000000000002');
select lives_ok(
  $$ delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'a campaign with an active board can be deleted'
);
select is(
  (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0,
  'and its boards go with it'
);

-- Placing many tokens at once.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Third', 'srd-5.2', 'campaign');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0c000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
create temp table placed as
  select version as before_version, public.board_apply_place_many('0c000000-0000-0000-0000-000000000001', version,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"foe","x":1,"y":1,"size":1,"category":"medium","label":"A","speed_feet":30,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":2,"y":1,"size":1,"category":"medium","label":"B","speed_feet":30,"hidden":false},
      {"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":1,"size":1,"category":"medium","label":"C","speed_feet":30,"hidden":false}]',
    'AQ==', '{}') as answered
  from public.boards where id = '0c000000-0000-0000-0000-000000000001';
select is(
  (select answered - before_version from placed), 1,
  'three tokens move the version once, and the function answers the new one'
);
select is(
  (select version from public.boards where id = '0c000000-0000-0000-0000-000000000001'),
  (select answered from placed),
  'which is the one stored'
);
select is(
  (select count(*)::int from public.tokens where board_id = '0c000000-0000-0000-0000-000000000001'), 3,
  'and all three are there'
);
select throws_ok(
  format($$ select public.board_apply_place_many('0c000000-0000-0000-0000-000000000001', %s,
    '[{"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":4,"y":1,"size":1,"category":"medium","label":"D","speed_feet":30,"hidden":false},
      {"id":"55555555-5555-4555-8555-555555555555","side":"foe","x":70,"y":1,"size":1,"category":"medium","label":"E","speed_feet":30,"hidden":false}]',
    'AQ==', '{}') $$, (select version from public.boards where id = '0c000000-0000-0000-0000-000000000001')),
  '23514', null, 'a batch with a token off the map is refused'
);
select is(
  (select count(*)::int from public.tokens where board_id = '0c000000-0000-0000-0000-000000000001'), 3,
  'and not even its first token stays'
);

-- The first board a campaign gets is the one the group plays on; later ones are not.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('d0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Fourth', 'srd-5.2', 'campaign');
create temp table firsts as
  select (public.board_create('d0000000-0000-0000-0000-000000000001', 'Primero', 3,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null, '[]', 'AQ=='))->>'id' as id;
select is(
  (select active_board_id::text from public.campaigns where id = 'd0000000-0000-0000-0000-000000000001'),
  (select id from firsts),
  'the first board made for a campaign becomes its active board'
);
select public.board_create('d0000000-0000-0000-0000-000000000001', 'Segundo', 3,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null, '[]', 'AQ==');
select is(
  (select active_board_id::text from public.campaigns where id = 'd0000000-0000-0000-0000-000000000001'),
  (select id from firsts),
  'a second board does not take it'
);
delete from public.boards where id = (select id::uuid from firsts);
select is(
  (select active_board_id from public.campaigns where id = 'd0000000-0000-0000-0000-000000000001'),
  null,
  'deleting the active board leaves none, even with another board there'
);
select public.board_create('d0000000-0000-0000-0000-000000000001', 'Tercero', 3,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null, '[]', 'AQ==');
select is(
  (select b.name from public.campaigns c join public.boards b on b.id = c.active_board_id
    where c.id = 'd0000000-0000-0000-0000-000000000001'),
  'Tercero',
  'the next board made for a campaign with none takes it'
);
select is(
  (select count(*)::int from public.boards where campaign_id = 'd0000000-0000-0000-0000-000000000001'), 2,
  'and the other board is still there, not active'
);

select * from finish();
rollback;
