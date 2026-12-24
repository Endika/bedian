begin;
select plan(15);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

create temp table made on commit drop as
select public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Sala', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null,
  '[
    {"id":"11111111-1111-4111-8111-111111111111","side":"foe","owner_id":null,"character_id":null,"x":5,"y":4,"size":2,
     "category":"large","label":"Ogro","speed_feet":30,"light":null,"visible_to_party":true,"hidden":true},
    {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":null,"character_id":null,"x":1,"y":1,"size":1,
     "category":"medium","label":"Aldara","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false},
    {"id":"33333333-3333-4333-8333-333333333333","side":"ambient","owner_id":null,"character_id":null,"x":2,"y":3,"size":1,
     "category":"medium","label":"Marea","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false,
     "ambient_script":"vecino-a"}
  ]',
  'Bw=='
) as result;

select is(
  (select count(*)::int from public.tokens where board_id = (select (result->>'id')::uuid from made)),
  3,
  'a new board has the tokens it was given'
);
select is(
  (select side || '/' || x || '/' || y || '/' || size || '/' || category || '/' || label || '/' || hidden || '/' || visible_to_party
     from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'foe/5/4/2/large/Ogro/true/true',
  'a token keeps its side, place, size, label and flags, the party''s sight of it included'
);
select is(
  (select owner_id from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  null,
  'a token of the party can start without an owner'
);
select is(
  (select ambient_script from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  'vecino-a',
  'somebody of a place is still themselves'
);
select is(
  (select explored from public.fog where board_id = (select (result->>'id')::uuid from made) and group_key = 'party'),
  'Bw==',
  'the party starts with what it sees from them'
);
select is(
  (select (result->>'version')::int from made),
  (select version from public.boards where id = (select (result->>'id')::uuid from made)),
  'the version it answers is the one the board has once its tokens are in'
);
select cmp_ok(
  (select (result->>'version')::int from made), '>', 1,
  'the tokens moved the version, so a screen that has not seen them is turned back'
);

select is(
  (select public.board_create(
    'a0000000-0000-0000-0000-000000000001', 'Vacío', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', null, '[]', '')->>'version'),
  '1',
  'a board with no tokens stays at version 1'
);
select is(
  (select count(*)::int from public.fog f join public.boards b on b.id = f.board_id where b.name = 'Vacío'),
  1,
  'and has its row of sight, empty'
);

select throws_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-000000000001', 'Roto', 2,
       '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', null,
       '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":99,"y":0,"size":1,"category":"medium",
         "label":"Fuera","speed_feet":30,"visible_to_party":false,"hidden":false}]', '') $$,
  '23514',
  null,
  'a token off the largest map is refused'
);
select is(
  (select count(*)::int from public.boards where name = 'Roto'),
  0,
  'a board whose tokens are refused is not made'
);
select throws_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-000000000001', 'Muchas', 2,
       '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', null,
       (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'side', 'foe', 'x', 1, 'y', 1, 'size', 1,
          'category', 'medium', 'label', 'Rata', 'speed_feet', 30, 'visible_to_party', false, 'hidden', false))
          from generate_series(1, 301)), '') $$,
  '54000',
  null,
  'more tokens than a board holds are refused with the limit code'
);

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select throws_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-000000000001', 'x', 2, '{}', '{}', null, '[]', '') $$,
  '42501',
  null,
  'a signed-in person cannot call the function that makes boards'
);
reset role;

select ok(
  (select prosecdef and proconfig = array['search_path=""']
     from pg_proc where oid = 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)'::regprocedure),
  'it runs as its owner with an empty search path'
);
select ok(
  has_function_privilege('service_role', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute'),
  'only the service role makes boards'
);

select * from finish();
rollback;
