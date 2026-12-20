begin;
select plan(37);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'cris@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dana@example.com');

-- alice owns two tables, with bob and cris at the first; dana belongs to none
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice 1', 'srd-5.2', 'campaign'),
  ('a0000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice 2', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Brunilda"}'),
  ('c1000000-0000-4000-8000-000000000002', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'srd-5.2', 1, '{"name":"Cora"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.seat1', public.add_seat('a0000000-0000-4000-8000-000000000001', 'player')::text, true);
select set_config('t.seat2', public.add_seat('a0000000-0000-4000-8000-000000000001', 'player')::text, true);
select set_config('t.seat3', public.add_seat('a0000000-0000-4000-8000-000000000001', 'player')::text, true);
select set_config('t.tok1', public.create_invite(current_setting('t.seat1')::uuid), true) is not null;
select set_config('t.tok2', public.create_invite(current_setting('t.seat2')::uuid), true) is not null;
select public.create_invite(current_setting('t.seat3')::uuid) is not null;
select set_config('t.seat4', public.add_seat('a0000000-0000-4000-8000-000000000002', 'player')::text, true);
select public.create_invite(current_setting('t.seat4')::uuid) is not null;

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok1'));
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok2'));

reset role;
-- the casting and the board: bob and cris are cast and have a token each, and the gm has a monster
insert into public.seat_characters (seat_id, character_id, principal) values
  (current_setting('t.seat1')::uuid, 'c1000000-0000-4000-8000-000000000001', true),
  (current_setting('t.seat2')::uuid, 'c1000000-0000-4000-8000-000000000002', true);
create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-4000-8000-000000000001', 'Sala', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null,
  '[{"id":"c2000000-0000-4000-8000-000000000001","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","character_id":"c1000000-0000-4000-8000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Brunilda","speed_feet":25,"light":null,"visible_to_party":true,"hidden":false},
    {"id":"c2000000-0000-4000-8000-000000000002","side":"party","owner_id":"cccccccc-cccc-cccc-cccc-cccccccccccc","character_id":"c1000000-0000-4000-8000-000000000002","x":2,"y":1,"size":1,"category":"medium","label":"Cora","speed_feet":25,"light":null,"visible_to_party":true,"hidden":false},
    {"id":"c2000000-0000-4000-8000-000000000003","side":"foe","owner_id":null,"character_id":null,"x":3,"y":1,"size":1,"category":"medium","label":"Ogro","speed_feet":25,"light":null,"visible_to_party":false,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

select ok(has_function_privilege('authenticated', 'public.delete_campaign(uuid)', 'execute'), 'a signed in person can ask to delete');
select ok(not has_function_privilege('anon', 'public.delete_campaign(uuid)', 'execute'), 'anon cannot');
select ok(has_function_privilege('authenticated', 'public.leave_campaign(uuid)', 'execute'), 'a signed in person can ask to leave');
select ok(not has_function_privilege('anon', 'public.leave_campaign(uuid)', 'execute'), 'anon cannot');

-- leaving
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok($$ select public.leave_campaign('a0000000-0000-4000-8000-000000000001') $$, '42501', null, 'someone who is not at the table cannot leave it');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select public.leave_campaign('a0000000-0000-4000-8000-000000000001') $$, '42501', null, 'the one who made the table cannot leave it');
select is(public.is_campaign_gm('a0000000-0000-4000-8000-000000000001'), true, 'and is still its gm');
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select public.leave_campaign('a0000000-0000-4000-8000-000000000003') $$, '42501', null, 'a table that does not exist cannot be left');
select throws_ok($$ select public.leave_campaign(null) $$, '42501', null, 'no table cannot either');
select lives_ok($$ select public.leave_campaign('a0000000-0000-4000-8000-000000000001') $$, 'a player leaves');
select is((select count(*)::int from public.my_campaign_ids() where my_campaign_ids = 'a0000000-0000-4000-8000-000000000001'), 0, 'the table is no longer theirs');
select throws_ok($$ select public.leave_campaign('a0000000-0000-4000-8000-000000000001') $$, '42501', null, 'and cannot leave twice');

