begin;
select plan(114);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bob''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- Board A1 (Alice's), B1 and B2 (Bob's, B2 without secrets) and B3 (for the version counts).
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0b000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0b000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0b000000-0000-0000-0000-000000000003', 'b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';
insert into public.board_secrets (board_id, data) values
  ('0a000000-0000-0000-0000-000000000001', '{"edges":"YA==","zones":[{"id":"trap"}],"tokens":[],"marker":"old"}'),
  ('0b000000-0000-0000-0000-000000000001', '{"edges":"YA==","zones":[],"tokens":[]}');

-- On A1: t1 party of Dan, t2 foe unseen, t3 foe seen, t4 foe seen but hidden, t5 ambient,
-- t6 neutral unseen, t7 neutral seen, t8 ambient hidden, t9 party hidden.
insert into public.tokens (id, board_id, side, owner_id, x, y, size, visible_to_party, hidden) values
  ('f0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001', 'party', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 1, 1, 1, false, false),
  ('f0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-000000000001', 'foe', null, 2, 1, 1, false, false),
  ('f0000000-0000-0000-0000-000000000003', '0a000000-0000-0000-0000-000000000001', 'foe', null, 3, 1, 1, true, false),
  ('f0000000-0000-0000-0000-000000000004', '0a000000-0000-0000-0000-000000000001', 'foe', null, 4, 1, 1, true, true),
  ('f0000000-0000-0000-0000-000000000005', '0a000000-0000-0000-0000-000000000001', 'ambient', null, 1, 2, 1, false, false),
  ('f0000000-0000-0000-0000-000000000006', '0a000000-0000-0000-0000-000000000001', 'neutral', null, 2, 2, 1, false, false),
  ('f0000000-0000-0000-0000-000000000007', '0a000000-0000-0000-0000-000000000001', 'neutral', null, 3, 2, 1, true, false),
  ('f0000000-0000-0000-0000-000000000008', '0a000000-0000-0000-0000-000000000001', 'ambient', null, 4, 2, 1, false, true),
  ('f0000000-0000-0000-0000-000000000009', '0a000000-0000-0000-0000-000000000001', 'party', null, 1, 3, 1, false, true);
insert into public.tokens (id, board_id, side, x, y, size) values
  ('f0000000-0000-0000-0000-0000000000b1', '0b000000-0000-0000-0000-000000000001', 'foe', 1, 1, 1);

create function public.tmp_affected(q text) returns int
language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end;
$$;
grant execute on function public.tmp_affected(text) to authenticated;

