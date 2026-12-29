begin;
select plan(27);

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
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[{"id":"l1"}]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"foe","owner_id":null,"character_id":null,"x":5,"y":4,"size":1,
     "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

-- Placing
select is(
  public.board_apply_place_many((select board_id from made), public.tmp_version(),
    '[{"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd","character_id":null,
      "x":1,"y":1,"size":2,"category":"large","label":"Aldara","speed_feet":25,"light":null,"visible_to_party":true,"hidden":false}]',
    'Ag==', array['11111111-1111-4111-8111-111111111111']::uuid[]),
  public.tmp_version(),
  'placing answers the version of the board once it is written'
);
select is(
  (select side || '/' || owner_id || '/' || x || '/' || y || '/' || size || '/' || category || '/' || label || '/' || speed_feet
     from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  'party/dddddddd-dddd-dddd-dddd-dddddddddddd/1/1/2/large/Aldara/25',
  'the token is stored as given'
);
select is(
  (select visible_to_party from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  false,
  'a token is stored as not seen: the sight of the party says what it sees of the foes and neutrals'
);
select is(
  (select visible_to_party from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  true,
  'a foe the party sees after the change is marked as seen'
);
select is(
  (select explored from public.fog where board_id = (select board_id from made) and group_key = 'party'),
  'Aw==',
  'what the party sees is added to what it remembered'
);
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":2,"y":2,"size":1,
    "category":"medium","label":"Rata","speed_feet":30,"visible_to_party":false,"hidden":false}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version() - 1),
  '40001',
  null,
  'placing on a version other than the board''s is refused'
);
select is(
  (select count(*)::int from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  0,
  'and writes nothing'
);
select throws_ok(
  $$ select public.board_apply_place_many('b0000000-0000-0000-0000-0000000000ff', 1, '[]', 'AQ==', '{}') $$,
  'P0002',
  null,
  'placing on a board that is not there is refused'
);
-- A token the table refuses leaves nothing behind
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":70,"y":2,"size":1,
    "category":"medium","label":"Fuera","speed_feet":30,"visible_to_party":false,"hidden":false}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'a token off the largest map is refused'
);

-- The limit
insert into public.tokens (board_id, side, x, y, size, category, label)
select (select board_id from made), 'neutral', n % 60, 10 + n / 60, 1, 'medium', 'Rata'
  from generate_series(1, 298) n;
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"55555555-5555-4555-8555-555555555555","side":"foe","x":2,"y":2,"size":1,
    "category":"medium","label":"Una más","speed_feet":30,"visible_to_party":false,"hidden":false}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '54000',
  null,
  'the three hundred and first token is refused with the limit code'
);
delete from public.tokens where label = 'Rata';

-- Patching
select is(
  public.board_apply_patch((select board_id from made), '11111111-1111-4111-8111-111111111111', 'neutral', true, 'Sombra', null,
    public.tmp_version(), 'AQ==', '{}', null, null, '{}', 0),
  public.tmp_version(),
  'patching answers the version of the board'
);
select is(
  (select side || '/' || hidden || '/' || label || '/' || coalesce(owner_id::text, 'none') || '/' || visible_to_party
     from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'neutral/true/Sombra/none/false',
  'it writes the side, the flag, the label and the owner, and the sight no longer has the token in view'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, %L, 'foe', false, 'x', null, %s, 'AQ==', '{}', null, null, '{}', 0) $$,
    (select board_id from made), '11111111-1111-4111-8111-111111111111', public.tmp_version() + 1),
  '40001',
  null,
  'patching on a version other than the board''s is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, %L, 'foe', false, 'x', null, %s, 'AQ==', '{}', null, null, '{}', 0) $$,
    (select board_id from made), '99999999-9999-4999-8999-999999999999', public.tmp_version()),
  'P0002',
  null,
  'patching a token that is not there is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, %L, 'enemy', false, 'x', null, %s, 'AQ==', '{}', null, null, '{}', 0) $$,
    (select board_id from made), '11111111-1111-4111-8111-111111111111', public.tmp_version()),
  '23514',
  null,
  'a side the table does not know is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, %L, 'foe', false, repeat('x', 41), null, %s, 'AQ==', '{}', null, null, '{}', 0) $$,
    (select board_id from made), '11111111-1111-4111-8111-111111111111', public.tmp_version()),
  '23514',
  null,
  'a label that is too long is refused'
);
select throws_ok(
  format($$ select public.board_apply_patch(%L, %L, 'foe', false, 'x', null, %s, 'AQ==', '{}', null, null, '{}', 0) $$,
    '0a000000-0000-0000-0000-0000000000ff', '11111111-1111-4111-8111-111111111111', 1),
  'P0002',
  null,
  'patching on a board that is not there is refused'
);

-- Removing
select is(
  public.board_apply_remove((select board_id from made), '22222222-2222-4222-8222-222222222222', public.tmp_version(), null, 3, 'AQ==', '{}'),
  public.tmp_version(),
  'removing answers the version of the board'
);
select is(
  (select count(*)::int from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  0,
  'the token is gone'
);
select is(
  (select jsonb_array_length(data->'lights') from public.board_secrets where board_id = (select board_id from made)),
  1,
  'with no map to keep, the secrets are left as they were'
);
select is(
  public.board_apply_remove((select board_id from made), '11111111-1111-4111-8111-111111111111', public.tmp_version(),
    '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', 3, 'AQ==', '{}'),
  public.tmp_version(),
  'removing a token that carried a light'
);
select is(
  (select jsonb_array_length(data->'lights') from public.board_secrets where board_id = (select board_id from made)),
  0,
  'writes the whole map without the light in the same step'
);
select throws_ok(
  format($$ select public.board_apply_remove(%L, %L, %s, null, 3, 'AQ==', '{}') $$,
    (select board_id from made), '11111111-1111-4111-8111-111111111111', public.tmp_version()),
  'P0002',
  null,
  'removing a token that is not there is refused'
);
select throws_ok(
  format($$ select public.board_apply_remove(%L, %L, %s, null, 3, 'AQ==', '{}') $$,
    (select board_id from made), '11111111-1111-4111-8111-111111111111', public.tmp_version() - 1),
  '40001',
  null,
  'removing on a version other than the board''s is refused'
);

-- Who may call them
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select throws_ok(
  $$ select public.board_apply_remove('0a000000-0000-0000-0000-000000000001', '11111111-1111-4111-8111-111111111111', 1, null, 3, 'AQ==', '{}') $$,
  '42501',
  null,
  'a signed-in person, the game master or not, cannot call the functions that write tokens'
);
reset role;

select ok(
  (select bool_and(prosecdef and proconfig = array['search_path=""'])
     from pg_proc where oid in (
       'public.board_lock_at(uuid, int)'::regprocedure,
       'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])'::regprocedure,
       'public.board_apply_remove(uuid, uuid, int, jsonb, int, text, uuid[])'::regprocedure,
       'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)'::regprocedure)),
  'they run as their owner with an empty search path'
);
select ok(
  has_function_privilege('service_role', 'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])', 'execute')
    and has_function_privilege('service_role', 'public.board_apply_remove(uuid, uuid, int, jsonb, int, text, uuid[])', 'execute')
    and has_function_privilege('service_role', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_lock_at(uuid, int)', 'execute')
    and not has_function_privilege('anon', 'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])', 'execute')
    and not has_function_privilege('authenticated', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)', 'execute'),
  'only the service role calls the writes, and no signed-in person the lock they share'
);

select * from finish();
rollback;
