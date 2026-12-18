begin;
select plan(12);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

-- alice's files: 1 is a map background, 2 a board background, 3 a portrait, 4 and 5 are used by nothing (5 is the older),
-- 6 is used by nothing but still pending, 7 by nothing but recent; bob's file 8 is used by nothing either
insert into public.assets (id, owner_id, key, kind, bytes, width, height, created_at) values
  ('a1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000001.webp', 'image', 100, 10, 10, '2026-10-01T00:00:00Z'),
  ('a1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000002.webp', 'image', 100, 10, 10, '2026-10-01T00:00:00Z'),
  ('a1000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000003.webp', 'portrait', 100, 10, 10, '2026-10-01T00:00:00Z'),
  ('a1000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000004.webp', 'image', 100, 10, 10, '2026-11-01T00:00:00Z'),
  ('a1000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000005.jpg', 'image', 100, 10, 10, '2026-10-15T00:00:00Z'),
  ('a1000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000006.webp', 'image', 100, 10, 10, '2026-10-01T00:00:00Z'),
  ('a1000000-0000-4000-8000-000000000007', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000007.webp', 'image', 100, 10, 10, '2026-12-10T00:00:00Z'),
  ('b1000000-0000-4000-8000-000000000008', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'u/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/b1000000-0000-4000-8000-000000000008.webp', 'image', 100, 10, 10, '2026-10-01T00:00:00Z');
update public.assets set status = 'ready' where id <> 'a1000000-0000-4000-8000-000000000006';
-- the insert trigger stamps every file with now(), and the update guard refuses to move it
alter table public.assets disable trigger assets_guard_update;
update public.assets set created_at = v.at
  from (values
    ('a1000000-0000-4000-8000-000000000004'::uuid, '2026-11-01T00:00:00Z'::timestamptz),
    ('a1000000-0000-4000-8000-000000000005', '2026-10-15T00:00:00Z'),
    ('a1000000-0000-4000-8000-000000000007', '2026-12-10T00:00:00Z'),
    ('a1000000-0000-4000-8000-000000000001', '2026-10-01T00:00:00Z'),
    ('a1000000-0000-4000-8000-000000000002', '2026-10-01T00:00:00Z'),
    ('a1000000-0000-4000-8000-000000000003', '2026-10-01T00:00:00Z'),
    ('a1000000-0000-4000-8000-000000000006', '2026-10-01T00:00:00Z'),
    ('b1000000-0000-4000-8000-000000000008', '2026-10-01T00:00:00Z')
  ) as v (id, at)
  where public.assets.id = v.id;
alter table public.assets enable trigger assets_guard_update;

insert into public.maps (id, owner_id, name, schema_version, data, background_asset_id) values
  ('90000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Cave', 1, '{}', 'a1000000-0000-4000-8000-000000000001');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('c0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Table', 'srd-5.2', 'campaign');
insert into public.boards (id, campaign_id, map_snapshot, schema_version, background_asset_id) values
  ('0b000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001',
   '{"edges":"EQ==","zones":[],"tokens":[]}', 1, 'a1000000-0000-4000-8000-000000000002');
insert into public.characters (id, owner_id, profile_id, schema_version, data, portrait_asset_id) values
  ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Ana"}', 'a1000000-0000-4000-8000-000000000003');

select is(
  (select array_agg(id::text) from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01T00:00:00Z')),
  array['a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000004'],
  'a ready file that nothing uses and is old enough is listed, the oldest first, and no used, pending or recent file is'
);
select is(
  (select key from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01T00:00:00Z') limit 1),
  'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000005.jpg',
  'with its key, so that the object can be removed'
);
select is(
  (select array_agg(id::text) from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-11-01T00:00:00Z')),
  array['a1000000-0000-4000-8000-000000000005'],
  'a file created exactly at the limit is not listed yet'
);
select is(
  (select array_agg(id::text) from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-30T00:00:00Z')),
  array['a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000007'],
  'a recent file is listed once it is old enough'
);
select is(
  (select array_agg(id::text) from public.assets_unused('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '2026-12-01T00:00:00Z')),
  array['b1000000-0000-4000-8000-000000000008'],
  'each person gets only their own files'
);

delete from public.maps where id = '90000000-0000-0000-0000-000000000001';
select ok(
  'a1000000-0000-4000-8000-000000000001'::uuid in (select id from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01T00:00:00Z')),
  'the background of a deleted map is listed'
);
select ok(
  'a1000000-0000-4000-8000-000000000002'::uuid not in (select id from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01T00:00:00Z')),
  'the background of a board that is still there is kept'
);
delete from public.boards where id = '0b000000-0000-0000-0000-000000000001';
select ok(
  'a1000000-0000-4000-8000-000000000002'::uuid in (select id from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01T00:00:00Z')),
  'and listed once the board is gone'
);
update public.characters set portrait_asset_id = null where id = 'c1000000-0000-0000-0000-000000000001';
select ok(
  'a1000000-0000-4000-8000-000000000003'::uuid in (select id from public.assets_unused('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01T00:00:00Z')),
  'a portrait that was removed from its character is listed'
);

select ok(not has_function_privilege('anon', 'public.assets_unused(uuid, timestamptz)', 'execute'), 'anon cannot ask for unused files');
select ok(not has_function_privilege('authenticated', 'public.assets_unused(uuid, timestamptz)', 'execute'), 'nor can authenticated');
select ok(has_function_privilege('service_role', 'public.assets_unused(uuid, timestamptz)', 'execute'), 'the service role can');

select * from finish();
rollback;
