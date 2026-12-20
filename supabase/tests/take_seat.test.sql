begin;
select plan(33);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice is the gm of her table and bob a player there; erin is the gm of another table
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Alba"}'),
  ('c1000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'other-rules', 1, '{"name":"Foránea"}');

select ok(has_function_privilege('authenticated', 'public.take_seat(uuid)', 'execute'), 'a signed-in person can ask');
select ok(not has_function_privilege('anon', 'public.take_seat(uuid)', 'execute'), 'anon cannot sit');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.seat1', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat2', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat3', public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai')::text, true);
select set_config('t.seat4', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.tok1', public.create_invite(current_setting('t.seat1')::uuid), true) is not null;
select set_config('t.tok2', public.create_invite(current_setting('t.seat2')::uuid), true) is not null;
select set_config('t.tok4', public.create_invite(current_setting('t.seat4')::uuid), true) is not null;

-- the gm of the table has to be someone who can sit
select throws_ok($$ select public.take_seat(current_setting('t.seat3')::uuid) $$, '22023', null, 'an AI seat refuses the gm');
select throws_ok($$ select public.take_seat(gen_random_uuid()) $$, '42501', null, 'a seat that does not exist refuses');
select throws_ok($$ select public.take_seat(null) $$, '42501', null, 'no seat refuses');

-- the gm sits and the table has them in the seat
select lives_ok($$ select public.take_seat(current_setting('t.seat1')::uuid) $$, 'the gm takes a free person seat');
select is((select user_id from public.campaign_seats where id = current_setting('t.seat1')::uuid), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'and sits there');
select is((select role from public.campaign_members where campaign_id = 'a0000000-0000-0000-0000-000000000001' and user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'gm', 'and stays the gm');
select is((select is_me from public.list_seats('a0000000-0000-0000-0000-000000000001') where position = 1), true, 'the list says it is them');
reset role;
select is((select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat1')::uuid), 0, 'the open invitation of the seat is gone');
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

-- one person seat at most
select throws_ok($$ select public.take_seat(current_setting('t.seat2')::uuid) $$, '22023', null, 'the gm holds one person seat only');
select throws_ok($$ select public.take_seat(current_setting('t.seat1')::uuid) $$, '22023', null, 'and not the same one twice');

-- the characters the gm may cast are their own, from the ruleset of the table
select results_eq(
  $$ select c.seat_id, c.character_name from public.list_castable_characters('a0000000-0000-0000-0000-000000000001') c where c.seat_id <> current_setting('t.seat3')::uuid $$,
  $$ values (current_setting('t.seat1')::uuid, 'Alba') $$,
  'the gm''s own sheet is offered for the seat they sit in'
);
select lives_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'and they cast it');
select throws_ok($$ select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, '22023', null, 'but not one of another ruleset');

-- the gm leaves and runs the table still; the cast goes with them
select lives_ok($$ select public.leave_seat(current_setting('t.seat1')::uuid) $$, 'the gm leaves the seat');
select is((select user_id from public.campaign_seats where id = current_setting('t.seat1')::uuid), null::uuid, 'the seat is free');
select is((select count(*)::int from public.seat_characters where seat_id = current_setting('t.seat1')::uuid), 0, 'with nobody cast');
select is(public.is_campaign_gm('a0000000-0000-0000-0000-000000000001'), true, 'and is still the gm');
select is((select count(*)::int from public.list_castable_characters('a0000000-0000-0000-0000-000000000001') where seat_id = current_setting('t.seat1')::uuid), 0, 'a free seat offers no sheets again');
select lives_ok($$ select public.take_seat(current_setting('t.seat1')::uuid) $$, 'they can sit again');

-- a seat somebody holds is not taken
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok4'));
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.leave_seat(current_setting('t.seat1')::uuid) $$, 'the gm leaves once more');
select throws_ok($$ select public.take_seat(current_setting('t.seat4')::uuid) $$, '22023', null, 'an occupied seat refuses the gm');

-- a used invitation stays on its seat when the gm sits there: only the open ones go
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select lives_ok($$ select public.leave_seat(current_setting('t.seat4')::uuid) $$, 'bob leaves the seat his invitation filled');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.take_seat(current_setting('t.seat4')::uuid) $$, 'the gm sits there');
reset role;
select is((select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat4')::uuid and used_at is not null), 1, 'and the used invitation of that seat is kept');
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.leave_seat(current_setting('t.seat4')::uuid) $$, 'and leaves it again');

-- the gm opening an invitation of their own table is told, and the invitation is not spent
select throws_ok($$ select public.accept_invite(current_setting('t.tok2')) $$, 'BD001', 'own_campaign', 'the gm opening their own invitation is told so');
select throws_ok($$ select public.accept_invite('nope') $$, '22023', 'invalid invitation', 'a made-up token still gives the usual answer');

-- not the gm
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select public.take_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'a player cannot use it');
set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select throws_ok($$ select public.take_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'the gm of another table cannot use it');

reset role;
select is((select count(*)::int from public.campaign_invites i join public.campaign_seats s on s.id = i.seat_id where s.campaign_id = 'a0000000-0000-0000-0000-000000000001' and i.used_at is not null), 1, 'only bob''s acceptance spent an invitation');
select is((select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat2')::uuid and used_at is null), 1, 'and the gm''s refusal left theirs open');

select * from finish();
rollback;
