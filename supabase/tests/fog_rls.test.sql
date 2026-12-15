begin;
select plan(46);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bob''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0b000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';
insert into public.board_secrets (board_id, data) values
  ('0a000000-0000-0000-0000-000000000001', '{"edges":"YA==","zones":[],"tokens":[]}');

-- On A1: a party token, a foe the party sees, a foe it does not, a neutral it does not, a hidden ambient piece.
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden) values
  ('f0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001', 'party', 1, 1, 1, false, false),
  ('f0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-000000000001', 'foe', 2, 1, 1, true, false),
  ('f0000000-0000-0000-0000-000000000003', '0a000000-0000-0000-0000-000000000001', 'foe', 3, 1, 1, false, false),
  ('f0000000-0000-0000-0000-000000000004', '0a000000-0000-0000-0000-000000000001', 'neutral', 4, 1, 1, false, false),
  ('f0000000-0000-0000-0000-000000000005', '0a000000-0000-0000-0000-000000000001', 'ambient', 5, 1, 1, false, true);

insert into public.fog (board_id, group_key, explored) values
  ('0a000000-0000-0000-0000-000000000001', 'party', 'AQ=='),
  ('0a000000-0000-0000-0000-000000000001', 'rogues', 'Ag=='),
  ('0b000000-0000-0000-0000-000000000001', 'party', 'Aw==');

create function public.tmp_affected(q text) returns int
language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end;
$$;
grant execute on function public.tmp_affected(text) to authenticated;

select has_table('public', 'fog', 'there is a fog table');
select col_is_pk('public', 'fog', array['board_id', 'group_key'], 'a memory is by board and group');
select is((select count(*)::int from pg_policies where tablename = 'fog'), 1, 'the only policy is the read one');
select is(
  (select array_agg(privilege_type::text) from information_schema.role_table_grants
    where table_name = 'fog' and table_schema = 'public' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated can only select'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_name = 'fog' and table_schema = 'public' and grantee in ('anon', 'public')),
  0,
  'anon and public have no grants'
);
select is(
  (select count(*)::int from information_schema.column_privileges
    where table_name = 'fog' and table_schema = 'public' and grantee = 'authenticated' and privilege_type <> 'SELECT'),
  0,
  'and no column to write'
);
select ok(
  not has_function_privilege('authenticated', 'public.board_apply_sight(uuid, text, uuid[])', 'execute')
    and not has_function_privilege('anon', 'public.board_apply_sight(uuid, text, uuid[])', 'execute'),
  'the sight function is not for people'
);
select ok(
  not has_function_privilege('authenticated', 'public.fog_union(text, text)', 'execute'),
  'nor is the union'
);

-- The union of two memories.
select is(public.fog_union('AQ==', 'Ag=='), 'Aw==', 'the union holds the bits of both');
select is(public.fog_union('Aw==', 'AQ=='), 'Aw==', 'and a memory seen from fewer cells loses nothing');
select is(public.fog_union(null, 'Ag=='), 'Ag==', 'with nothing stored it is what was seen');
select is(public.fog_union('AQ==', 'AAE='), 'AAE=', 'a stored memory of another size gives way');
select is(public.fog_union('/w==', 'AA=='), '/w==', 'seeing nothing keeps everything');

-- Reading.
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select array_agg(explored) from public.fog), array['AQ=='], 'a player reads the memory of the party, of their board only');

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select array_agg(group_key order by group_key) from public.fog), array['party', 'rogues'], 'the game master reads every group of their board');
select is((select count(*)::int from public.fog where board_id = '0b000000-0000-0000-0000-000000000001'), 0, 'and none of another table');

set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.fog), 0, 'someone outside every campaign reads none');

-- Writing: nobody does, the game master included.
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ insert into public.fog (board_id, group_key, explored) values ('0a000000-0000-0000-0000-000000000001', 'new', 'AA==') $$,
  '42501', null, 'a player cannot add a memory'
);
select throws_ok(
  $$ update public.fog set explored = '/w==' where board_id = '0a000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'nor change one'
);
select throws_ok(
  $$ delete from public.fog where board_id = '0a000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'nor delete one'
);
select throws_ok(
  $$ select public.board_apply_sight('0a000000-0000-0000-0000-000000000001', '/w==', '{}') $$,
  '42501', null, 'nor call the sight function'
);

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok(
  $$ insert into public.fog (board_id, group_key, explored) values ('0a000000-0000-0000-0000-000000000001', 'new', 'AA==') $$,
  '42501', null, 'the game master cannot add a memory'
);
select throws_ok(
  $$ update public.fog set explored = 'AA==' where board_id = '0a000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'nor change one'
);
select throws_ok(
  $$ delete from public.fog where board_id = '0a000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'nor delete one'
);

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select count(*) from public.fog $$, '42501', null, 'anonymous cannot read the fog');

reset role;

