begin;
select plan(11);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

-- a board of version 2 with a light that a token carries, one of version 1, and one of version 3
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[],"ambience":[]}', 2),
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0a000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[],"ambience":[],"ambientLight":"bright"}', 3);
insert into public.board_secrets (board_id, data) values
  ('0a000000-0000-0000-0000-000000000002', '{"edges":"EQ==","zones":[],"tokens":[],"ambience":[],"lights":[{"id":"l1","tokenId":"f0000000-0000-0000-0000-000000000001"}]}'),
  ('0a000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}'),
  ('0a000000-0000-0000-0000-000000000003', '{"edges":"EQ==","zones":[],"tokens":[],"ambience":[],"ambientLight":"bright"}');
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden) values
  ('f0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000002', 'party', 1, 1, 1, false, false);

-- Removing the token that carried the light writes the whole map in version 3 and says so.
select lives_ok(
  $$ select public.board_apply_remove('0a000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001',
       (select version from public.boards where id = '0a000000-0000-0000-0000-000000000002'),
       '{"edges":"EQ==","zones":[],"tokens":[],"ambience":[],"ambientLight":"dark","lights":[]}', 3, 'AQ==', '{}') $$,
  'removing a token with a light from a board of version 2 works'
);
select is(
  (select schema_version from public.boards where id = '0a000000-0000-0000-0000-000000000002'),
  3,
  'and the board is now in version 3, as the map in its secrets'
);
select is(
  (select data ->> 'ambientLight' from public.board_secrets where board_id = '0a000000-0000-0000-0000-000000000002'),
  'dark',
  'with the ambient light that version 3 asks for'
);

-- Removing without a map leaves the version alone.
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden) values
  ('f0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-000000000001', 'foe', 1, 1, 1, false, false);
select lives_ok(
  $$ select public.board_apply_remove('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000002',
       (select version from public.boards where id = '0a000000-0000-0000-0000-000000000001'), null, 3, 'AQ==', '{}') $$,
  'removing a token that carried no light'
);
select is(
  (select schema_version from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  1,
  'leaves the version of a board whose map it did not write'
);

-- The statements of the migration over the boards that are left in versions 1 and 3.
update public.board_secrets s
  set data = jsonb_build_object('ambience', '[]'::jsonb, 'ambientLight', 'dark') || s.data
  from public.boards b
  where b.id = s.board_id and b.schema_version < 3;
update public.boards
  set map_snapshot = jsonb_build_object('ambience', '[]'::jsonb, 'ambientLight', 'dark') || map_snapshot,
      schema_version = 3
  where schema_version < 3;

select is(
  (select schema_version from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  3,
  'a board of version 1 goes to version 3'
);
select is(
  (select data from public.board_secrets where board_id = '0a000000-0000-0000-0000-000000000001'),
  '{"edges":"EQ==","zones":[],"tokens":[],"ambience":[],"ambientLight":"dark"}'::jsonb,
  'its secrets get no ambience and a dark light'
);
select is(
  (select map_snapshot from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  '{"edges":"EQ==","zones":[],"tokens":[],"ambience":[],"ambientLight":"dark"}'::jsonb,
  'and so does its snapshot'
);
select is(
  (select map_snapshot ->> 'ambientLight' from public.boards where id = '0a000000-0000-0000-0000-000000000003'),
  'bright',
  'a board that has a light keeps it'
);
select is(
  (select data ->> 'ambientLight' from public.board_secrets where board_id = '0a000000-0000-0000-0000-000000000003'),
  'bright',
  'in its secrets too'
);
select ok(
  (select bool_and(public.board_snapshot_is_public(map_snapshot)) from public.boards),
  'every snapshot is still one that players may read'
);

select * from finish();
rollback;
