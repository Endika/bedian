begin;
select plan(25);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('5d000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('5d000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

create temp table made on commit drop as
select
  (public.board_create(
    '5d000000-0000-0000-0000-000000000001', 'Cripta', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"foe","owner_id":null,"character_id":null,"x":3,"y":3,"size":1,
       "category":"medium","label":"Sombra","speed_feet":30,"light":null,"visible_to_party":false,"hidden":true},
      {"id":"33333333-3333-4333-8333-333333333333","side":"foe","owner_id":null,"character_id":null,"x":5,"y":5,"size":1,
       "category":"medium","label":"Lobo","speed_feet":30,"light":null,"visible_to_party":false,"hidden":true}]',
    'AQ=='
  )->>'id')::uuid as board;

create function pg_temp.version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;

select is(
  (select data_type || ':' || is_nullable || ':' || coalesce(column_default, 'none') from information_schema.columns
    where table_schema = 'public' and table_name = 'tokens' and column_name = 'notice_dc'),
  'integer:YES:none',
  'a token has no difficulty to be noticed at first'
);
select is(
  (select count(*)::int from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'tokens' and column_name = 'notice_dc'
      and grantee in ('anon', 'authenticated', 'public')),
  0, 'and no web role holds a grant on it'
);
select throws_ok($$ update public.tokens set notice_dc = 0 where id = '22222222-2222-4222-8222-222222222222' $$, '23514', null, '0 is no difficulty');
select throws_ok($$ update public.tokens set notice_dc = 31 where id = '22222222-2222-4222-8222-222222222222' $$, '23514', null, 'nor is 31');
select lives_ok($$ update public.tokens set notice_dc = 1 where id = '22222222-2222-4222-8222-222222222222' $$, '1 is the lowest');
select lives_ok($$ update public.tokens set notice_dc = 30 where id = '22222222-2222-4222-8222-222222222222' $$, '30 is the highest');

insert into public.board_secret_marks (board_id, zone_id, token_id, score, dc) values
  ((select board from made), '22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 9, 12),
  ((select board from made), '33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 14, 12),
  ((select board from made), 'losa', '11111111-1111-4111-8111-111111111111', 14, 12);

select is(
  public.board_apply_notice_dc((select board from made), pg_temp.version(), '22222222-2222-4222-8222-222222222222', 15),
  pg_temp.version(),
  'setting the difficulty answers the version of the board'
);
select is((select notice_dc from public.tokens where id = '22222222-2222-4222-8222-222222222222'), 15, 'and the token has it');
select is(
  (select array_agg(zone_id order by zone_id) from public.board_secret_marks where board_id = (select board from made)),
  array['33333333-3333-4333-8333-333333333333', 'losa'],
  'what was noticed of that token is forgotten, and nothing else'
);
select public.board_apply_notice_dc((select board from made), pg_temp.version(), '22222222-2222-4222-8222-222222222222', null);
select is((select notice_dc from public.tokens where id = '22222222-2222-4222-8222-222222222222'), null, 'null takes it away');
select throws_ok(
  format($$ select public.board_apply_notice_dc(%L, %s, '22222222-2222-4222-8222-222222222222', 12) $$,
    (select board from made), pg_temp.version() - 1),
  '40001', null, 'a version the board is not at is refused'
);
select throws_ok(
  format($$ select public.board_apply_notice_dc(%L, %s, '99999999-9999-4999-8999-999999999999', 12) $$,
    (select board from made), pg_temp.version()),
  'P0002', null, 'a token that is not on the board is refused'
);
select throws_ok(
  format($$ select public.board_apply_notice_dc(%L, %s, '22222222-2222-4222-8222-222222222222', 31) $$,
    (select board from made), pg_temp.version()),
  '23514', null, 'a difficulty out of range is refused'
);
select ok(
  has_function_privilege('service_role', 'public.board_apply_notice_dc(uuid, int, uuid, int)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_apply_notice_dc(uuid, int, uuid, int)', 'execute')
    and not has_function_privilege('anon', 'public.board_apply_notice_dc(uuid, int, uuid, int)', 'execute'),
  'only the server sets it'
);

-- Where a creature that hides was noticed goes with the mark, and changes only when it is noticed elsewhere.
create function pg_temp.mark() returns text language sql as $$
  select score || ':' || coalesce(cells::text, 'none') from public.board_secret_marks
  where zone_id = '22222222-2222-4222-8222-222222222222'
$$;
create function pg_temp.keep(p_score int, p_cells text) returns text language sql as $$
  select public.board_keep_marks(
    (select board from made), '11111111-1111-4111-8111-111111111111',
    format('[{"zone_id":"22222222-2222-4222-8222-222222222222","score":%s,"dc":12%s}]', p_score, p_cells)::jsonb
  );
  select pg_temp.mark()
$$;
select is(pg_temp.keep(9, ''), '9:none', 'what is not noticed has no place');
select is(pg_temp.keep(14, ',"cells":[21,22]'), '14:{21,22}', 'a creature that is noticed is kept with the cells it covers');
select is(pg_temp.keep(14, ',"cells":[30]'), '14:{30}', 'and with the new ones when it is noticed elsewhere');
select is(pg_temp.keep(13, ''), '14:{30}', 'a worse score with no place changes nothing');
select lives_ok(
  $$ select public.board_keep_search(
    (select board from made), '11111111-1111-4111-8111-111111111111',
    '[{"zone_id":"22222222-2222-4222-8222-222222222222","score":14,"dc":12,"cells":[40]}]', false, null, null, null, null, null
  ) $$, 'a search keeps marks too'
);
select is(pg_temp.mark(), '14:{40}', 'and the place with them');

-- Players and the game master cannot read it from the browser.
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select notice_dc from public.tokens $$, '42501', null, 'a player cannot read the difficulty');
select throws_ok(
  $$ update public.tokens set notice_dc = 5 $$, '42501', null, 'nor write it'
);
select throws_ok(
  $$ select public.board_apply_notice_dc((select board from made), 1, '22222222-2222-4222-8222-222222222222', 5) $$,
  '42501', null, 'nor call the function'
);
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select notice_dc from public.tokens $$, '42501', null, 'the game master cannot read it from the browser either');
select throws_ok($$ update public.tokens set notice_dc = 5 $$, '42501', null, 'nor write it');
reset role;

select * from finish();
rollback;
