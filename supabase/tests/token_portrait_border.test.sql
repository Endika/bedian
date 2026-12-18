begin;
select plan(46);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- alice runs the table, bob and dan play; carol is at no table of alice's
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa de Alice', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Bran"}'),
  ('c1000000-0000-0000-0000-000000000002', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'srd-5.2', 1, '{"name":"Cira"}');
insert into public.campaign_seats (id, campaign_id, controller, position, user_id) values
  ('51000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'player', 1, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('51000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', true);

-- bob has a portrait ready, one that is only pending, and a picture that is no portrait; alice has a portrait ready
insert into public.assets (id, owner_id, key, kind, bytes, width, height) values
  ('e1000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'u/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/e1000000-0000-4000-8000-000000000001.webp', 'portrait', 100, 256, 256),
  ('e1000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'u/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/e1000000-0000-4000-8000-000000000002.webp', 'portrait', 100, 256, 256),
  ('e1000000-0000-4000-8000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
   'u/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/e1000000-0000-4000-8000-000000000003.webp', 'image', 100, 256, 256),
  ('e1000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
   'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/e1000000-0000-4000-8000-000000000004.webp', 'portrait', 100, 256, 256);
update public.assets set status = 'ready' where id <> 'e1000000-0000-4000-8000-000000000002';

select is(
  (select data_type || ':' || is_nullable || ':' || coalesce(column_default, 'none') from information_schema.columns
    where table_schema = 'public' and table_name = 'tokens' and column_name = 'border_color'),
  'text:YES:none',
  'a token has no border colour of its own at first'
);
select is(
  (select data_type || ':' || is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'characters' and column_name = 'portrait_asset_id'),
  'uuid:YES',
  'a character has no portrait at first'
);

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Cueva', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","x":1,"y":1,"size":1,"category":"medium","label":"Bran",
     "character_id":"c1000000-0000-0000-0000-000000000001","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
     "speed_feet":30,"visible_to_party":true,"hidden":false,"border_color":"#12ab9f"},
    {"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":2,"y":2,"size":1,"category":"medium","label":"Orco",
     "speed_feet":30,"visible_to_party":true,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

select is(
  (select border_color from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  '#12ab9f',
  'a board made with a token that has a border colour keeps it'
);
select is(
  (select border_color from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  null,
  'a token made with none has none'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":3,"size":1,"category":"medium","label":"Rata",
     "speed_feet":30,"hidden":false,"border_color":"#000000"},
    {"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":4,"y":4,"size":1,"category":"medium","label":"Lobo",
     "speed_feet":30,"hidden":false}]',
  'AQ==', '{}');
select is(
  (select border_color from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  '#000000',
  'placing keeps the border colour of a token'
);
select is(
  (select border_color from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  null,
  'a token placed with none has none'
);

select is(
  public.board_apply_border((select board_id from made), public.tmp_version(), '22222222-2222-4222-8222-222222222222', '#ffcc00'),
  public.tmp_version(),
  'setting the border colour answers the new version of the board'
);
select is(
  (select border_color from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '#ffcc00',
  'and the token has it'
);
select public.board_apply_border((select board_id from made), public.tmp_version(), '22222222-2222-4222-8222-222222222222', null);
select is(
  (select border_color from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  null,
  'null takes it away'
);
select throws_ok(
  format($$ select public.board_apply_border(%L, %s, '22222222-2222-4222-8222-222222222222', '#ffcc00') $$,
    (select board_id from made), public.tmp_version() - 1),
  '40001', null, 'a version the board is not at is refused'
);
select throws_ok(
  format($$ select public.board_apply_border(%L, %s, '99999999-9999-4999-8999-999999999999', '#ffcc00') $$,
    (select board_id from made), public.tmp_version()),
  'P0002', null, 'a token that is not on the board is refused'
);
select throws_ok(
  $$ update public.tokens set border_color = 'red' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a colour that is not hex is refused'
);
select throws_ok(
  $$ update public.tokens set border_color = '#ABCDEF' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so is one in capitals, which a colour picker never gives'
);
select throws_ok(
  $$ update public.tokens set border_color = '#abc' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so is the short form'
);
select throws_ok(
  $$ update public.tokens set border_color = '#abcdeff' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so is one with a digit more'
);
select lives_ok(
  $$ update public.tokens set border_color = '#09afaf' where id = '22222222-2222-4222-8222-222222222222' $$,
  'and a lowercase hex colour is taken'
);
select ok(not has_function_privilege('authenticated', 'public.board_apply_border(uuid, int, uuid, text)', 'execute'), 'a person cannot set a border colour but through the server');
select ok(has_function_privilege('service_role', 'public.board_apply_border(uuid, int, uuid, text)', 'execute'), 'the server can');
select ok(not has_function_privilege('authenticated', 'public.runs_character_table(uuid)', 'execute'), 'nobody asks directly whether they run the table of a character');
select ok(not has_function_privilege('anon', 'public.set_character_portrait(uuid, uuid)', 'execute'), 'anon cannot set a portrait');
select ok(not has_function_privilege('anon', 'public.character_portrait(uuid)', 'execute'), 'anon cannot read one');

-- the owner of the character
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';

create temp table before_touch as
select updated_at from public.characters where id = 'c1000000-0000-0000-0000-000000000001';
grant select on before_touch to authenticated;

select lives_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', 'e1000000-0000-4000-8000-000000000001') $$,
  'the owner gives their character a portrait of their own'
);
select is(
  public.character_portrait('c1000000-0000-0000-0000-000000000001'),
  'e1000000-0000-4000-8000-000000000001'::uuid,
  'and reads it'
);
select is(
  (select updated_at from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  (select updated_at from before_touch),
  'the sheet is not changed by it, so the one that is open can still be saved'
);
select throws_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', 'e1000000-0000-4000-8000-000000000002') $$,
  '22023', null, 'a file that was never confirmed is no portrait'
);
select throws_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', 'e1000000-0000-4000-8000-000000000003') $$,
  '22023', null, 'nor is a picture of another kind'
);
select throws_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', 'e1000000-0000-4000-8000-000000000004') $$,
  '22023', null, 'nor is a file of somebody else'
);
select throws_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', 'e1000000-0000-4000-8000-0000000000ff') $$,
  '22023', null, 'nor is one that is not there'
);
select throws_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000002', 'e1000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'the character of somebody else is not theirs to change'
);
select is(
  public.character_portrait('c1000000-0000-0000-0000-000000000002'),
  null,
  'nor to read'
);
update public.characters set data = '{"name":"Bran","level":2}' where id = 'c1000000-0000-0000-0000-000000000001';
select isnt(
  (select updated_at from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  (select updated_at from before_touch),
  'a change of the sheet still moves its version'
);

-- the game master of the table where it sits
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(
  public.character_portrait('c1000000-0000-0000-0000-000000000001'),
  'e1000000-0000-4000-8000-000000000001'::uuid,
  'the game master reads the portrait of a character cast at its table'
);
select lives_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', 'e1000000-0000-4000-8000-000000000004') $$,
  'and changes it with a file of their own'
);
select throws_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000002', 'e1000000-0000-4000-8000-000000000004') $$,
  '42501', null, 'but not that of a character cast nowhere of theirs'
);

-- somebody who plays at the table, and somebody who does not
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  public.character_portrait('c1000000-0000-0000-0000-000000000001'),
  null,
  'a player who is not the owner reads none: they are told by the board'
);
select throws_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', null) $$,
  '42501', null, 'and cannot take it away'
);

