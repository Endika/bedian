begin;
select plan(42);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('5c000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('5c000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

create temp table made on commit drop as
select
  (public.board_create(
    '5c000000-0000-0000-0000-000000000001', 'Cripta', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":null,"character_id":null,"x":3,"y":3,"size":1,
       "category":"medium","label":"Brisa","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from made)
  where id = '5c000000-0000-0000-0000-000000000001';

create function pg_temp.version() returns int language sql as $$
  select version from public.boards where id = (select board from made)
$$;
create function pg_temp.footprint() returns text language sql as $$
  select coalesce((select max(seq)::text from public.game_events where campaign_id = '5c000000-0000-0000-0000-000000000001'), '-')
    || '/' || coalesce((select sum(version)::text from public.table_notices where campaign_id = '5c000000-0000-0000-0000-000000000001'), '-')
$$;
create function pg_temp.mark(p_zone text, p_token text default '11111111-1111-4111-8111-111111111111')
returns public.board_secret_marks language sql as $$
  select m from public.board_secret_marks m where m.zone_id = p_zone and m.token_id = p_token::uuid
$$;

-- The shape: nobody of the web reads it or writes it, and it is not published.
select ok((select relrowsecurity from pg_class where oid = 'public.board_secret_marks'::regclass), 'the marks have row level security on');
select is((select count(*)::int from pg_policies where tablename = 'board_secret_marks'), 0, 'and no policy');
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'board_secret_marks' and grantee in ('anon', 'authenticated', 'public')),
  0, 'and no grant to anon, authenticated or public'
);
select is(
  (select count(*)::int from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'board_secret_marks' and grantee in ('anon', 'authenticated', 'public')),
  0, 'nor to any column'
);
select is(
  (select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'board_secret_marks'),
  0, 'they are not published to Realtime'
);
select col_is_pk('public', 'board_secret_marks', array['board_id', 'zone_id', 'token_id'], 'a mark is by board, zone and token');
select ok(
  has_function_privilege('service_role', 'public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb)', 'execute')
    and not has_function_privilege('anon', 'public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int, jsonb, jsonb, int, text[], jsonb)', 'execute'),
  'only the server moves and marks'
);

-- Player, game master and anon read and write nothing.
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select * from public.board_secret_marks $$, '42501', null, 'a player cannot read the marks');
select throws_ok(
  $$ insert into public.board_secret_marks (board_id, zone_id, token_id, score, dc) values
       ((select board from made), 'z', '11111111-1111-4111-8111-111111111111', 10, 10) $$,
  '42501', null, 'nor write one'
);
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 2, 1, 1, 'AA==', '{}', '[]') $$,
  '42501', null, 'nor call the function'
);
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select * from public.board_secret_marks $$, '42501', null, 'the game master cannot read them from the browser either');
select throws_ok(
  $$ delete from public.board_secret_marks $$, '42501', null, 'nor delete them'
);
reset role;
set local role anon;
select throws_ok($$ select * from public.board_secret_marks $$, '42501', null, 'anon cannot read them');
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 2, 1, 1, 'AA==', '{}', '[]') $$,
  '42501', null, 'nor call the function'
);
reset role;

-- A move with marks writes them with the move.
select is(
  public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 2, 1, pg_temp.version(), 'AA==', '{}',
    '[{"zone_id":"losa","score":12,"dc":15},{"zone_id":"puerta","score":17,"dc":15}]'),
  pg_temp.version(), 'a move with marks answers the version of the board'
);
select is((select x || ',' || y from public.tokens where id = '11111111-1111-4111-8111-111111111111'), '2,1', 'and moves the token');
select is(((pg_temp.mark('losa')).score, (pg_temp.mark('losa')).dc, (pg_temp.mark('losa')).found)::text, '(12,15,f)', 'a mark that fails is kept, as not found');
select is(((pg_temp.mark('puerta')).score, (pg_temp.mark('puerta')).found)::text, '(17,t)', 'and one that passes, as found');

-- Only a better score replaces a mark.
select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 3, 1, pg_temp.version(), 'AA==', '{}',
  '[{"zone_id":"losa","score":9,"dc":15},{"zone_id":"puerta","score":17,"dc":15}]');
select is((pg_temp.mark('losa')).score, 12, 'a worse score does not replace the mark');
select is((pg_temp.mark('puerta')).score, 17, 'nor an equal one');
select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 4, 1, pg_temp.version(), 'AA==', '{}',
  '[{"zone_id":"losa","score":15,"dc":15}]');
select is(((pg_temp.mark('losa')).score, (pg_temp.mark('losa')).found)::text, '(15,t)', 'a better one does, and the zone is found');
select is((select count(*)::int from public.board_secret_marks where token_id = '22222222-2222-4222-8222-222222222222'), 0, 'the marks are of the token that walked');
select public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 3, 2, pg_temp.version(), 'AA==', '{}',
  '[{"zone_id":"losa","score":3,"dc":15},{"zone_id":"losa","score":7,"dc":15}]');
select is((pg_temp.mark('losa', '22222222-2222-4222-8222-222222222222')).score, 7, 'a zone twice in one move keeps the best of the two');