select has_index('public', 'boards', 'boards_campaign_source_map_idx', 'boards are indexed by campaign');
select has_index('public', 'tokens', 'tokens_board_id_idx', 'tokens are indexed by board');
select is((select count(*)::int from pg_policies where tablename = 'boards'), 4, 'boards have a read policy and three for the game master');
select is((select count(*)::int from pg_policies where tablename = 'tokens'), 1, 'tokens have a read policy and none to write: the board function writes them');
select is((select count(*)::int from pg_policies where tablename = 'board_secrets'), 1, 'board secrets have one policy, to read');
select is(
  (select array_agg(privilege_type::text order by privilege_type)
     from information_schema.role_table_grants
    where table_name = 'boards' and table_schema = 'public' and grantee = 'authenticated'),
  array['DELETE', 'SELECT'],
  'authenticated has table grants of select and delete on boards, and column grants for the rest'
);
select is(
  (select array_agg(distinct privilege_type::text)
     from information_schema.role_column_grants
    where table_name = 'tokens' and table_schema = 'public' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated only reads tokens, column by column'
);
select is(
  (select array_agg(privilege_type::text order by privilege_type)
     from information_schema.role_table_grants
    where table_name = 'board_secrets' and table_schema = 'public' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated only reads board secrets, and the policy keeps it to the game master'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_name in ('boards', 'tokens', 'board_secrets') and table_schema = 'public' and grantee in ('anon', 'public')),
  0,
  'anon and public have no grants'
);
select ok(
  not has_column_privilege('authenticated', 'public.boards', 'version', 'update'),
  'nobody sets the version by hand'
);
select ok(
  not has_column_privilege('authenticated', 'public.boards', 'campaign_id', 'update'),
  'a board does not change campaign'
);
select ok(
  not has_column_privilege('authenticated', 'public.tokens', 'board_id', 'update'),
  'a token does not change board'
);
select ok(
  not has_column_privilege('authenticated', 'public.tokens', 'x', 'update')
    and not has_column_privilege('authenticated', 'public.tokens', 'x', 'insert'),
  'nobody moves or places a token by hand'
);
select ok(
  not has_function_privilege('authenticated', 'public.board_apply_move(uuid, uuid, int, int, int, text, uuid[])', 'execute'),
  'authenticated cannot apply a move'
);
select ok(
  not has_function_privilege('anon', 'public.board_apply_door(uuid, int, int, jsonb, jsonb, text, uuid[])', 'execute'),
  'anon cannot apply a door'
);
select ok(
  has_function_privilege('service_role', 'public.board_apply_move(uuid, uuid, int, int, int, text, uuid[])', 'execute')
    and has_function_privilege('service_role', 'public.board_apply_door(uuid, int, int, jsonb, jsonb, text, uuid[])', 'execute'),
  'the service role can apply both'
);

-- The map shown to players holds no secret.
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"YA==","zones":[],"tokens":[]}', 1) $$,
  '23514', null, 'a secret door in the high nibble is refused'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"Bg==","zones":[],"tokens":[]}', 1) $$,
  '23514', null, 'a secret door in the low nibble is refused'
);
select lives_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"VQ==","zones":[],"tokens":[]}', 1) $$,
  'the highest value that is no secret (5, a locked door) is allowed'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[{"id":"z"}],"tokens":[]}', 1) $$,
  '23514', null, 'a snapshot with zones is refused'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[{"id":"t"}]}', 1) $$,
  '23514', null, 'a snapshot with tokens is refused'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"!!!","zones":[],"tokens":[]}', 1) $$,
  '23514', null, 'edges that are not base64 are refused'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"zones":[],"tokens":[]}', 1) $$,
  '23514', null, 'a snapshot without edges is refused'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '[]', 1) $$,
  '23514', null, 'a snapshot that is no object is refused'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001',
       jsonb_build_object('edges', 'EQ==', 'zones', '[]'::jsonb, 'tokens', '[]'::jsonb, 'pad', repeat('x', 65600)), 1) $$,
  '23514', null, 'a snapshot over 64 KB is refused'
);
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 0) $$,
  '23514', null, 'the schema version is at least 1'
);
select throws_ok(
  $$ update public.boards set version = 0 where id = '0b000000-0000-0000-0000-000000000003' $$,
  '23514', null, 'the version is at least 1'
);
select throws_ok(
  $$ insert into public.board_secrets (board_id, data) values ('0b000000-0000-0000-0000-000000000002', '[]') $$,
  '23514', null, 'the secrets are an object'
);
select throws_ok(
  $$ insert into public.board_secrets (board_id, data)
     values ('0b000000-0000-0000-0000-000000000002', jsonb_build_object('pad', repeat('x', 65600))) $$,
  '23514', null, 'the secrets are at most 64 KB'
);