reset role;

select is(
  (select array_agg(id order by id) from public.assets_visible('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', array['e1000000-0000-4000-8000-000000000004']::uuid[])),
  array['e1000000-0000-4000-8000-000000000004']::uuid[],
  'the owner of the character sees the portrait that the game master gave it'
);
select is(
  (select array_agg(id order by id) from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['e1000000-0000-4000-8000-000000000004']::uuid[])),
  array['e1000000-0000-4000-8000-000000000004']::uuid[],
  'a person of a campaign with a token of the character sees it'
);
select is(
  (select count(*)::int from public.assets_visible('cccccccc-cccc-cccc-cccc-cccccccccccc', array['e1000000-0000-4000-8000-000000000004']::uuid[])),
  0,
  'and one of no campaign of it does not'
);
select is(
  (select count(*)::int from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['e1000000-0000-4000-8000-000000000001']::uuid[])),
  0,
  'a file that is the portrait of nobody is seen by its owner alone'
);

update public.characters set portrait_asset_id = 'e1000000-0000-4000-8000-000000000001'
  where id = 'c1000000-0000-0000-0000-000000000001';
delete from public.tokens where id = '11111111-1111-4111-8111-111111111111';
select is(
  (select count(*)::int from public.assets_visible('dddddddd-dddd-dddd-dddd-dddddddddddd', array['e1000000-0000-4000-8000-000000000001']::uuid[])),
  0,
  'with no token of the character on any board, a person of the campaign does not see it'
);
select is(
  (select count(*)::int from public.assets_visible('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['e1000000-0000-4000-8000-000000000001']::uuid[])),
  1,
  'but the game master of the table where it sits does'
);

select lives_ok(
  $$ select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true) $$,
  'back to the owner'
);
set local role authenticated;
select lives_ok(
  $$ select public.set_character_portrait('c1000000-0000-0000-0000-000000000001', null) $$,
  'the owner takes the portrait away'
);
select is(public.character_portrait('c1000000-0000-0000-0000-000000000001'), null, 'and the character has none');
reset role;

update public.characters set portrait_asset_id = 'e1000000-0000-4000-8000-000000000001'
  where id = 'c1000000-0000-0000-0000-000000000001';
delete from public.assets where id = 'e1000000-0000-4000-8000-000000000001';
select is(
  (select portrait_asset_id from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  null,
  'a file that goes takes the portrait with it, and the character stays'
);

select * from finish();
rollback;
