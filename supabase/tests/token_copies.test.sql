begin;
select plan(19);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'eve@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player'),
  ('a0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'player');

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Sala', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd",
     "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Aldara","speed_feet":30,"light":null,
     "visible_to_party":false,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

-- Making copies
select is(
  public.board_apply_place_many((select board_id from made), public.tmp_version(),
    '[{"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd","character_id":null,
       "x":2,"y":1,"size":1,"category":"medium","label":"Aldara","speed_feet":30,"darkvision_feet":0,"light":null,"hidden":false,
       "copy_of":"11111111-1111-4111-8111-111111111111"},
      {"id":"33333333-3333-4333-8333-333333333333","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd","character_id":null,
       "x":3,"y":1,"size":1,"category":"medium","label":"Aldara","speed_feet":30,"darkvision_feet":0,"light":null,"hidden":false,
       "copy_of":"11111111-1111-4111-8111-111111111111"}]',
    'AQ==', '{}'),
  public.tmp_version(),
  'two copies go on in one write that moves the version once'
);
select is(
  (select count(*)::int from public.token_secrets where copy_of = '11111111-1111-4111-8111-111111111111'),
  2,
  'the truth about each copy is stored apart from the token'
);
select is(
  (select count(*)::int from public.token_secrets where token_id = '11111111-1111-4111-8111-111111111111'),
  0,
  'the real token has no secret row, so the table is no list of the real ones either'
);

-- A copy of a token of another board, or of a copy, is refused and nothing stays
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"44444444-4444-4444-8444-444444444444","side":"party","x":4,"y":1,"size":1,
    "category":"medium","label":"Aldara","speed_feet":30,"hidden":false,"copy_of":"22222222-2222-4222-8222-222222222222"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '22023',
  null,
  'a copy of a copy is refused'
);
select is(
  (select count(*)::int from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  0,
  'and writes nothing'
);
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"55555555-5555-4555-8555-555555555555","side":"party","x":4,"y":1,"size":1,
    "category":"medium","label":"Aldara","speed_feet":30,"hidden":false,"copy_of":"99999999-9999-4999-8999-999999999999"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23503',
  null,
  'a copy of a token that does not exist is refused'
);

-- What a player reads
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}', true);
select is(
  (select count(distinct (side, owner_id, character_id, size, category, label, speed_feet, darkvision_feet, light, visible_to_party, hidden))::int
     from public.tokens where label = 'Aldara'),
  1,
  'a player cannot tell the copies from the real token by any column of tokens'
);
select is(
  (select count(*)::int from public.tokens where label = 'Aldara'),
  3,
  'and sees all three'
);
select throws_ok(
  $$ select * from public.token_secrets $$,
  '42501',
  null,
  'a player cannot read the secrets'
);
select throws_ok(
  $$ insert into public.token_secrets (token_id, copy_of) values ('11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222') $$,
  '42501',
  null,
  'nor write them'
);
select is(
  (select count(*)::int from information_schema.columns
     where table_schema = 'public' and table_name = 'tokens' and column_name like '%copy%'),
  0,
  'by name either'
);

-- The game master reads no more than a player does of the truth: the function does
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select throws_ok(
  $$ select * from public.token_secrets $$,
  '42501',
  null,
  'the game master cannot read the secrets through the REST API either'
);
select throws_ok(
  $$ delete from public.token_secrets $$,
  '42501',
  null,
  'nor delete them'
);
reset role;

-- Taking copies away
select throws_ok(
  format($$ select public.board_apply_remove_many(%L, %s, array['22222222-2222-4222-8222-222222222222','88888888-8888-4888-8888-888888888888']::uuid[], 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  'P0002',
  null,
  'a token that is not there refuses the whole removal'
);
select is(
  (select count(*)::int from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  1,
  'and nothing goes'
);
select throws_ok(
  format($$ select public.board_apply_remove_many(%L, %s, array['22222222-2222-4222-8222-222222222222']::uuid[], 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version() - 1),
  '40001',
  null,
  'a stale version is refused'
);
select is(
  public.board_apply_remove_many((select board_id from made), public.tmp_version(),
    array['22222222-2222-4222-8222-222222222222', '33333333-3333-4333-8333-333333333333']::uuid[], 'AQ==', '{}'),
  public.tmp_version(),
  'removing several answers the version, moved once'
);
select is(
  (select count(*)::int from public.token_secrets),
  0,
  'their secrets go with them'
);

-- An illusion ends with what it copies
select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"66666666-6666-4666-8666-666666666666","side":"party","x":5,"y":5,"size":1,"category":"medium","label":"Aldara","speed_feet":30,
     "hidden":false,"copy_of":"11111111-1111-4111-8111-111111111111"}]', 'AQ==', '{}');
delete from public.tokens where id = '11111111-1111-4111-8111-111111111111';
select is(
  (select count(*)::int from public.tokens where id = '66666666-6666-4666-8666-666666666666'),
  0,
  'removing the original removes its copies'
);

select * from finish();
rollback;