-- Found or not, a move leaves the same footprint in the board, the notices and the record.
create temp table before_quiet on commit drop as select pg_temp.version() as v, pg_temp.footprint() as f;
select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 5, 1, pg_temp.version(), 'AA==', '{}', '[]');
create temp table quiet on commit drop as select pg_temp.version() - (select v from before_quiet) as dv, pg_temp.footprint() as f;
create temp table before_loud on commit drop as select pg_temp.version() as v, pg_temp.footprint() as f;
select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 6, 1, pg_temp.version(), 'AA==', '{}',
  '[{"zone_id":"tesoro","score":4,"dc":20},{"zone_id":"boveda","score":25,"dc":10}]');
select is(pg_temp.version() - (select v from before_loud), (select dv from quiet), 'with marks the version of the board moves as without them');
select is(pg_temp.footprint(), (select f from quiet), 'and the record and the notices are left as they were');

-- A move that is refused writes nothing.
create temp table before_refused on commit drop as select pg_temp.version() as v, (select count(*) from public.board_secret_marks) as n;
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 7, 1, 1, 'AA==', '{}',
       '[{"zone_id":"nueva","score":30,"dc":10}]') $$,
  '40001', 'the board has changed', 'a move on a version that has changed is refused'
);
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '99999999-9999-4999-8999-999999999999', 7, 1, pg_temp.version(), 'AA==', '{}',
       '[{"zone_id":"nueva","score":30,"dc":10}]') $$,
  'P0002', 'no such token', 'so is one of a token that is not there'
);
select is((select count(*)::int from public.board_secret_marks where zone_id = 'nueva'), 0, 'and neither leaves a mark');
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 7, 1, pg_temp.version(), 'AA==', '{}', '{}') $$,
  '22023', null, 'the marks must be a list'
);

-- The limit of marks is one that no map can reach: 800 are kept, 801 are refused.
select is(
  public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 5, 3, pg_temp.version(), 'AA==', '{}',
    (select jsonb_agg(jsonb_build_object('zone_id', 'tope' || g, 'score', 5, 'dc', 10)) from generate_series(1, 800) g)),
  pg_temp.version(), 'a move with 800 marks, the most a map can give, is made'
);
select is((select count(*)::int from public.board_secret_marks where zone_id like 'tope%'), 800, 'and keeps them all');
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 6, 3, pg_temp.version(), 'AA==', '{}',
       (select jsonb_agg(jsonb_build_object('zone_id', 'exceso' || g, 'score', 5, 'dc', 10)) from generate_series(1, 801) g)) $$,
  '22023', null, 'one with 801 is refused'
);
select is((select x from public.tokens where id = '22222222-2222-4222-8222-222222222222'), 5, 'and does not move the token');

-- Two moves one after the other on the same version: the second finds the board changed and leaves nothing.
create temp table same as select pg_temp.version() as v;
select public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 4, 2, (select v from same), 'AA==', '{}',
  '[{"zone_id":"primera","score":11,"dc":10}]');
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 5, 2, (select v from same), 'AA==', '{}',
       '[{"zone_id":"segunda","score":11,"dc":10}]') $$,
  '40001', 'the board has changed', 'the second of two moves on the same version is refused'
);
select is(
  (select array_agg(zone_id order by zone_id) from public.board_secret_marks where zone_id in ('primera', 'segunda')),
  array['primera'], 'and only the first left its marks'
);

-- In a combat the move spends its feet in the same transaction, and takes the marks with it.
select public.combat_begin(
  '5c000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":15,"controller":"player"}]', '[]'
);
create function pg_temp.combat() returns uuid language sql as $$
  select id from public.combats where campaign_id = '5c000000-0000-0000-0000-000000000001'
$$;
select throws_ok(
  $$ select public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 8, 1, pg_temp.version(), 'AA==', '{}',
       '[{"zone_id":"combate","score":30,"dc":10}]', pg_temp.combat(), 2, 1, 5) $$,
  '55000', 'the turn has moved', 'a move in a combat in a turn that is not the one now is refused'
);
select is((select count(*)::int from public.board_secret_marks where zone_id = 'combate'), 0, 'and leaves no mark');
select is(
  public.board_move_noticing((select board from made), '11111111-1111-4111-8111-111111111111', 8, 1, pg_temp.version(), 'AA==', '{}',
    '[{"zone_id":"combate","score":14,"dc":10}]', pg_temp.combat(), 1, 1, 5),
  pg_temp.version(), 'a move in the turn of the token is made'
);
select is((select moved_feet from public.combatants where token_id = '11111111-1111-4111-8111-111111111111'), 5, 'it spends the feet');
select is((pg_temp.mark('combate')).found, true, 'and writes its marks');

-- The marks go with the token and with the board.
select public.board_move_noticing((select board from made), '22222222-2222-4222-8222-222222222222', 4, 3, pg_temp.version(), 'AA==', '{}',
  '[{"zone_id":"losa","score":8,"dc":15}]');
delete from public.tokens where id = '22222222-2222-4222-8222-222222222222';
select is((select count(*)::int from public.board_secret_marks where token_id = '22222222-2222-4222-8222-222222222222'), 0, 'a token takes its marks with it');
delete from public.boards where id = (select board from made);
select is((select count(*)::int from public.board_secret_marks where board_id = (select board from made)), 0, 'and a board all of them');

select * from finish();
rollback;
