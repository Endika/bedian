begin;
select plan(65);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- alice is the gm; bob and carol sit; dan is nobody there
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Bran","notes":"secret"}'),
  ('c1000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Mula"}'),
  ('c1000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Halcón"}'),
  ('c1000000-0000-0000-0000-000000000004', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'other-rules', 1, '{"name":"Foráneo"}'),
  ('c1000000-0000-0000-0000-000000000005', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'srd-5.2', 1, '{"name":"Cira"}'),
  ('c1000000-0000-0000-0000-000000000006', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Robo"}'),
  ('c1000000-0000-0000-0000-000000000007', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Eco"}'),
  ('c1000000-0000-0000-0000-000000000008', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"De Dan"}');

select ok(not has_function_privilege('anon', 'public.assign_seat_character(uuid, uuid)', 'execute'), 'anon cannot cast');
select ok(not has_function_privilege('anon', 'public.unassign_seat_character(uuid, uuid)', 'execute'), 'anon cannot uncast');
select ok(not has_function_privilege('anon', 'public.set_principal_character(uuid, uuid)', 'execute'), 'anon cannot set the principal');
select ok(not has_function_privilege('anon', 'public.list_castable_characters(uuid)', 'execute'), 'anon cannot list the candidates');
select ok(has_function_privilege('authenticated', 'public.list_castable_characters(uuid)', 'execute'), 'a signed-in person can ask');
select ok(not exists (select 1 from pg_proc where proname = 'set_seat_character'), 'the person in a seat has no function to pick');
select is(
  (select array_agg(privilege_type::text order by privilege_type) from information_schema.table_privileges where table_schema = 'public' and table_name = 'seat_characters' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated only selects the assignments'
);
select is(
  (select count(*)::int from information_schema.table_privileges where table_schema = 'public' and table_name = 'seat_characters' and grantee in ('anon', 'public')),
  0,
  'anon holds no grant on the assignments'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.seat1', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat2', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat3', public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai')::text, true);
select set_config('t.seat4', public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai')::text, true);
select set_config('t.seat5', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.tok1', public.create_invite(current_setting('t.seat1')::uuid), true) is not null;
select set_config('t.tok2', public.create_invite(current_setting('t.seat2')::uuid), true) is not null;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok1'));
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok2'));

-- the gm lists names of the sheets of the people seated, and nothing else
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.characters where owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 0, 'the gm cannot read bob''s sheets directly');
select results_eq(
  $$ select s.position, c.character_id, c.character_name from public.list_castable_characters('a0000000-0000-0000-0000-000000000001') c join public.campaign_seats s on s.id = c.seat_id order by s.position, c.character_name $$,
  $$ values
    (1, 'c1000000-0000-0000-0000-000000000001'::uuid, 'Bran'),
    (1, 'c1000000-0000-0000-0000-000000000003'::uuid, 'Halcón'),
    (1, 'c1000000-0000-0000-0000-000000000002'::uuid, 'Mula'),
    (2, 'c1000000-0000-0000-0000-000000000005'::uuid, 'Cira'),
    (3, 'c1000000-0000-0000-0000-000000000007'::uuid, 'Eco'),
    (3, 'c1000000-0000-0000-0000-000000000006'::uuid, 'Robo'),
    (4, 'c1000000-0000-0000-0000-000000000007'::uuid, 'Eco'),
    (4, 'c1000000-0000-0000-0000-000000000006'::uuid, 'Robo') $$,
  'the people seated offer their sheets of the ruleset, an AI seat the gm''s, a free seat nothing'
);
select is(
  (select count(*)::int from public.list_castable_characters('a0000000-0000-0000-0000-000000000001') c where to_jsonb(c)::text like '%secret%' or to_jsonb(c)::text like '%De Dan%'),
  0,
  'no note of a sheet and no sheet of a stranger'
);

-- the gm casts
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat5')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'a free seat has nobody whose sheets to cast');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000005') $$, '42501', null, 'another person''s sheet is refused');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000006') $$, '42501', null, 'the gm''s own sheet is refused for a person''s seat');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000004') $$, '22023', null, 'a sheet of another ruleset is refused');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, gen_random_uuid()) $$, '42501', null, 'a sheet that does not exist is refused');
select throws_ok($$ select public.assign_seat_character(gen_random_uuid(), 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'a seat that does not exist is refused');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat3')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'a person''s sheet is refused for an AI seat');
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'the gm casts bob''s first sheet');
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, 'and a second');
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, 'casting one twice changes nothing');
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat3')::uuid, 'c1000000-0000-0000-0000-000000000006') $$, 'the gm casts an AI seat with their own sheet');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat4')::uuid, 'c1000000-0000-0000-0000-000000000006') $$, '22023', null, 'a sheet plays in one seat of the table at most');
select results_eq(
  $$ select character_id, principal from public.seat_characters where seat_id = current_setting('t.seat1')::uuid order by principal desc, character_id $$,
  $$ values ('c1000000-0000-0000-0000-000000000001'::uuid, true), ('c1000000-0000-0000-0000-000000000002'::uuid, false) $$,
  'the first sheet cast is the principal and only one is'
);
select results_eq(
  $$ select characters from public.list_seats('a0000000-0000-0000-0000-000000000001') where position = 1 $$,
  $$ values ('[{"id":"c1000000-0000-0000-0000-000000000001","name":"Bran","principal":true},{"id":"c1000000-0000-0000-0000-000000000002","name":"Mula","principal":false}]'::jsonb) $$,
  'the table lists them with the principal first'
);

