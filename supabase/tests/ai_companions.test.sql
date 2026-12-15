begin;
select plan(26);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

-- alice is the gm of her table, bob plays at it
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

select ok(has_function_privilege('authenticated', 'public.add_ai_companion(uuid, uuid, int, jsonb)', 'execute'), 'a signed-in person can call it');
select ok(not has_function_privilege('anon', 'public.add_ai_companion(uuid, uuid, int, jsonb)', 'execute'), 'anon cannot');

-- a player is refused
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1, '{"name":"Brunilda"}') $$,
  '42501', null, 'a player adds no companion'
);

-- the gm
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1, '[]') $$,
  '22023', null, 'data that is not an object is refused'
);
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 0, '{}') $$,
  '22023', null, 'a schema version below one is refused'
);
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 2, '{"name":"Brunilda"}') $$,
  '22023', null, 'a schema version that is not the current one is refused'
);
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1, '{}') $$,
  '22023', null, 'a character with no name is refused'
);
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1, '{"name":5}') $$,
  '22023', null, 'a name that is not text is refused'
);
select throws_ok(
  $$ select public.add_ai_companion(null, 'c1000000-0000-0000-0000-000000000001', 1, '{}') $$,
  '42501', null, 'no campaign, no companion'
);
select set_config('t.free', public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai')::text, true);
select set_config('t.seat1', public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1, '{"name":"Brunilda"}')::text, true);
select is(current_setting('t.seat1'), current_setting('t.free'), 'the companion takes the free AI seat');
select is(
  (select character_id from public.seat_characters where seat_id = current_setting('t.free')::uuid and principal),
  'c1000000-0000-0000-0000-000000000001'::uuid,
  'the seat casts the character as its principal'
);
select is(
  (select owner_id from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'the character is the gm''s'
);
select is(
  (select profile_id from public.characters where id = 'c1000000-0000-0000-0000-000000000001'),
  'srd-5.2',
  'the ruleset is the campaign''s'
);
select is(
  (select controller from public.campaign_seats where id = current_setting('t.free')::uuid),
  'ai',
  'the seat stays an AI seat'
);
select set_config('t.seat2', public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 1, '{"name":"Ugo"}')::text, true);
select isnt(current_setting('t.seat2'), current_setting('t.seat1'), 'with no free AI seat a new one is made');
select is(
  (select "position" from public.campaign_seats where id = current_setting('t.seat2')::uuid),
  2,
  'at the end of the table'
);
select lives_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000003', 1, '{"name":"Mara"}') $$,
  'a third companion fits'
);
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000004', 1, '{"name":"Otro"}') $$,
  '54000', null, 'a fourth one does not'
);
select is(
  (select count(*)::int from public.characters where id = 'c1000000-0000-0000-0000-000000000004'),
  0,
  'and its character is not stored'
);
select throws_ok(
  $$ select public.add_ai_companion('a0000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', 1, '{"name":"Repetida"}') $$,
  '54000', null, 'an id that exists is still refused at the cap'
);

-- the character is visible to its owner only
select is((select count(*)::int from public.characters), 3, 'alice reads her three characters');
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*)::int from public.characters), 0, 'bob reads none of them');
reset role;

-- erasing the gm's account takes the characters, and the seats are left empty
select is(
  (select count(*)::int from public.campaign_seats s where s.controller = 'ai' and exists (select 1 from public.seat_characters sc where sc.seat_id = s.id)),
  3,
  'three AI seats hold a character'
);
select public.delete_account_of('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(
  (select count(*)::int from public.characters where id in ('c1000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000002', 'c1000000-0000-0000-0000-000000000003')),
  0,
  'the account''s erasure takes the companions'
);
select is(
  (select count(*)::int from public.seat_characters),
  0,
  'no seat keeps a character of the erased account'
);
select is((select count(*)::int from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'the table went with its owner');

select * from finish();
rollback;