-- Tokens keep to their size.
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0b000000-0000-0000-0000-000000000002', 'foe', 60, 0, 1) $$,
  '23514', null, 'a token is at most at column 59'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, -1, 1) $$,
  '23514', null, 'a token is not above the map'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 2) $$,
  '23514', null, 'a medium token covers one cell'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size, category) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 1, 'large') $$,
  '23514', null, 'a large token covers two cells'
);
select lives_ok(
  $$ insert into public.tokens (board_id, side, x, y, size, category) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 4, 'gargantuan') $$,
  'a gargantuan token covers four cells'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size, category) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 1, 'giant') $$,
  '23514', null, 'the category is one of the six'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size, label) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 1, repeat('x', 41)) $$,
  '23514', null, 'the label is at most 40 characters'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size, label) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 1, E'a\tb') $$,
  '23514', null, 'the label has no control characters'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size, speed_feet) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 1, 1001) $$,
  '23514', null, 'the speed is at most 1000 feet'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0b000000-0000-0000-0000-000000000002', 'enemy', 0, 0, 1) $$,
  '23514', null, 'the side is one of the four'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size, light) values ('0b000000-0000-0000-0000-000000000002', 'foe', 0, 0, 1, '[]') $$,
  '23514', null, 'a light is an object'
);

-- The version moves with every change of a board or its tokens (B3 starts at 1).
insert into public.tokens (id, board_id, side, x, y, size) values
  ('f0000000-0000-0000-0000-0000000000c1', '0b000000-0000-0000-0000-000000000003', 'foe', 1, 1, 1);
select is((select version from public.boards where id = '0b000000-0000-0000-0000-000000000003'), 2, 'inserting a token moves the version');
update public.tokens set x = 2 where id = 'f0000000-0000-0000-0000-0000000000c1';
select is((select version from public.boards where id = '0b000000-0000-0000-0000-000000000003'), 3, 'updating a token moves the version');
delete from public.tokens where id = 'f0000000-0000-0000-0000-0000000000c1';
select is((select version from public.boards where id = '0b000000-0000-0000-0000-000000000003'), 4, 'deleting a token moves the version');
update public.boards set background_asset_id = '9b2f1c52-3d4e-4f60-8a71-0c5d6e7f8091' where id = '0b000000-0000-0000-0000-000000000003';
select is((select version from public.boards where id = '0b000000-0000-0000-0000-000000000003'), 5, 'updating the board moves the version');

