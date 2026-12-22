begin;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice runs the table where dan plays with d1; erin runs another one. d2 is dan's and plays nowhere.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Kaela"}'),
  ('d0000000-0000-0000-0000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Bren"}');
delete from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001';
insert into public.campaign_seats (id, campaign_id, position, controller, user_id) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, 'player', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('50000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', true);

-- 1 is dan's, 2, 4 and 5 are alice's, 3 is erin's; 4 is a map background.
insert into public.assets (id, owner_id, key, kind, bytes, width, height) values
  ('a1000000-0000-4000-8000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'u/dddddddd-dddd-dddd-dddd-dddddddddddd/a1000000-0000-4000-8000-000000000001.webp', 'portrait', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000002.webp', 'portrait', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000003', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'u/eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee/a1000000-0000-4000-8000-000000000003.webp', 'portrait', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000004.webp', 'image', 100, 10, 10),
  ('a1000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/a1000000-0000-4000-8000-000000000005.webp', 'portrait', 100, 10, 10);
update public.assets set status = 'ready';

select ok(not has_table_privilege('authenticated', 'public.homebrew_images', 'select, insert, update, delete'), 'nobody touches the links by hand');

select is((select count(*) from public.assets_visible('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['a1000000-0000-4000-8000-000000000001']::uuid[])), 0::bigint, 'a picture nothing names is only of its owner');
update public.characters set data = '{"name":"Kaela","homebrew":[{"id":"i1","imageAssetId":"a1000000-0000-4000-8000-000000000001"},{"id":"i3","imageAssetId":"a1000000-0000-4000-8000-000000000003"}]}' where id = 'd0000000-0000-0000-0000-000000000001';
select is((select count(*) from public.assets_visible('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['a1000000-0000-4000-8000-000000000001']::uuid[])), 1::bigint, 'one on the sheet is seen by the game master of its table');
select is((select count(*) from public.assets_visible('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', array['a1000000-0000-4000-8000-000000000001']::uuid[])), 0::bigint, 'and not by somebody from another');
select is((select count(*) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000003']::uuid[])), 0::bigint, 'naming the file of somebody else shows nothing');
select is(
  (select count(*) from public.assets_unused_among('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000001']::uuid[]))
  + (select count(*) from public.assets_unused('dddddddd-dddd-dddd-dddd-dddddddddddd', now() + interval '1 day')), 0::bigint,
  'and it is in use'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '{"id":"i2","imageAssetId":"a1000000-0000-4000-8000-000000000002"}', 'x');
select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '{"id":"i4","imageAssetId":"a1000000-0000-4000-8000-000000000004"}', 'x');
select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '{"id":"i3","imageAssetId":"a1000000-0000-4000-8000-000000000003"}', 'x');
select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '{"id":"i5","imageAssetId":"a1000000-0000-4000-8000-000000000005"}', 'x');
reset role;
select is((select count(*) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000002']::uuid[])), 1::bigint, 'the picture of what a game master gives is seen by who receives it');
select is((select count(*) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000004']::uuid[])) + (select count(*) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000003']::uuid[])), 0::bigint, 'not one that is no picture of an item, nor one of a third person');

update public.characters set data = '{"name":"Kaela","homebrew":[{"id":"i2","imageAssetId":"a1000000-0000-4000-8000-000000000002"}]}' where id = 'd0000000-0000-0000-0000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select public.homebrew_grant_close(id) from public.homebrew_grants;
reset role;
select is((select count(*) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000002']::uuid[])), 1::bigint, 'it stays with the item once it is taken');
select is((select count(*) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000005']::uuid[])), 0::bigint, 'and goes with the one that was refused');
select is(
  (select array_agg(id::text) from public.assets_unused_among('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['a1000000-0000-4000-8000-000000000002', 'a1000000-0000-4000-8000-000000000005']::uuid[])),
  array['a1000000-0000-4000-8000-000000000005'], 'which is no longer in use'
);

update public.characters set data = '{"name":"Kaela","homebrew":[]}' where id = 'd0000000-0000-0000-0000-000000000001';
select is((select count(*) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['a1000000-0000-4000-8000-000000000002']::uuid[])), 0::bigint, 'an item that is dropped takes its picture with it');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000003', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Copia","homebrew":[{"id":"i1","imageAssetId":"a1000000-0000-4000-8000-000000000001"}]}');
select is(
  (select count(*) from public.homebrew_images where character_id = 'd0000000-0000-0000-0000-000000000003'), 1::bigint,
  'a sheet that is new with an item has its picture too'
);

select * from finish();
rollback;