-- The constraints, whoever writes.
select throws_ok(
  $$ insert into public.fog (board_id, group_key, explored) values ('0a000000-0000-0000-0000-000000000001', 'Bad Key', 'AA==') $$,
  '23514', null, 'a group key is a short slug'
);
select throws_ok(
  $$ insert into public.fog (board_id, group_key, explored) values ('0a000000-0000-0000-0000-000000000001', 'new', 'not base64!') $$,
  '23514', null, 'the memory is base64'
);
select throws_ok(
  $$ insert into public.fog (board_id, group_key, explored) values ('0a000000-0000-0000-0000-000000000001', 'new', repeat('A', 601)) $$,
  '23514', null, 'and it fits a map of 60 by 60'
);
select throws_ok(
  $$ insert into public.fog (board_id, group_key, explored) values (gen_random_uuid(), 'new', 'AA==') $$,
  '23503', null, 'a memory belongs to a board'
);

-- What the server writes after a move or a door.
set local role service_role;

select is(
  (select public.board_apply_move('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 2, 2, s.v,
      'Ag==', array['f0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000004']::uuid[]) - s.v
     from (select version as v from public.boards where id = '0a000000-0000-0000-0000-000000000001') s) > 0,
  true,
  'a move answers a later version'
);
reset role;
select is(
  (select explored from public.fog where board_id = '0a000000-0000-0000-0000-000000000001' and group_key = 'party'),
  'Aw==',
  'and what was seen is added to what was remembered'
);
select is(
  (select explored from public.fog where board_id = '0a000000-0000-0000-0000-000000000001' and group_key = 'rogues'),
  'Ag==',
  'while the memory of another group is left alone'
);
select is(
  (select array_agg(id order by id) from public.tokens where board_id = '0a000000-0000-0000-0000-000000000001' and visible_to_party and side <> 'party'),
  array['f0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000004']::uuid[],
  'the foes and neutrals the party sees are the ones it was told, and the foe that left sight is not'
);
select is(
  (select visible_to_party from public.tokens where id = 'f0000000-0000-0000-0000-000000000005'),
  false,
  'the scenery is not touched'
);
select is(
  (select visible_to_party from public.tokens where id = 'f0000000-0000-0000-0000-000000000001'),
  false,
  'nor the party'
);
select is(
  (select format('%s,%s', x, y) from public.tokens where id = 'f0000000-0000-0000-0000-000000000001'),
  '2,2',
  'and the token moved'
);

set local role service_role;
select is(
  (select public.board_apply_move('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 3, 3, s.v,
      'AA==', null) > s.v
     from (select version as v from public.boards where id = '0a000000-0000-0000-0000-000000000001') s),
  true,
  'a move with nothing seen is accepted'
);
reset role;
select is(
  (select explored from public.fog where board_id = '0a000000-0000-0000-0000-000000000001' and group_key = 'party'),
  'Aw==',
  'it forgets nothing'
);
select is(
  (select count(*)::int from public.tokens where board_id = '0a000000-0000-0000-0000-000000000001' and visible_to_party and side <> 'party'),
  0,
  'and the party sees no foe nor neutral'
);

set local role service_role;
select is(
  (select public.board_apply_door('0a000000-0000-0000-0000-000000000001', s.v, 1,
      '{"edges":"VQ==","zones":[],"tokens":[]}', '{"edges":"YA==","zones":[],"tokens":[]}', 'BA==', array['f0000000-0000-0000-0000-000000000002']::uuid[]) > s.v
     from (select version as v from public.boards where id = '0a000000-0000-0000-0000-000000000001') s),
  true,
  'a door answers a later version'
);
reset role;
select is(
  (select explored from public.fog where board_id = '0a000000-0000-0000-0000-000000000001' and group_key = 'party'),
  'Bw==',
  'and adds to the memory too'
);
select is(
  (select array_agg(id) from public.tokens where board_id = '0a000000-0000-0000-0000-000000000001' and visible_to_party and side <> 'party'),
  array['f0000000-0000-0000-0000-000000000002']::uuid[],
  'and sets who is seen'
);

-- A refused move leaves no trace in the memory.
set local role service_role;
select throws_ok(
  $$ select public.board_apply_move('0a000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 1, 1, 1, '/w==', '{}') $$,
  '40001', null, 'a move from an old version is refused'
);
reset role;
select is(
  (select explored from public.fog where board_id = '0a000000-0000-0000-0000-000000000001' and group_key = 'party'),
  'Bw==',
  'and writes no memory'
);

-- The first move on a board without memory creates it, and the memory goes with the board.
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0b000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.tokens (id, board_id, side, x, y, size) values
  ('f0000000-0000-0000-0000-0000000000b2', '0b000000-0000-0000-0000-000000000002', 'party', 1, 1, 1);
set local role service_role;
select public.board_apply_move('0b000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-0000000000b2', 2, 2,
  (select version from public.boards where id = '0b000000-0000-0000-0000-000000000002'), 'BQ==', '{}');
reset role;
select is(
  (select explored from public.fog where board_id = '0b000000-0000-0000-0000-000000000002' and group_key = 'party'),
  'BQ==',
  'a board without memory gets it from its first move'
);
delete from public.boards where id = '0b000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.fog where board_id = '0b000000-0000-0000-0000-000000000002'), 0, 'and it goes with the board');

select finish();
rollback;