-- Alice is the game master of A.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is((select count(*)::int from public.boards), 1, 'the game master reads only the boards of their campaign');
select is((select count(*)::int from public.board_secrets), 1, 'and its secrets');
select is((select count(*)::int from public.tokens), 9, 'and every token, hidden or not');
select is(
  (select data ->> 'marker' from public.board_secrets where board_id = '0a000000-0000-0000-0000-000000000001'),
  'old',
  'the secrets are the real map'
);
select throws_ok(
  $$ insert into public.tokens (id, board_id, side, x, y, size)
     values ('f0000000-0000-0000-0000-00000000000a', '0a000000-0000-0000-0000-000000000001', 'foe', 5, 5, 1) $$,
  '42501', null, 'the game master cannot place a token by hand'
);
select throws_ok(
  $$ select public.tmp_affected($q$ update public.tokens set x = 6, hidden = true where id = 'f0000000-0000-0000-0000-000000000002' $q$) $$,
  '42501', null, 'nor move or hide one'
);
select throws_ok(
  $$ select public.tmp_affected($q$ delete from public.tokens where id = 'f0000000-0000-0000-0000-000000000002' $q$) $$,
  '42501', null, 'nor remove one'
);
select lives_ok(
  $$ insert into public.boards (id, campaign_id, map_snapshot, schema_version)
     values ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1) $$,
  'the game master adds a board'
);
select throws_ok(
  $$ insert into public.board_secrets (board_id, data) values ('0a000000-0000-0000-0000-000000000002', '{"edges":"EQ==","zones":[],"tokens":[]}') $$,
  '42501', null, 'but not its secrets: the board function writes them'
);
select throws_ok(
  $$ select public.tmp_affected($q$ update public.board_secrets set data = '{"edges":"YA==","zones":[],"tokens":[]}' where board_id = '0a000000-0000-0000-0000-000000000001' $q$) $$,
  '42501', null, 'nor rewrite them'
);
select lives_ok(
  $$ update public.boards set map_snapshot = '{"edges":"VQ==","zones":[],"tokens":[]}' where id = '0a000000-0000-0000-0000-000000000002' $$,
  'the game master updates a snapshot'
);
select throws_ok(
  $$ update public.boards set map_snapshot = '{"edges":"YA==","zones":[],"tokens":[]}' where id = '0a000000-0000-0000-0000-000000000002' $$,
  '23514', null, 'but not into one with a secret door'
);
select throws_ok(
  $$ update public.boards set version = 99 where id = '0a000000-0000-0000-0000-000000000002' $$,
  '42501', null, 'the game master cannot set the version'
);
select is((select count(*)::int from public.boards where campaign_id = 'b0000000-0000-0000-0000-000000000001'), 0, 'the game master of A reads no board of B');
select is((select count(*)::int from public.board_secrets where board_id = '0b000000-0000-0000-0000-000000000001'), 0, 'nor its secrets');
select is((select count(*)::int from public.tokens where board_id = '0b000000-0000-0000-0000-000000000001'), 0, 'nor its tokens');
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1) $$,
  '42501', null, 'the game master of A cannot add a board to B'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0b000000-0000-0000-0000-000000000001', 'foe', 5, 5, 1) $$,
  '42501', null, 'nor a token'
);
select throws_ok(
  $$ insert into public.board_secrets (board_id, data) values ('0b000000-0000-0000-0000-000000000002', '{}') $$,
  '42501', null, 'nor secrets'
);
select throws_ok($$ select public.tmp_affected($q$ update public.tokens set x = 9 where id = 'f0000000-0000-0000-0000-0000000000b1' $q$) $$, '42501', null, 'nor move a token of B');
select throws_ok($$ select public.tmp_affected($q$ delete from public.tokens where id = 'f0000000-0000-0000-0000-0000000000b1' $q$) $$, '42501', null, 'nor delete it');
select throws_ok($$ select public.tmp_affected($q$ update public.board_secrets set data = '{}' where board_id = '0b000000-0000-0000-0000-000000000001' $q$) $$, '42501', null, 'nor rewrite the secrets of B');
select is(public.tmp_affected($$ update public.boards set background_asset_id = null where id = '0b000000-0000-0000-0000-000000000001' $$), 0, 'nor update its board');
select is(public.tmp_affected($$ delete from public.boards where id = '0b000000-0000-0000-0000-000000000001' $$), 0, 'nor delete it');

-- Dan is a player of A.
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';

