begin;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com');

-- alice runs the table, bob plays, carol is at no table of hers and has a character of her own
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa de Alice', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Bran","hitPoints":{"current":20,"temporary":0}}'),
  ('c1000000-0000-0000-0000-000000000002', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'srd-5.2', 1,
   '{"name":"Cira","hitPoints":{"current":9,"temporary":0}}'),
  ('c1000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Sin PG"}');

insert into public.campaign_seats (id, campaign_id, controller, position, user_id) values
  ('51000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'player', 1, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('51000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', true),
  ('51000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', false);

select ok(not has_function_privilege('anon', 'public.party_character(uuid)', 'execute'), 'anon cannot read a sheet');
select ok(has_function_privilege('authenticated', 'public.party_character(uuid)', 'execute'), 'a signed-in person may ask');
select ok(not has_function_privilege('authenticated', 'public.character_set_hit_points(uuid, int)', 'execute'), 'a person cannot write hit points');
select ok(not has_function_privilege('anon', 'public.character_set_hit_points(uuid, int)', 'execute'), 'anon cannot write hit points');
select ok(has_function_privilege('service_role', 'public.character_set_hit_points(uuid, int)', 'execute'), 'the server can');

set local role authenticated;

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(
  (select data ->> 'name' from public.party_character('c1000000-0000-0000-0000-000000000001')),
  'Bran',
  'the game master reads the sheet of a character cast at its table'
);
select is(
  (select count(*)::int from public.party_character('c1000000-0000-0000-0000-000000000002')),
  0,
  'and not that of a character cast nowhere of theirs'
);
select is(
  (select count(*)::int from public.characters),
  0,
  'the game master still reads no character through the table'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  (select count(*)::int from public.party_character('c1000000-0000-0000-0000-000000000001')),
  0,
  'a player is not the game master, even of their own character, which they read from the table'
);
select is(
  (select count(*)::int from public.characters),
  2,
  'the player reads their own characters through the table'
);

reset role;

select is(public.character_set_hit_points('c1000000-0000-0000-0000-000000000001', 7), true, 'writes what is left');
select is(
  (select data #>> '{hitPoints,current}' from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  '7',
  'on the sheet'
);
select is(
  (select data #>> '{hitPoints,temporary}' from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  '0',
  'and nothing else of it'
);
select is(public.character_set_hit_points('c1000000-0000-0000-0000-000000000003', 7)
  or public.character_set_hit_points('c1000000-0000-0000-0000-0000000000ff', 7), false,
  'a sheet with no hit points, or no sheet at all, is not written');

select * from finish();
rollback;
