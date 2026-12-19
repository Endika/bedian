begin;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-0000000000f6', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-0000000000f6', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-0000000000f6', 'a0000000-0000-0000-0000-0000000000f6', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);

update public.campaigns set active_board_id = '0a000000-0000-0000-0000-0000000000f6' where id = 'a0000000-0000-0000-0000-0000000000f6';

-- 1 party; 2 a townsperson the party sees; 3 one it does not; 4 one hidden; 5 scenery; 6 hidden scenery; 7 a foe it sees; 8 a foe it does not.
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden, ambient_script) values
  ('f6000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-0000000000f6', 'party', 1, 1, 1, false, false, null),
  ('f6000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-0000000000f6', 'ambient', 2, 1, 1, true, false, 'guardia'),
  ('f6000000-0000-0000-0000-000000000003', '0a000000-0000-0000-0000-0000000000f6', 'ambient', 3, 1, 1, false, false, 'guardia'),
  ('f6000000-0000-0000-0000-000000000004', '0a000000-0000-0000-0000-0000000000f6', 'ambient', 4, 1, 1, true, true, 'guardia'),
  ('f6000000-0000-0000-0000-000000000005', '0a000000-0000-0000-0000-0000000000f6', 'ambient', 5, 1, 1, false, false, null),
  ('f6000000-0000-0000-0000-000000000006', '0a000000-0000-0000-0000-0000000000f6', 'ambient', 6, 1, 1, false, true, null),
  ('f6000000-0000-0000-0000-000000000007', '0a000000-0000-0000-0000-0000000000f6', 'foe', 7, 1, 1, true, false, null),
  ('f6000000-0000-0000-0000-000000000008', '0a000000-0000-0000-0000-0000000000f6', 'foe', 8, 1, 1, false, false, null);

create function pg_temp.ids() returns int[] language sql as $$
  select coalesce(array_agg(right(id::text, 1)::int order by id), '{}') from public.tokens
  where board_id = '0a000000-0000-0000-0000-0000000000f6'
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(pg_temp.ids(), array[1, 2, 5, 7], 'a player gets the party, the townsperson in sight, the scenery and the foe in sight');

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(pg_temp.ids(), array[1, 2, 3, 4, 5, 6, 7, 8], 'the game master gets every token');
reset role;

-- The sight of the party moves to the townsfolk like to a neutral, and leaves the scenery alone.
select public.board_apply_sight('0a000000-0000-0000-0000-0000000000f6', 'AQ==', array['f6000000-0000-0000-0000-000000000003', 'f6000000-0000-0000-0000-000000000005', 'f6000000-0000-0000-0000-000000000008']::uuid[]);
select is(
  (select array_agg(id::text order by id) from public.tokens where visible_to_party and side = 'ambient' and board_id = '0a000000-0000-0000-0000-0000000000f6'),
  array['f6000000-0000-0000-0000-000000000003'],
  'a townsperson in sight is marked, and the scenery is not'
);
select is(
  (select visible_to_party from public.tokens where id = 'f6000000-0000-0000-0000-000000000002'),
  false,
  'one that left the view is no longer seen'
);
select is(
  (select visible_to_party from public.tokens where id = 'f6000000-0000-0000-0000-000000000004'),
  false,
  'a hidden one is not seen either'
);
select is(
  (select visible_to_party from public.tokens where id = 'f6000000-0000-0000-0000-000000000005'),
  false,
  'the scenery keeps its flag'
);
select is(
  (select array_agg(id::text order by id) from public.tokens where visible_to_party and side = 'foe' and board_id = '0a000000-0000-0000-0000-0000000000f6'),
  array['f6000000-0000-0000-0000-000000000008'],
  'foes are still marked by the same sight'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(pg_temp.ids(), array[1, 3, 5, 8], 'the player now gets the townsperson in sight and not the one that left');
reset role;

-- A townsperson that loses its script is scenery from that very write: shown wherever it stands.
update public.tokens set ambient_script = null where id = 'f6000000-0000-0000-0000-000000000002';
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(pg_temp.ids(), array[1, 2, 3, 5, 8], 'without a script it is scenery and shows');
reset role;

-- A piece of scenery that gains one goes by the sight: unseen it vanishes.
update public.tokens set ambient_script = 'guardia' where id = 'f6000000-0000-0000-0000-000000000005';
select public.board_apply_sight('0a000000-0000-0000-0000-0000000000f6', 'AQ==', array['f6000000-0000-0000-0000-000000000003']::uuid[]);
select is(
  (select visible_to_party from public.tokens where id = 'f6000000-0000-0000-0000-000000000005'),
  false,
  'a piece of scenery with a new script is worked out by sight'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(pg_temp.ids(), array[1, 2, 3], 'and a player no longer gets it');
reset role;

-- Hidden is stronger than sight.
update public.tokens set hidden = true where id = 'f6000000-0000-0000-0000-000000000003';
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(pg_temp.ids(), array[1, 2], 'a townsperson in sight but hidden is not sent');
reset role;

select is(
  (select count(*)::int from public.tokens where visible_to_party and side = 'ambient' and ambient_script is null and board_id = '0a000000-0000-0000-0000-0000000000f6'),
  0,
  'no scenery carries the flag after the writes'
);
select ok(
  not has_function_privilege('authenticated', 'public.board_apply_sight(uuid, text, uuid[])', 'execute'),
  'the sight function stays closed to people'
);

select * from finish();
rollback;
