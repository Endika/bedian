begin;
select plan(21);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- alice is the gm; bob and carol sit; dan is nobody there
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Bran"}'),
  ('c1000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Mula"}'),
  ('c1000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'other-rules', 1, '{"name":"Foráneo"}'),
  ('c1000000-0000-0000-0000-000000000004', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'srd-5.2', 1, '{"name":"Cira"}'),
  ('c1000000-0000-0000-0000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Robo"}');

select ok(has_function_privilege('authenticated', 'public.pick_seat_character(uuid, uuid)', 'execute'), 'a signed-in person can pick');
select ok(not has_function_privilege('anon', 'public.pick_seat_character(uuid, uuid)', 'execute'), 'anon cannot pick');
select ok(not has_function_privilege('authenticated', 'public.cast_seat_character(public.campaign_seats, uuid, uuid)', 'execute'), 'the shared casting is not callable');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.seat1', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat2', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat3', public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai')::text, true);
select set_config('t.seat4', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.tok1', public.create_invite(current_setting('t.seat1')::uuid), true);
select set_config('t.tok2', public.create_invite(current_setting('t.seat2')::uuid), true);
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok1'));
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok2'));

-- another player's seat, or none, is not theirs to pick for
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000004') $$, '42501', null, 'carol cannot pick for bob''s seat, not even with her own sheet');
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat2')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'carol cannot pick bob''s sheet for her own seat');
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat4')::uuid, 'c1000000-0000-0000-0000-000000000004') $$, '42501', null, 'nor a free seat');
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat3')::uuid, 'c1000000-0000-0000-0000-000000000004') $$, '42501', null, 'nor an AI seat');
select throws_ok($$ select public.pick_seat_character(gen_random_uuid(), 'c1000000-0000-0000-0000-000000000004') $$, '42501', null, 'nor one that does not exist');
select throws_ok($$ select public.pick_seat_character(null, null) $$, '42501', null, 'nor nothing');
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat2')::uuid, gen_random_uuid()) $$, '42501', null, 'a sheet that does not exist is nobody''s');

-- the person in the seat picks one of their own
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000004') $$, '42501', null, 'bob cannot pick carol''s sheet');
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000003') $$, '22023', null, 'nor one of another ruleset');
select lives_ok($$ select public.pick_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'bob picks his own sheet');
select results_eq(
  $$ select character_id, principal from public.seat_characters where seat_id = current_setting('t.seat1')::uuid $$,
  $$ values ('c1000000-0000-0000-0000-000000000001'::uuid, true) $$,
  'and it is the principal of his seat'
);
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, '22023', null, 'with a character already cast the seat is the gm''s to change');

-- a sheet plays in one seat only
reset role;
update public.characters set owner_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc' where id = 'c1000000-0000-0000-0000-000000000002';
insert into public.seat_characters (seat_id, character_id, principal)
  values (current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002', false);
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok($$ select public.pick_seat_character(current_setting('t.seat2')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, '22023', null, 'a sheet already cast in another seat is refused');

-- the gm keeps casting, and changing what a player picked
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.unassign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'the gm takes the picked character out');
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat2')::uuid, 'c1000000-0000-0000-0000-000000000004') $$, 'and casts carol''s sheet in her seat');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat2')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'but not bob''s there');
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat3')::uuid, 'c1000000-0000-0000-0000-000000000005') $$, 'an AI seat takes the gm''s own sheet as before');
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, '42501', null, 'a player still cannot use the gm''s function');

select * from finish();
rollback;
