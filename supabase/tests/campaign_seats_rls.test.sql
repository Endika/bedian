begin;
select plan(92);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice owns the table and is its gm; dan is a member without a seat; erin owns another table;
-- bob and carol are invited later; frank is nobody (erin is a non-member of alice's table too).
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{}'),
  ('c1000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'other-rules', 1, '{}'),
  ('c1000000-0000-0000-0000-000000000003', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'srd-5.2', 1, '{}');

select ok(has_function_privilege('authenticated', 'public.accept_invite(text)', 'execute'), 'a signed-in person can accept');
select ok(not has_function_privilege('anon', 'public.accept_invite(text)', 'execute'), 'anon cannot accept');
select ok(not has_function_privilege('anon', 'public.add_seat(uuid, text)', 'execute'), 'anon cannot add a seat');
select ok(not has_function_privilege('anon', 'public.create_invite(uuid)', 'execute'), 'anon cannot invite');
select ok(not has_function_privilege('anon', 'public.export_seats()', 'execute'), 'anon cannot export');
select ok(not has_function_privilege('authenticated', 'public.drop_seat_member(uuid, uuid)', 'execute'), 'the helper is not callable');
select is(
  (select array_agg(privilege_type::text order by privilege_type) from information_schema.table_privileges where table_schema = 'public' and table_name = 'campaign_seats' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated only selects seats'
);
select is(
  (select count(*)::int from information_schema.table_privileges where table_schema = 'public' and table_name = 'campaign_invites' and grantee in ('authenticated', 'anon', 'public')),
  0,
  'nobody holds a grant on the invites'
);

-- alice, the gm
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.seat1', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat2', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat3', public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai')::text, true);
select is(
  (select array_agg(position order by position) from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  array[1, 2, 3],
  'positions count up from one'
);
select throws_ok(
  $$ select public.add_seat('a0000000-0000-0000-0000-000000000001', 'robot') $$,
  '23514', null, 'an unknown controller is refused'
);
select throws_ok(
  $$ insert into public.campaign_seats (campaign_id, controller, position) values ('a0000000-0000-0000-0000-000000000001', 'player', 9) $$,
  '42501', null, 'no direct insert, not even for the gm'
);
select throws_ok(
  $$ select * from public.campaign_invites $$,
  '42501', null, 'the invites cannot be selected'
);
select throws_ok(
  $$ select public.create_invite(current_setting('t.seat3')::uuid) $$,
  '22023', null, 'an AI seat takes no invitation'
);
select set_config('t.tok_old', public.create_invite(current_setting('t.seat1')::uuid), true);
select set_config('t.tok1', public.create_invite(current_setting('t.seat1')::uuid), true);
select set_config('t.tok2', public.create_invite(current_setting('t.seat2')::uuid), true);
select is(length(current_setting('t.tok1')), 43, 'a token is 43 base64url characters');
select ok(current_setting('t.tok1') ~ '^[A-Za-z0-9_-]{43}$', 'with no padding and a url-safe alphabet');
reset role;
select is(
  (select count(*)::int from public.campaign_invites i where i.seat_id = current_setting('t.seat1')::uuid),
  1,
  'a new invite replaces the earlier open one'
);
set local role authenticated;
reset role;
select is(
  (select count(*)::int from public.campaign_invites where token_hash = sha256(convert_to(current_setting('t.tok1'), 'UTF8'))),
  1,
  'only the hash of the token is stored'
);
set local role authenticated;
reset role;
select is(
  (select count(*)::int from public.campaign_invites where token_hash = sha256(convert_to(current_setting('t.tok_old'), 'UTF8'))),
  0,
  'the older token is gone'
);
set local role authenticated;

-- the 8-seat cap
select public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai') from generate_series(1, 5);
select throws_ok(
  $$ select public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai') $$,
  '54000', null, 'a ninth seat is refused'
);
select is(
  (select count(*)::int from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  8,
  'eight seats stay'
);

-- gm cannot take a player seat of their own table
select throws_ok(
  $$ select public.accept_invite(current_setting('t.tok2')) $$,
  '22023', 'invalid invitation', 'the gm cannot accept an invitation to their own table'
);
reset role;
select is(
  (select count(*)::int from public.campaign_invites where used_at is not null),
  0,
  'and the refused invitation stays unused'
);
set local role authenticated;

-- others who are not the gm
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok($$ select public.add_seat('a0000000-0000-0000-0000-000000000001', 'player') $$, '42501', null, 'a member without a seat cannot add seats');
select throws_ok($$ select public.remove_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor remove them');
select throws_ok($$ select public.create_invite(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor invite');
select throws_ok($$ select public.release_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor release');
select throws_ok($$ select public.leave_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor leave a seat that is not theirs');
select throws_ok($$ select public.set_seat_character(current_setting('t.seat2')::uuid, null) $$, '42501', null, 'nor set its character');
select is(
  (select count(*)::int from public.campaign_seats),
  8,
  'a member reads the seats of their table'
);

-- a non-member
set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is((select count(*)::int from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'a non-member sees no seats');
select throws_ok($$ select public.add_seat('a0000000-0000-0000-0000-000000000001', 'player') $$, '42501', null, 'a non-member cannot add seats');
select throws_ok($$ select public.remove_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor remove');
select throws_ok($$ select public.create_invite(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor invite');
select throws_ok($$ select public.release_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor release');
select throws_ok($$ select public.leave_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'nor leave');
select throws_ok($$ select public.set_seat_character(current_setting('t.seat2')::uuid, null) $$, '42501', null, 'nor set a character');
select is((select count(*)::int from public.export_seats()), 0, 'a non-member exports no seats');

-- wrong tokens all fail the same way
select throws_ok($$ select public.accept_invite('nope') $$, '22023', 'invalid invitation', 'a made-up token fails');
select throws_ok($$ select public.accept_invite('') $$, '22023', 'invalid invitation', 'an empty token fails');
select throws_ok($$ select public.accept_invite(null) $$, '22023', 'invalid invitation', 'a null token fails');
select throws_ok(
  $$ select public.accept_invite(current_setting('t.tok_old')) $$,
  '22023', 'invalid invitation', 'a replaced token fails'
);

-- bob accepts the first invitation
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  public.accept_invite(current_setting('t.tok1')),
  'a0000000-0000-0000-0000-000000000001'::uuid,
  'accepting returns the campaign id'
);
select is(
  (select user_id from public.campaign_seats where id = current_setting('t.seat1')::uuid),
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid,
  'the seat now holds bob'
);
select is(
  (select role from public.campaign_members where campaign_id = 'a0000000-0000-0000-0000-000000000001' and user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  'player',
  'bob became a player of the table'
);
select throws_ok(
  $$ select public.accept_invite(current_setting('t.tok1')) $$,
  '22023', 'invalid invitation', 'a token works once'
);
select throws_ok(
  $$ select public.accept_invite(current_setting('t.tok2')) $$,
  '22023', 'invalid invitation', 'a person with a seat cannot take a second one'
);
select is(
  (select count(*)::int from public.campaign_seats where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  1,
  'bob still holds one seat'
);

-- bob picks a character
select throws_ok($$ select public.set_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000003') $$, '42501', null, 'someone else''s character is refused');
select throws_ok($$ select public.set_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000002') $$, '22023', null, 'a character of another ruleset is refused');
select throws_ok($$ select public.set_seat_character(current_setting('t.seat1')::uuid, gen_random_uuid()) $$, '42501', null, 'a character that does not exist is refused');
select lives_ok($$ select public.set_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001') $$, 'bob picks his own character');
select is(
  (select character_id from public.campaign_seats where id = current_setting('t.seat1')::uuid),
  'c1000000-0000-0000-0000-000000000001'::uuid,
  'the seat shows it'
);
select throws_ok($$ select public.set_seat_character(current_setting('t.seat2')::uuid, null) $$, '42501', null, 'bob cannot touch a free seat');
select is((select count(*)::int from public.export_seats()), 1, 'bob exports his one seat');
select is(
  (select to_jsonb(s) from public.export_seats() s),
  jsonb_build_object('campaign_id', 'a0000000-0000-0000-0000-000000000001', 'controller', 'player', 'position', 1, 'character_id', 'c1000000-0000-0000-0000-000000000001'),
  'with campaign, controller, position and character only'
);
select throws_ok($$ select public.remove_seat(current_setting('t.seat1')::uuid) $$, '42501', null, 'bob cannot remove his seat');
select throws_ok($$ select public.release_seat(current_setting('t.seat1')::uuid) $$, '42501', null, 'nor release it');

-- expiry: carol
reset role;
update public.campaign_invites set expires_at = now() - interval '1 second'
  where seat_id = current_setting('t.seat2')::uuid;
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok(
  $$ select public.accept_invite(current_setting('t.tok2')) $$,
  '22023', 'invalid invitation', 'an expired token fails'
);
select is((select count(*)::int from public.campaign_members where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 0, 'and does not make carol a member');

-- a fresh invite is good again; carol accepts it
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.tok3', public.create_invite(current_setting('t.seat2')::uuid), true);
select throws_ok($$ select public.create_invite(current_setting('t.seat1')::uuid) $$, '22023', null, 'an occupied seat takes no invitation');
reset role;
select is(
  (select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat2')::uuid),
  1,
  'the expired invite was replaced'
);
set local role authenticated;
reset role;
select is(
  (select expires_at > now() + interval '6 days 23 hours' and expires_at <= now() + interval '7 days' from public.campaign_invites where seat_id = current_setting('t.seat2')::uuid),
  true,
  'an invitation lasts seven days'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select lives_ok($$ select public.accept_invite(current_setting('t.tok3')) $$, 'carol accepts');

-- a member without a seat (dan) accepts: no second membership row, and he stays a player
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select public.remove_seat((select id from public.campaign_seats where controller = 'ai' limit 1));
select set_config('t.seat9', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.tok9', public.create_invite(current_setting('t.seat9')::uuid), true);
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select lives_ok($$ select public.accept_invite(current_setting('t.tok9')) $$, 'a member without a seat accepts');
select is((select count(*)::int from public.campaign_members where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 1, 'without a second membership row');

-- leave: carol frees her seat and stops being a member
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select lives_ok($$ select public.set_seat_character(current_setting('t.seat2')::uuid, 'c1000000-0000-0000-0000-000000000003') $$, 'carol picks a character');
select lives_ok($$ select public.leave_seat(current_setting('t.seat2')::uuid) $$, 'carol leaves');
reset role;
select is(
  (select user_id is null and character_id is null from public.campaign_seats where id = current_setting('t.seat2')::uuid),
  true,
  'the seat is free and has no character'
);
set local role authenticated;
select is((select count(*)::int from public.campaign_members where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 0, 'carol is no longer a member');
select is((select count(*)::int from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'and no longer reads its seats');
select throws_ok($$ select public.leave_seat(current_setting('t.seat2')::uuid) $$, '42501', null, 'a free seat cannot be left');

-- release: alice frees bob's seat
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select public.release_seat((select id from public.campaign_seats where controller = 'ai' limit 1)) $$, '22023', null, 'an AI seat is not released');
select lives_ok($$ select public.release_seat(current_setting('t.seat1')::uuid) $$, 'the gm releases bob''s seat');
select is((select count(*)::int from public.campaign_members where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 0, 'bob is no longer a member');
select is((select character_id from public.campaign_seats where id = current_setting('t.seat1')::uuid), null, 'his character left with him');
select is((select count(*)::int from public.campaign_members where user_id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'), 1, 'dan, who had no seat, is untouched');

-- release drops the open invites
select set_config('t.tok5', public.create_invite(current_setting('t.seat1')::uuid), true);
select lives_ok($$ select public.release_seat(current_setting('t.seat1')::uuid) $$, 'releasing a free seat works');
reset role;
select is((select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat1')::uuid and used_at is null), 0, 'and drops its open invitations');

-- remove_seat takes the person out too, but never a gm
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.tok6', public.create_invite(current_setting('t.seat1')::uuid), true);
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select lives_ok($$ select public.accept_invite(current_setting('t.tok6')) $$, 'bob comes back with a new invitation');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.remove_seat(current_setting('t.seat1')::uuid) $$, 'the gm removes the seat');
select is((select count(*)::int from public.campaign_members where user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 0, 'and bob leaves the table');
reset role;
select is((select count(*)::int from public.campaign_invites where seat_id = current_setting('t.seat1')::uuid), 0, 'a removed seat keeps no invitation');
-- a gm that holds a seat keeps the role when the seat goes
insert into public.campaign_seats (id, campaign_id, controller, user_id, position)
  values ('5ea70000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'player', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 20);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.leave_seat('5ea70000-0000-0000-0000-000000000001') $$, 'a gm in a seat leaves it');
select is((select role from public.campaign_members where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and campaign_id = 'a0000000-0000-0000-0000-000000000001'), 'gm', 'and stays the gm');

-- anon
reset role;
set local role anon;
select throws_ok($$ select public.accept_invite('abc') $$, '42501', null, 'anon cannot accept');
select throws_ok($$ select * from public.campaign_seats $$, '42501', null, 'anon cannot read seats');

-- integrity (as the owner of the tables)
reset role;
delete from public.campaign_seats where controller = 'ai';
select throws_ok(
  $$ insert into public.campaign_seats (campaign_id, controller, user_id, position) values ('a0000000-0000-0000-0000-000000000001', 'ai', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 30) $$,
  '23514', null, 'an AI seat never holds a person'
);
select throws_ok(
  $$ insert into public.campaign_seats (campaign_id, controller, position) values ('a0000000-0000-0000-0000-000000000001', 'player', 2) $$,
  '23505', null, 'positions are unique per campaign'
);
update public.campaign_seats set user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee' where id = current_setting('t.seat2')::uuid;
select throws_ok(
  $$ update public.campaign_seats set user_id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee' where id = current_setting('t.seat9')::uuid $$,
  '23505', null, 'a person holds one seat per table'
);

-- account deletion frees the seat and drops the character
update public.campaign_seats set character_id = null where id = current_setting('t.seat2')::uuid;
update public.campaign_seats set user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc', character_id = 'c1000000-0000-0000-0000-000000000003'
  where id = current_setting('t.seat2')::uuid;
insert into public.campaign_members (campaign_id, user_id, role) values ('a0000000-0000-0000-0000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'player');
set local role service_role;
select lives_ok($$ select public.delete_account_of('cccccccc-cccc-cccc-cccc-cccccccccccc') $$, 'an account with a seat can be deleted');
reset role;
select is(
  (select user_id is null and character_id is null from public.campaign_seats where id = current_setting('t.seat2')::uuid),
  true,
  'its seat is free and has no character'
);
select is((select count(*)::int from public.campaign_members where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 0, 'its membership is gone');

select * from finish();
rollback;