-- the web that reads one character per seat keeps working
select results_eq(
  $$ select character_id, character_name from public.list_seats('a0000000-0000-0000-0000-000000000001') where position in (1, 2) order by position $$,
  $$ values ('c1000000-0000-0000-0000-000000000001'::uuid, 'Bran'), (null::uuid, null::text) $$,
  'list_seats still says the principal in character_id and character_name'
);

-- principal
select throws_ok($$ select public.set_principal_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000003') $$, '22023', null, 'a sheet that is not cast cannot be the principal');
select lives_ok($$ select public.set_principal_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, 'the gm names another principal');
select results_eq(
  $$ select character_id from public.seat_characters where seat_id = current_setting('t.seat1')::uuid and principal $$,
  $$ values ('c1000000-0000-0000-0000-000000000002'::uuid) $$,
  'and it is the only one'
);
select is(
  (select (characters -> 0 ->> 'name') from public.list_seats('a0000000-0000-0000-0000-000000000001') where position = 1),
  'Mula',
  'who is now listed first'
);
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000003') $$, 'a third sheet is cast');
select lives_ok($$ select public.unassign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'a spare is taken out');
select is(
  (select principal from public.seat_characters where seat_id = current_setting('t.seat1')::uuid and character_id = 'c1000000-0000-0000-0000-000000000002'),
  true,
  'and the principal stays'
);
select lives_ok($$ select public.unassign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, 'the principal is taken out');
select is(
  (select principal from public.seat_characters where seat_id = current_setting('t.seat1')::uuid and character_id = 'c1000000-0000-0000-0000-000000000003'),
  true,
  'the one left becomes the principal'
);
select lives_ok($$ select public.unassign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'taking out a sheet that is not cast is harmless');
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'a sheet taken out can be cast again');
select is(
  (select principal from public.seat_characters where seat_id = current_setting('t.seat1')::uuid and character_id = 'c1000000-0000-0000-0000-000000000001'),
  false,
  'as a spare when there is a principal already'
);
select throws_ok(
  $$ insert into public.seat_characters (seat_id, character_id, principal) values (current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002', true) $$,
  '42501', null, 'no direct insert, not even for the gm'
);
reset role;
select throws_ok(
  $$ insert into public.seat_characters (seat_id, character_id, principal) values (current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002', true) $$,
  '23505', null, 'two principals are impossible even for the owner of the table'
);
set local role authenticated;

-- a companion of the AI is cast as the principal of a free AI seat, one with nobody cast
select is(
  public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-0000000000a1', 1, '{"name":"Pipo"}')::text,
  current_setting('t.seat4'),
  'the companion takes the AI seat with nobody cast'
);
select is(
  (select principal from public.seat_characters where seat_id = current_setting('t.seat4')::uuid and character_id = 'c1000000-0000-0000-0000-0000000000a1'),
  true,
  'as its principal'
);
select is(
  (select count(*)::int from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001' and controller = 'ai'),
  2,
  'no seat is made while one is free, and the one cast by the gm is not'
);

-- people at the table read, and nobody else writes
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*)::int from public.seat_characters), 4, 'a member reads the assignments of the table');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, '42501', null, 'the person in the seat cannot cast');
select throws_ok($$ select public.unassign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor uncast');
select throws_ok($$ select public.set_principal_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor set the principal');
select throws_ok($$ select * from public.list_castable_characters('a0000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor list the candidates');
select throws_ok($$ delete from public.seat_characters $$, '42501', null, 'nor delete directly');
select is(
  (select jsonb_array_length(characters) from public.export_seats()),
  2,
  'his export holds the characters cast in his seat'
);
select is(
  (select character_id from public.export_seats()),
  'c1000000-0000-0000-0000-000000000003'::uuid,
  'and the principal in character_id for the web that reads one'
);
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat2')::uuid, 'c1000000-0000-0000-0000-000000000005') $$, '42501', null, 'carol cannot cast either');
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.seat_characters), 0, 'a stranger reads no assignment');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000008') $$, '42501', null, 'a stranger cannot cast');
select throws_ok($$ select * from public.list_castable_characters('a0000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor list the candidates');
set local role anon;
select throws_ok($$ select * from public.seat_characters $$, '42501', null, 'anon cannot read them');
reset role;

-- leaving, being released and a deleted account clear the cast, never the sheet
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select public.leave_seat(current_setting('t.seat1')::uuid);
reset role;
select is((select count(*)::int from public.seat_characters where seat_id = current_setting('t.seat1')::uuid), 0, 'leaving clears the cast');
select is((select count(*)::int from public.characters where owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 4, 'and the sheets stay bob''s');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select public.assign_seat_character(current_setting('t.seat2')::uuid, 'c1000000-0000-0000-0000-000000000005');
select public.release_seat(current_setting('t.seat2')::uuid);
reset role;
select is((select count(*)::int from public.seat_characters where seat_id = current_setting('t.seat2')::uuid), 0, 'a released seat has no cast');
select is((select count(*)::int from public.characters where owner_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 1, 'and the sheet stays carol''s');

update public.campaign_seats set user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' where id = current_setting('t.seat1')::uuid;
insert into public.seat_characters (seat_id, character_id, principal)
  values (current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001', true);
update public.campaign_seats set user_id = null where id = current_setting('t.seat1')::uuid;
select is((select count(*)::int from public.seat_characters where seat_id = current_setting('t.seat1')::uuid), 0, 'a seat that loses its person, as when an account goes, loses the cast');
select is((select count(*)::int from public.characters where id = 'c1000000-0000-0000-0000-000000000001'), 1, 'and keeps the sheet');

-- a deleted sheet leaves the cast; a removed seat takes its cast with it
select lives_ok($$ delete from public.characters where id = 'c1000000-0000-0000-0000-000000000006' $$, 'the owner deletes a sheet that is cast');
select is((select count(*)::int from public.seat_characters where seat_id = current_setting('t.seat3')::uuid), 0, 'and it is no longer cast');
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select public.assign_seat_character(current_setting('t.seat4')::uuid, 'c1000000-0000-0000-0000-000000000007');
select public.remove_seat(current_setting('t.seat4')::uuid);
reset role;
select is((select count(*)::int from public.seat_characters where seat_id = current_setting('t.seat4')::uuid), 0, 'a removed seat takes its cast with it');

select * from finish();
rollback;
