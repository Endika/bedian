begin;
select plan(18);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com');

-- alice runs the table and bob plays; carol runs another
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa de Alice', 'srd-5.2', 'campaign'),
  ('a0000000-0000-0000-0000-000000000002', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Mesa de Carol', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Bran","hitPoints":{"current":0,"temporary":3}}'),
  ('c1000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Mula","hitPoints":{"current":1,"temporary":0}}'),
  ('c1000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Sin PG"}'),
  ('c1000000-0000-0000-0000-000000000004', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"En casa","hitPoints":{"current":0,"temporary":0}}');

insert into public.campaign_seats (id, campaign_id, controller, position, user_id) values
  ('51000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'player', 1, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('51000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', true),
  ('51000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', false),
  ('51000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', false);

insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden, character_id, conditions) values
  ('f0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001', 'party', 1, 1, 1, true, false, 'c1000000-0000-0000-0000-000000000001', '{}'),
  ('f0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-000000000002', 'party', 1, 1, 1, true, false, 'c1000000-0000-0000-0000-000000000001', '{unconscious}');

create function pg_temp.fallen() returns text language sql as $$
  select coalesce(string_agg(one ->> 'name', ','), '')
    from public.list_seats('a0000000-0000-0000-0000-000000000001') s, jsonb_array_elements(s.characters) one
   where (one ->> 'fallen')::boolean
$$;
create function pg_temp.heal(p_character text, p_hit_points int) returns text language sql as $$
  select format('select public.heal_seat_character(%L, %L, %L)', '51000000-0000-0000-0000-000000000001', p_character, p_hit_points)
$$;

select ok(not has_function_privilege('authenticated', 'public.arrives_fallen(uuid, uuid)', 'execute'), 'nobody asks about a character directly');
select ok(not has_function_privilege('anon', 'public.heal_seat_character(uuid, uuid, int)', 'execute'), 'anon heals nobody');

set local role authenticated;

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(pg_temp.fallen(), '', 'a player is not told');
select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000001', 20), '42501', null, 'nor heals, even their own character');

set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000001', 20), '42501', null, 'the game master of another table does not either');

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(pg_temp.fallen(), 'Bran', 'the game master is told who came with none left, though it lies on a board of another campaign');

reset role;
update public.tokens set conditions = '{prone,unconscious}' where id = 'f0000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(pg_temp.fallen(), '', 'but not of who fell at this table');
select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000001', 20), '22023', null, 'who is not healed from here');
reset role;
update public.tokens set conditions = '{}', death_failures = 1 where id = 'f0000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(pg_temp.fallen(), '', 'nor of who is failing its death saves');
reset role;
update public.tokens set death_failures = 0, stable = true where id = 'f0000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(pg_temp.fallen(), '', 'nor of who is stable');
reset role;
update public.tokens set stable = false where id = 'f0000000-0000-0000-0000-000000000001';
set local role authenticated;

select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000001', 0), '22023', null, 'healing gives some hit points');
select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000001', null), '22023', null, 'a number of them');
select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000002', 20), '22023', null, 'who has some left is not healed');
select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000003', 20), '22023', null, 'nor a sheet with no hit points on it');
select throws_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000004', 20), '22023', null, 'nor a character that plays no seat');

select lives_ok(pg_temp.heal('c1000000-0000-0000-0000-000000000001', 20), 'the game master heals who came fallen');
select is(pg_temp.fallen(), '', 'and is told no more');
reset role;
select is(
  (select data -> 'hitPoints' from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  '{"current":20,"temporary":3}'::jsonb,
  'the sheet keeps the rest as it was'
);

select * from finish();
rollback;