select is((select count(*)::int from public.boards), 1, 'a player reads the active board of the campaign and not the others');
select is((select count(*)::int from public.board_secrets), 0, 'a player reads no secrets');
select is(
  (select array_agg(id::text order by id) from public.tokens),
  array[
    'f0000000-0000-0000-0000-000000000001',
    'f0000000-0000-0000-0000-000000000003',
    'f0000000-0000-0000-0000-000000000005',
    'f0000000-0000-0000-0000-000000000007',
    'f0000000-0000-0000-0000-000000000009'
  ],
  'a player reads the party, the scenery and what the party sees'
);
select is(
  (select count(*)::int from public.tokens
    where id in ('f0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000004',
                 'f0000000-0000-0000-0000-000000000006', 'f0000000-0000-0000-0000-000000000008')),
  0,
  'and not the foe nobody sees, the hidden foe, the unseen neutral or the hidden scenery'
);
select throws_ok(
  $$ insert into public.tokens (board_id, side, owner_id, x, y, size)
     values ('0a000000-0000-0000-0000-000000000001', 'party', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 5, 5, 1) $$,
  '42501', null, 'a player cannot place a token'
);
select throws_ok($$ select public.tmp_affected($q$ update public.tokens set x = 9 where id = 'f0000000-0000-0000-0000-000000000001' $q$) $$, '42501', null, 'a player cannot move even their own token');
select throws_ok($$ select public.tmp_affected($q$ update public.tokens set hidden = false, visible_to_party = true where id = 'f0000000-0000-0000-0000-000000000002' $q$) $$, '42501', null, 'nor reveal a foe');
select throws_ok($$ select public.tmp_affected($q$ delete from public.tokens where id = 'f0000000-0000-0000-0000-000000000001' $q$) $$, '42501', null, 'nor delete a token');
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1) $$,
  '42501', null, 'a player cannot add a board'
);
select is(public.tmp_affected($$ update public.boards set background_asset_id = null where id = '0a000000-0000-0000-0000-000000000001' $$), 0, 'nor update one');
select is(public.tmp_affected($$ delete from public.boards where id = '0a000000-0000-0000-0000-000000000001' $$), 0, 'nor delete one');
select throws_ok(
  $$ insert into public.board_secrets (board_id, data) values ('0a000000-0000-0000-0000-000000000001', '{}') $$,
  '42501', null, 'a player cannot write secrets'
);
select throws_ok($$ select public.tmp_affected($q$ update public.board_secrets set data = '{}' where board_id = '0a000000-0000-0000-0000-000000000001' $q$) $$, '42501', null, 'nor update them');
select throws_ok($$ select public.tmp_affected($q$ delete from public.board_secrets where board_id = '0a000000-0000-0000-0000-000000000001' $q$) $$, '42501', null, 'nor delete them');
select throws_ok(
  $$ select public.board_apply_move('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 9, 9, 1, 'AA==', '{}') $$,
  '42501', null, 'a player cannot call the move function directly'
);

-- Carol is in no campaign.
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.boards), 0, 'someone outside every campaign reads no board');
select is((select count(*)::int from public.tokens), 0, 'no token');
select is((select count(*)::int from public.board_secrets), 0, 'and no secret');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select count(*) from public.boards $$, '42501', null, 'anonymous cannot read boards');
select throws_ok($$ select count(*) from public.tokens $$, '42501', null, 'nor tokens');
select throws_ok($$ select count(*) from public.board_secrets $$, '42501', null, 'nor secrets');

reset role;

select is(
  (select x from public.tokens where id = 'f0000000-0000-0000-0000-000000000001'),
  1,
  'the token of the player did not move'
);
select is((select version from public.boards where id = '0a000000-0000-0000-0000-000000000002'), 2, 'the update of a snapshot by the game master moves the version');

-- The function writes as service_role.
set local role service_role;

