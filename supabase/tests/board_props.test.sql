begin;
select plan(8);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- A map with props is a map like any other: the props are one more key of the data, with no column of their own.
create temp table made on commit drop as
select public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Cripta', 4,
  '{"edges":"EQ==","zones":[],"tokens":[],"props":[{"id":"p1","propId":"sarcophagus","x":3,"y":2,"rotation":90}]}',
  '{"edges":"EQ==","zones":[],"tokens":[],"props":[{"id":"p1","propId":"sarcophagus","x":3,"y":2,"rotation":90}]}',
  null, '[]', ''
) as result;

select is(
  (select map_snapshot -> 'props' from public.boards where id = (select (result->>'id')::uuid from made)),
  '[{"id":"p1","propId":"sarcophagus","x":3,"y":2,"rotation":90}]'::jsonb,
  'a new board keeps the props of its map as they came'
);
select is(
  (select data -> 'props' from public.board_secrets where board_id = (select (result->>'id')::uuid from made)),
  '[{"id":"p1","propId":"sarcophagus","x":3,"y":2,"rotation":90}]'::jsonb,
  'and so do its secrets, where the game master reads the whole map'
);
select is(
  (select schema_version from public.boards where id = (select (result->>'id')::uuid from made)),
  4,
  'in the version of the map it was given'
);

-- A player reads the board and its props, and cannot read its secrets.
grant select on made to authenticated;
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select map_snapshot #>> '{props,0,propId}' from public.boards where id = (select (result->>'id')::uuid from made)),
  'sarcophagus',
  'a player of the campaign reads the props of the board'
);
select is(
  (select count(*)::int from public.board_secrets where board_id = (select (result->>'id')::uuid from made)),
  0,
  'and none of its secrets'
);
reset role;

-- The map that a token removal writes back brings its props along.
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden) values
  ('f0000000-0000-0000-0000-000000000001', (select (result->>'id')::uuid from made), 'foe', 1, 1, 1, false, false);
select lives_ok(
  $$ select public.board_apply_remove((select (result->>'id')::uuid from made), 'f0000000-0000-0000-0000-000000000001',
       (select version from public.boards where id = (select (result->>'id')::uuid from made)),
       '{"edges":"EQ==","zones":[],"tokens":[],"props":[{"id":"p1","propId":"sarcophagus","x":3,"y":2,"rotation":0},{"id":"p2","propId":"table","x":6,"y":1,"rotation":0}]}',
       4, 'AQ==', '{}') $$,
  'a map with props is written back by a removal'
);
select is(
  (select jsonb_array_length(data -> 'props') from public.board_secrets where board_id = (select (result->>'id')::uuid from made)),
  2,
  'with every prop it had'
);
select is(
  (select data #>> '{props,1,propId}' from public.board_secrets where board_id = (select (result->>'id')::uuid from made)),
  'table',
  'in the order it had them'
);

select * from finish();
rollback;
