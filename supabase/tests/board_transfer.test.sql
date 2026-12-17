begin;
select plan(21);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Another table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

create temp table made on commit drop as
select
  (public.board_create(
    'a0000000-0000-0000-0000-000000000001', 'Posada', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd",
       "character_id":null,"x":1,"y":1,"size":2,"category":"large","label":"Aldara","speed_feet":30,"darkvision_feet":60,
       "light":{"brightFeet":20},"visible_to_party":false,"hidden":true},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":null,"character_id":null,"x":3,"y":3,"size":1,
       "category":"medium","label":"Aldara","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false},
      {"id":"33333333-3333-4333-8333-333333333333","side":"foe","owner_id":null,"character_id":null,"x":5,"y":5,"size":1,
       "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false},
      {"id":"77777777-7777-4777-8777-777777777777","side":"party","owner_id":null,"character_id":null,"x":7,"y":7,"size":1,
       "category":"medium","label":"Marca","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as origin,
  (public.board_create(
    'a0000000-0000-0000-0000-000000000001', 'Cueva', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"88888888-8888-4888-8888-888888888888","side":"party","owner_id":null,"character_id":null,"x":0,"y":0,"size":1,
       "category":"medium","label":"Inicio","speed_feet":30,"light":null,"visible_to_party":false,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as target,
  (public.board_create(
    'a0000000-0000-0000-0000-000000000002', 'Ajena', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[]', 'AQ=='
  )->>'id')::uuid as stranger;

-- The illusion of the first token lives in the secrets, keyed by the token
insert into public.token_secrets (token_id, copy_of) values
  ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111');

update public.tokens set darkvision_feet = 60 where id = '11111111-1111-4111-8111-111111111111';

update public.tokens set visible_to_party = true where id = '22222222-2222-4222-8222-222222222222';

create function public.tmp_version(p_board uuid) returns int language sql as $$
  select version from public.boards where id = p_board
$$;

create temp table before_versions on commit drop as
select public.tmp_version((select origin from made)) as origin, public.tmp_version((select target from made)) as target;

-- A board of another campaign cannot be the target
select throws_ok(
  format($$ select public.board_apply_transfer(%L, %s, %L, %s, '[{"id":"11111111-1111-4111-8111-111111111111","x":0,"y":0}]',
    null, 3, null, 3, 'AQ==', '{}', 'AQ==', '{}') $$,
    (select origin from made), (select origin from before_versions), (select stranger from made), public.tmp_version((select stranger from made))),
  'P0002',
  null,
  'a board of another campaign is refused'
);
select throws_ok(
  format($$ select public.board_apply_transfer(%L, %s, %L, %s, '[]', null, 3, null, 3, 'AQ==', '{}', 'AQ==', '{}') $$,
    (select origin from made), (select origin from before_versions), (select origin from made), (select origin from before_versions)),
  '22023',
  null,
  'a board cannot be moved onto itself'
);

-- A stale version of either board refuses everything
select throws_ok(
  format($$ select public.board_apply_transfer(%L, %s, %L, %s, '[{"id":"11111111-1111-4111-8111-111111111111","x":0,"y":0}]',
    null, 3, null, 3, 'AQ==', '{}', 'AQ==', '{}') $$,
    (select origin from made), (select origin from before_versions) - 1, (select target from made), (select target from before_versions)),
  '40001',
  null,
  'a stale source is refused'
);
select throws_ok(
  format($$ select public.board_apply_transfer(%L, %s, %L, %s, '[{"id":"11111111-1111-4111-8111-111111111111","x":0,"y":0}]',
    null, 3, null, 3, 'AQ==', '{}', 'AQ==', '{}') $$,
    (select origin from made), (select origin from before_versions), (select target from made), (select target from before_versions) - 1),
  '40001',
  null,
  'a stale target is refused'
);

-- A token that is not on the source refuses the whole move, and nothing stays moved
select throws_ok(
  format($$ select public.board_apply_transfer(%L, %s, %L, %s, '[{"id":"11111111-1111-4111-8111-111111111111","x":0,"y":0},
    {"id":"33333333-3333-4333-8333-33333333333f","x":1,"y":0}]', null, 3, null, 3, 'AQ==', '{}', 'AQ==', '{}') $$,
    (select origin from made), (select origin from before_versions), (select target from made), (select target from before_versions)),
  'P0002',
  null,
  'a token that is not on the source refuses the whole move'
);
select is(
  (select board_id from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  (select origin from made),
  'and the others stay where they were'
);

-- The move: the target gets a new map secret, and the source says which foe is in view
delete from public.fog where board_id = (select target from made);
select is(
  public.board_apply_transfer(
    (select origin from made), (select origin from before_versions),
    (select target from made), (select target from before_versions),
    '[{"id":"11111111-1111-4111-8111-111111111111","x":4,"y":4},{"id":"22222222-2222-4222-8222-222222222222","x":6,"y":4},
      {"id":"77777777-7777-4777-8777-777777777777","x":4,"y":6}]',
    '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', 3,
    '{"edges":"EQ==","zones":[],"tokens":[],"lights":[{"id":"l1"}]}', 3,
    'AQ==', array['33333333-3333-4333-8333-333333333333']::uuid[], 'AQ==', '{}'),
  jsonb_build_object('from_version', (select origin from before_versions) + 1, 'to_version', (select target from before_versions) + 1),
  'it answers the new version of each board, moved once'
);
select is(public.tmp_version((select origin from made)), (select origin from before_versions) + 1, 'the source moved its version once');
select is(public.tmp_version((select target from made)), (select target from before_versions) + 1, 'the target moved its version once');
select is(
  (select count(*)::int from public.tokens where board_id = (select target from made)
     and id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','77777777-7777-4777-8777-777777777777')),
  3,
  'the tokens are on the target'
);
select is(
  (select (x, y, size, category, label, owner_id, hidden, darkvision_feet, light)::text from public.tokens
     where id = '11111111-1111-4111-8111-111111111111'),
  '(4,4,2,large,Aldara,dddddddd-dddd-dddd-dddd-dddddddddddd,t,60,"{""brightFeet"": 20}")',
  'one keeps its size, owner, hidden flag, sight and light, and takes its new cell'
);
select is(
  (select copy_of from public.token_secrets where token_id = '22222222-2222-4222-8222-222222222222'),
  '11111111-1111-4111-8111-111111111111'::uuid,
  'a copy keeps what it copies, which went with it'
);
select is(
  (select count(*)::int from public.tokens where id = '88888888-8888-4888-8888-888888888888' and board_id = (select target from made)),
  1,
  'what the target had stays'
);
select is(
  (select visible_to_party from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  false,
  'a moved token starts as not seen on its new board'
);
select is(
  (select visible_to_party from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  true,
  'the source records which foes are in view without the party'
);
select is(
  (select count(*)::int from public.fog where board_id = (select target from made) and group_key = 'party'),
  1,
  'a target with no fog gets the memory of the party'
);
select is(
  (select data from public.board_secrets where board_id = (select target from made)),
  '{"edges":"EQ==","zones":[],"tokens":[],"lights":[{"id":"l1"}]}'::jsonb,
  'the secrets of the target are written when sent'
);
select is(
  (select schema_version from public.boards where id = (select target from made)),
  3,
  'with the schema version they are written in'
);
select is(
  (select count(*)::int from public.board_secrets where board_id = (select origin from made) and data @> '{"lights":[]}'),
  1,
  'the source secrets are written too'
);
select ok(
  not has_function_privilege('authenticated', 'public.board_apply_transfer(uuid,int,uuid,int,jsonb,jsonb,int,jsonb,int,text,uuid[],text,uuid[])', 'execute')
    and not has_function_privilege('anon', 'public.board_apply_transfer(uuid,int,uuid,int,jsonb,jsonb,int,jsonb,int,text,uuid[],text,uuid[])', 'execute')
    and has_function_privilege('service_role', 'public.board_apply_transfer(uuid,int,uuid,int,jsonb,jsonb,int,jsonb,int,text,uuid[],text,uuid[])', 'execute'),
  'only the service role may run it'
);

select is(
  (select count(*)::int from public.tokens where board_id = (select origin from made)),
  1,
  'the source keeps what was not the party'
);
select * from finish();
rollback;