select is(
  (select public.board_apply_move('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 2, 2, s.v, 'AA==',
       array['f0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000007']::uuid[]) - s.v
     from (select version as v from public.boards where id = '0a000000-0000-0000-0000-000000000001') s),
  1,
  'a move answers the next version'
);
select is(
  (select format('%s,%s', x, y) from public.tokens where id = 'f0000000-0000-0000-0000-000000000001'),
  '2,2',
  'and the token is there'
);
select throws_ok(
  $$ select public.board_apply_move('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 3, 3, 1, 'AA==', '{}') $$,
  '40001', null, 'an old version is refused'
);
select throws_ok(
  $$ select public.board_apply_move('0a000000-0000-0000-0000-000000000001', gen_random_uuid(), 3, 3,
       (select version from public.boards where id = '0a000000-0000-0000-0000-000000000001'), 'AA==', '{}') $$,
  'P0002', null, 'a token that does not exist is refused'
);
select throws_ok(
  $$ select public.board_apply_move('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-0000000000b1', 3, 3,
       (select version from public.boards where id = '0a000000-0000-0000-0000-000000000001'), 'AA==', '{}') $$,
  'P0002', null, 'a token of another board is refused'
);
select throws_ok(
  $$ select public.board_apply_move(gen_random_uuid(), 'f0000000-0000-0000-0000-000000000001', 3, 3, 1, 'AA==', '{}') $$,
  'P0002', null, 'a board that does not exist is refused'
);
select is(
  (select public.board_apply_door('0a000000-0000-0000-0000-000000000001', s.v, 1,
       '{"edges":"VQ==","zones":[],"tokens":[]}', '{"edges":"YA==","zones":[],"tokens":[],"marker":"new"}', 'AA==',
       array['f0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000004', 'f0000000-0000-0000-0000-000000000007']::uuid[]) - s.v
     from (select version as v from public.boards where id = '0a000000-0000-0000-0000-000000000001') s),
  1,
  'a door answers the next version'
);
select is(
  (select data ->> 'marker' from public.board_secrets where board_id = '0a000000-0000-0000-0000-000000000001'),
  'new',
  'and the secrets are the ones it wrote'
);
select is(
  (select map_snapshot ->> 'edges' from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  'VQ==',
  'and so is the snapshot'
);
select throws_ok(
  $$ select public.board_apply_door('0a000000-0000-0000-0000-000000000001', 1, 1, '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', 'AA==', '{}') $$,
  '40001', null, 'a door with an old version is refused'
);
select throws_ok(
  $$ select public.board_apply_door('0a000000-0000-0000-0000-000000000001',
       (select version from public.boards where id = '0a000000-0000-0000-0000-000000000001'), 1,
       '{"edges":"YA==","zones":[],"tokens":[]}', '{}', 'AA==', '{}') $$,
  '23514', null, 'a snapshot with a secret door is refused even from the function'
);
select throws_ok(
  $$ select public.board_apply_door(gen_random_uuid(), 1, 1, '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', 'AA==', '{}') $$,
  'P0002', null, 'a door of a board that does not exist is refused'
);
select throws_ok(
  $$ select public.board_apply_door('0b000000-0000-0000-0000-000000000002',
       (select version from public.boards where id = '0b000000-0000-0000-0000-000000000002'), 1,
       '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', 'AA==', '{}') $$,
  'P0002', null, 'a board without secrets is refused'
);
select is(
  (select version from public.boards where id = '0b000000-0000-0000-0000-000000000002'),
  2,
  'and nothing of that attempt stays'
);

reset role;

-- Limits.
insert into public.boards (campaign_id, map_snapshot, schema_version)
select 'b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1
  from generate_series(1, 20 - (select count(*)::int from public.boards where campaign_id = 'b0000000-0000-0000-0000-000000000001'));
select throws_ok(
  $$ insert into public.boards (campaign_id, map_snapshot, schema_version)
     values ('b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1) $$,
  '54000', null, 'a campaign has at most 20 boards'
);
insert into public.tokens (board_id, side, x, y, size)
select '0b000000-0000-0000-0000-000000000001', 'foe', 1, 1, 1
  from generate_series(1, 300 - (select count(*)::int from public.tokens where board_id = '0b000000-0000-0000-0000-000000000001'));
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0b000000-0000-0000-0000-000000000001', 'foe', 1, 1, 1) $$,
  '54000', null, 'a board has at most 300 tokens'
);
select lives_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0b000000-0000-0000-0000-000000000002', 'foe', 1, 1, 1) $$,
  'another board is not affected'
);

-- Cascades.
delete from auth.users where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';
select is(
  (select owner_id::text from public.tokens where id = 'f0000000-0000-0000-0000-000000000001'),
  null,
  'deleting an account leaves its token without an owner'
);
select is(
  (select count(*)::int from public.tokens where id = 'f0000000-0000-0000-0000-000000000001'),
  1,
  'and the token stays on the board'
);
delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  0,
  'deleting a campaign deletes its boards'
);
select is(
  (select count(*)::int from public.board_secrets where board_id in ('0a000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000002')),
  0,
  'and their secrets'
);
select is(
  (select count(*)::int from public.tokens where board_id in ('0a000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000002')),
  0,
  'and their tokens'
);
select ok(
  (select count(*) from public.tokens where board_id = '0b000000-0000-0000-0000-000000000001') > 0,
  'the tokens of another campaign stay'
);

select * from finish();
rollback;
