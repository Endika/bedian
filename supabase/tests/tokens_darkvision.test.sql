begin;
select plan(7);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Sala', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[]', 'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

select is(
  public.board_apply_place_many((select board_id from made), public.tmp_version(),
    '[{"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd","character_id":null,
      "x":1,"y":1,"size":1,"category":"medium","label":"Aldara","speed_feet":30,"darkvision_feet":60,"light":null,"hidden":false}]',
    'Ag==', '{}'),
  public.tmp_version(),
  'placing a token with darkvision answers the version'
);
select is(
  (select darkvision_feet from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  60,
  'the darkvision of the sheet is stored with the token'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":4,"y":4,"size":1,"category":"medium","label":"Rata","speed_feet":30,"hidden":false}]',
  'Ag==', '{}');
select is(
  (select darkvision_feet from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  0,
  'a token placed without it sees nothing in the dark'
);

select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"44444444-4444-4444-8444-444444444444","side":"party","x":2,"y":2,"size":1,
    "category":"medium","label":"Ciega","speed_feet":30,"darkvision_feet":1001,"hidden":false}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'a darkvision past a thousand feet is refused'
);
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"55555555-5555-4555-8555-555555555555","side":"party","x":2,"y":3,"size":1,
    "category":"medium","label":"Negativa","speed_feet":30,"darkvision_feet":-5,"hidden":false}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'and so is a negative one'
);

-- A player reads it with the rest of the party's token, through the same policy
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select is(
  (select darkvision_feet from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  60,
  'a player reads the darkvision of a token of the party'
);
select throws_ok(
  $$ update public.tokens set darkvision_feet = 120 where id = '22222222-2222-4222-8222-222222222222' $$,
  '42501',
  null,
  'nobody who is signed in writes it directly'
);

select * from finish();
rollback;
