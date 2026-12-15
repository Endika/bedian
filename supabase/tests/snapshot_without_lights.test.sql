begin;
select plan(5);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '{"edges":"EQ==","zones":[],"tokens":[],"fog":true,"lights":[{"id":"l1","x":1,"y":1,"tokenId":null},{"id":"l2","x":3,"y":3,"tokenId":null}]}', 3),
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001',
   '{"edges":"EQ==","zones":[],"tokens":[]}', 1);

create temp table before_run as
  select id, version from public.boards;

-- the statement of the migration
update public.boards
  set map_snapshot = jsonb_set(map_snapshot, '{lights}', '[]'::jsonb)
  where jsonb_typeof(map_snapshot -> 'lights') = 'array'
    and jsonb_array_length(map_snapshot -> 'lights') > 0;

select is(
  (select map_snapshot -> 'lights' from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  '[]'::jsonb,
  'a snapshot loses its fixed lights'
);
select is(
  (select map_snapshot - 'lights' from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  '{"edges":"EQ==","zones":[],"tokens":[],"fog":true}'::jsonb,
  'and nothing else'
);
select is(
  (select map_snapshot from public.boards where id = '0a000000-0000-0000-0000-000000000002'),
  '{"edges":"EQ==","zones":[],"tokens":[]}'::jsonb,
  'a snapshot with no lights is left as it was, without an empty list added'
);
select ok(
  (select public.board_snapshot_is_public(map_snapshot) from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  'the snapshot is still one that players may read'
);
select is(
  (select count(*)::int from public.boards b join before_run r using (id) where b.version = r.version),
  1,
  'the version moves only for the board that changed, so open tables reload it'
);

select * from finish();
rollback;
