begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

-- alice: 1 is a map background, 2 a board background, 3 a portrait, 4 and 5 are used by nothing, 6 by nothing but pending;
-- bob: 7 is used by nothing
insert into public.assets (id, owner_id, key, kind, bytes, width, height) values
  ('a1000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000001.webp', 'image', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000002.webp', 'image', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000003.webp', 'portrait', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000004.webp', 'image', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000005.jpg', 'image', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000006', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000006.webp', 'image', 100, 10, 10),
  ('b1000000-0000-4000-8000-000000000007', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'u/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/b1000000-0000-4000-8000-000000000007.webp', 'image', 100, 10, 10);
update public.assets set status = 'ready' where id <> 'a1000000-0000-4000-8000-000000000006';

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
  (select array_agg(id::text) from public.assets_unused_among('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    array['a1000000-0000-4000-8000-000000000001', 'a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000003',
          'a1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000006']::uuid[])),
  array['a1000000-0000-4000-8000-000000000004'],
  'of the named files only the ready one that nothing uses is listed, however recent it is'
);
select is(
  (select key from public.assets_unused_among('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['a1000000-0000-4000-8000-000000000005']::uuid[])),
  'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000005.jpg',
  'with its key, so that the object can be removed'
);
select is(
  (select array_agg(id::text) from public.assets_unused_among('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    array['a1000000-0000-4000-8000-000000000005', 'a1000000-0000-4000-8000-000000000004']::uuid[])),
  array['a1000000-0000-4000-8000-000000000004', 'a1000000-0000-4000-8000-000000000005'],
  'in a steady order'
);
select is(
  (select count(*)::int from public.assets_unused_among('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['b1000000-0000-4000-8000-000000000007']::uuid[])),
  0,
  'a file of someone else is never listed, even when named'
);
select is(
  (select count(*)::int from public.assets_unused_among('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array[]::uuid[])),
  0,
  'naming nothing lists nothing'
);

delete from public.maps where id = '90000000-0000-0000-0000-000000000001';
select ok(
  'a1000000-0000-4000-8000-000000000001'::uuid in (select id from public.assets_unused_among('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['a1000000-0000-4000-8000-000000000001']::uuid[])),
  'the background of a deleted map is listed'
);

select ok(not has_function_privilege('anon', 'public.assets_unused_among(uuid, uuid[])', 'execute'), 'anon cannot ask');
select ok(not has_function_privilege('authenticated', 'public.assets_unused_among(uuid, uuid[])', 'execute'), 'nor can authenticated');
select ok(has_function_privilege('service_role', 'public.assets_unused_among(uuid, uuid[])', 'execute'), 'the service role can');

select * from finish();
rollback;
