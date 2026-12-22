begin;
select plan(20);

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
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"foe","owner_id":null,
     "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Doppelganger","speed_feet":30,"light":null,
     "visible_to_party":true,"hidden":false},
    {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd",
     "character_id":null,"x":2,"y":2,"size":1,"category":"medium","label":"Aldara","speed_feet":30,"light":null,
     "visible_to_party":false,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

-- Covering
select is(
  public.board_apply_cover((select board_id from made), public.tmp_version(), '11111111-1111-4111-8111-111111111111',
    'La posadera', 'neutral', 'Doppelganger', 'foe', 'AQ==', '{11111111-1111-4111-8111-111111111111}'),
  public.tmp_version(),
  'a cover is put on in one write that moves the version once'
);
select results_eq(
  $$ select label, side from public.tokens where id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values ('La posadera', 'neutral') $$,
  'tokens holds the cover, which is what players read'
);
select results_eq(
  $$ select real_label, real_side, copy_of from public.token_secrets where token_id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values ('Doppelganger', 'foe', null::uuid) $$,
  'the truth is kept apart'
);
select is(
  public.board_apply_cover((select board_id from made), public.tmp_version(), '11111111-1111-4111-8111-111111111111',
    'El posadero', 'foe', 'Doppelganger', 'foe', 'AQ==', '{11111111-1111-4111-8111-111111111111}'),
  public.tmp_version(),
  'the cover may be changed'
);
select is(
  (select count(*)::int from public.token_secrets),
  1,
  'with one secret still'
);

-- The picture of the cover
select is(
  (select cover_portrait from public.token_secrets where token_id = '11111111-1111-4111-8111-111111111111'),
  null,
  'a cover with no picture keeps none'
);
select public.board_apply_cover((select board_id from made), public.tmp_version(), '11111111-1111-4111-8111-111111111111',
  'El posadero', 'foe', 'Doppelganger', 'foe', 'AQ==', '{11111111-1111-4111-8111-111111111111}', 'creature:goblin-warrior');
select is(
  (select cover_portrait from public.token_secrets where token_id = '11111111-1111-4111-8111-111111111111'),
  'creature:goblin-warrior',
  'the picture is kept with the truth'
);
select throws_ok(
  format($$ select public.board_apply_cover(%L, %s, '11111111-1111-4111-8111-111111111111', 'X', 'neutral', 'Y', 'foe', 'AQ==', '{}', '../secreto') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'a picture that is no name is refused'
);
select public.board_apply_cover((select board_id from made), public.tmp_version(), '11111111-1111-4111-8111-111111111111',
  'El posadero', 'foe', 'Doppelganger', 'foe', 'AQ==', '{11111111-1111-4111-8111-111111111111}');
select is(
  (select cover_portrait from public.token_secrets where token_id = '11111111-1111-4111-8111-111111111111'),
  null,
  'a new cover without a picture takes it away'
);

-- What is refused
select throws_ok(
  format($$ select public.board_apply_cover(%L, %s, '22222222-2222-4222-8222-222222222222', 'X', 'party', 'Aldara', 'party', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'only a foe or a neutral is the truth of a disguise'
);
select throws_ok(
  format($$ select public.board_apply_cover(%L, %s, '11111111-1111-4111-8111-111111111111', 'X', 'neutral', 'a' || chr(7), 'foe', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'a name with control characters is refused'
);
select throws_ok(
  format($$ select public.board_apply_cover(%L, %s, '99999999-9999-4999-8999-999999999999', 'X', 'neutral', 'Y', 'foe', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  'P0002',
  null,
  'a token that is not there is refused'
);
select throws_ok(
  format($$ select public.board_apply_cover(%L, %s, '11111111-1111-4111-8111-111111111111', 'X', 'neutral', 'Y', 'foe', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version() - 1),
  '40001',
  null,
  'a stale version is refused'
);

-- A token with copies wears no disguise, and a disguised one is not copied
select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd","character_id":null,
     "x":3,"y":3,"size":1,"category":"medium","label":"Aldara","speed_feet":30,"darkvision_feet":0,"light":null,"hidden":false,
     "copy_of":"22222222-2222-4222-8222-222222222222"}]', 'AQ==', '{11111111-1111-4111-8111-111111111111}');
select throws_ok(
  format($$ select public.board_apply_cover(%L, %s, '22222222-2222-4222-8222-222222222222', 'X', 'neutral', 'Y', 'foe', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '22023',
  null,
  'a token with copies is not disguised'
);
select throws_ok(
  format($$ select public.board_apply_cover(%L, %s, '33333333-3333-4333-8333-333333333333', 'X', 'neutral', 'Y', 'foe', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '22023',
  null,
  'nor is a copy'
);

-- What players and the game master read
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select is(
  (select label from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'El posadero',
  'a player is shown the cover'
);
select is(
  (select count(*)::int from public.tokens where label = 'Doppelganger'),
  0,
  'and the truth is nowhere in tokens'
);
select throws_ok($$ select * from public.token_secrets $$, '42501', null, 'a player cannot read the secrets');
reset role;
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select throws_ok($$ select real_label from public.token_secrets $$, '42501', null, 'nor does the game master, through the REST API');
reset role;

-- Revealing
select public.board_apply_cover((select board_id from made), public.tmp_version(), '11111111-1111-4111-8111-111111111111',
  'Doppelganger', 'foe', null, null, 'AQ==', '{11111111-1111-4111-8111-111111111111}');
select results_eq(
  $$ select label, side, (select count(*)::int from public.token_secrets where token_id = t.id and real_label is not null) from public.tokens t where id = '11111111-1111-4111-8111-111111111111' $$,
  $$ values ('Doppelganger', 'foe', 0) $$,
  'revealing puts the truth back in tokens and drops the secret'
);

select * from finish();
rollback;
