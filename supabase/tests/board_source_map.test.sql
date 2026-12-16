begin;
select plan(11);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'player@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- A board from before the column: made with a plain insert, as the old ones were.
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);

select has_column('public', 'boards', 'source_map_id', 'a board remembers the map it came from');
select col_is_null('public', 'boards', 'source_map_id', 'and may not have one');
select is(
  (select source_map_id from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  null,
  'a board made before the column has none'
);
select has_index('public', 'boards', 'boards_campaign_source_map_idx', array['campaign_id', 'source_map_id'],
  'boards are looked up by campaign and source map');

select public.board_create('a0000000-0000-0000-0000-000000000001', 'Cripta', 3,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null, '[]', 'AQ==',
  'c0000000-0000-0000-0000-0000000000a1');
select is(
  (select source_map_id::text from public.boards where name = 'Cripta'),
  'c0000000-0000-0000-0000-0000000000a1',
  'a board made from a map stores it, though no such map exists: it is a plain reference'
);
select public.board_create('a0000000-0000-0000-0000-000000000001', 'Sin mapa', 3,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null, '[]', 'AQ==');
select is(
  (select source_map_id from public.boards where name = 'Sin mapa'),
  null,
  'a board made without saying so keeps none (the call of before the column still works)'
);

select ok(
  not has_function_privilege('authenticated', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and has_function_privilege('service_role', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute'),
  'only the service role calls the new signature'
);
select hasnt_function('public', 'board_create', array['uuid', 'text', 'integer', 'jsonb', 'jsonb', 'uuid', 'jsonb', 'text'],
  'the signature of before is gone, so no call can skip the new one');

-- The game master cannot write it from the browser: it is not in the grants of the table.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok(
  $$ update public.boards set source_map_id = 'c0000000-0000-0000-0000-0000000000a2' where name = 'Cripta' $$,
  '42501', null, 'the game master cannot rewrite it'
);
select is(
  (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 3,
  'the game master still reads the boards of the table'
);
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 1,
  'a player still reads only the active board (the first one made)'
);

select * from finish();
rollback;