reset role;
select is((select user_id from public.campaign_seats where id = current_setting('t.seat1')::uuid), null::uuid, 'their seat is free');
select is((select count(*)::int from public.seat_characters where seat_id = current_setting('t.seat1')::uuid), 0, 'with nobody cast');
select is((select count(*)::int from public.characters where id = 'c1000000-0000-4000-8000-000000000001' and owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 1, 'their character is still theirs');
select is((select owner_id from public.tokens where id = 'c2000000-0000-4000-8000-000000000001'), null::uuid, 'their token stays on the board, now moved by the gm only');
select is((select character_id from public.tokens where id = 'c2000000-0000-4000-8000-000000000001'), 'c1000000-0000-4000-8000-000000000001'::uuid, 'still the token of that character');
select is((select owner_id from public.tokens where id = 'c2000000-0000-4000-8000-000000000002'), 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'the token of someone else keeps its owner');
select is((select user_id from public.campaign_seats where id = current_setting('t.seat2')::uuid), 'cccccccc-cccc-cccc-cccc-cccccccccccc'::uuid, 'and so does their seat');
select is((select count(*)::int from public.campaign_members where campaign_id = 'a0000000-0000-4000-8000-000000000001'), 2, 'the gm and the other player remain');

-- the seat can be invited again, and the same person takes it with the new invitation
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.again', public.create_invite(current_setting('t.seat1')::uuid), true) is not null;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select public.accept_invite(current_setting('t.tok1')) $$, '22023', null, 'the old invitation does not bring them back');
select lives_ok($$ select public.accept_invite(current_setting('t.again')) $$, 'a new one does');

-- the gm releasing a seat takes the tokens of whoever sat there the same way
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.release_seat(current_setting('t.seat2')::uuid) $$, 'the gm releases the seat of cris');
reset role;
select is((select owner_id from public.tokens where id = 'c2000000-0000-4000-8000-000000000002'), null::uuid, 'and the token of cris has no owner either');
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';

-- deleting
select throws_ok($$ select public.delete_campaign('a0000000-0000-4000-8000-000000000001') $$, '42501', null, 'a player cannot delete the table');
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok($$ select public.delete_campaign('a0000000-0000-4000-8000-000000000001') $$, '42501', null, 'a stranger cannot either');
select throws_ok($$ select public.delete_campaign('a0000000-0000-4000-8000-000000000009') $$, '42501', null, 'nor one that does not exist');
select throws_ok($$ select public.delete_campaign(null) $$, '42501', null, 'nor none');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.delete_campaign('a0000000-0000-4000-8000-000000000001') $$, 'the one who made the table deletes it');

reset role;
select is(
  (select count(*)::int from public.campaigns where id = 'a0000000-0000-4000-8000-000000000001')
    + (select count(*)::int from public.campaign_members where campaign_id = 'a0000000-0000-4000-8000-000000000001')
    + (select count(*)::int from public.campaign_seats where campaign_id = 'a0000000-0000-4000-8000-000000000001')
    + (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-4000-8000-000000000001')
    + (select count(*)::int from public.tokens where id::text like 'c2000000%'),
  0,
  'the table, its members, seats, boards and tokens are gone'
);
select is((select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat3')::uuid), 0, 'so are its invitations');
select is((select count(*)::int from public.seat_characters where seat_id in (current_setting('t.seat1')::uuid, current_setting('t.seat2')::uuid)), 0, 'and its casting');
select is(
  (select count(*)::int from public.characters where owner_id in ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cccccccc-cccc-cccc-cccc-cccccccccccc')),
  2,
  'the characters of the players stay'
);
select is((select count(*)::int from public.campaigns where id = 'a0000000-0000-4000-8000-000000000002'), 1, 'another table of the same person stays');
select is((select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat4')::uuid), 1, 'with its invitations');

-- a member with no seat (it was removed under them) can still leave
insert into public.campaign_members (campaign_id, user_id, role)
values ('a0000000-0000-4000-8000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select lives_ok($$ select public.leave_campaign('a0000000-0000-4000-8000-000000000002') $$, 'a member with no seat leaves');
select is((select count(*)::int from public.my_campaign_ids()), 0, 'and has no table left');

select * from finish();
rollback;
