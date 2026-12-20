begin;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com');
update public.profiles set display_name = 'Alicia' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.profiles set display_name = 'Roberto' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Bran","notes":"secret"}');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select set_config('t.seat1', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.seat2', public.add_seat('a0000000-0000-0000-0000-000000000001', 'ai')::text, true);
select set_config('t.seat3', public.add_seat('a0000000-0000-0000-0000-000000000001', 'player')::text, true);
select set_config('t.tok1', public.create_invite(current_setting('t.seat1')::uuid), true) is not null;

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select public.accept_invite(current_setting('t.tok1'));
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select public.assign_seat_character(current_setting('t.seat1')::uuid, 'c1000000-0000-0000-0000-000000000001');
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';

select ok(not has_function_privilege('anon', 'public.list_seats(uuid)', 'execute'), 'anon cannot list seats');
select ok(has_function_privilege('authenticated', 'public.list_seats(uuid)', 'execute'), 'a signed-in person can call it');

-- alice, the gm, sees bob by his display name and his character's name only
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.profiles where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 0, 'the gm cannot read bob''s profile directly');
select is((select count(*)::int from public.characters where id = 'c1000000-0000-0000-0000-000000000001'), 0, 'nor his character');
select results_eq(
  $$ select position, controller, display_name, characters, is_me from public.list_seats('a0000000-0000-0000-0000-000000000001') $$,
  $$ values
    (1, 'player', 'Roberto', '[{"id":"c1000000-0000-0000-0000-000000000001","name":"Bran","principal":true}]'::jsonb, false),
    (2, 'ai', null, '[]'::jsonb, false),
    (3, 'player', null, '[]'::jsonb, false) $$,
  'the gm sees each seat in order, with names only for the taken one'
);
select is(
  (select user_id from public.list_seats('a0000000-0000-0000-0000-000000000001') where position = 1),
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid,
  'and who holds it'
);

-- bob, a player, sees the same and knows which seat is his
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select results_eq(
  $$ select id::text, display_name, jsonb_array_length(characters), is_me from public.list_seats('a0000000-0000-0000-0000-000000000001') $$,
  $$ values
    (current_setting('t.seat1'), 'Roberto'::text, 1, true),
    (current_setting('t.seat2'), null, 0, false),
    (current_setting('t.seat3'), null, 0, false) $$,
  'a player sees every seat and which one is his'
);
select is(
  (select count(*)::int from public.list_seats('a0000000-0000-0000-0000-000000000001') s
   where to_jsonb(s)::text like '%@%' or to_jsonb(s)::text like '%secret%'),
  0,
  'no email and nothing else of the sheet'
);

-- a sheet whose name is not text
reset role;
update public.characters set data = '{"name":42}' where id = 'c1000000-0000-0000-0000-000000000001';
set local role authenticated;
select is(
  (select characters -> 0 -> 'name' from public.list_seats('a0000000-0000-0000-0000-000000000001') where position = 1),
  'null'::jsonb,
  'a name that is not text is left out'
);

-- carol, not a member, and anon
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok($$ select * from public.list_seats('a0000000-0000-0000-0000-000000000001') $$, '42501', null, 'a non-member cannot list the seats');
select throws_ok($$ select * from public.list_seats(gen_random_uuid()) $$, '42501', null, 'nor those of a table that does not exist');

-- bob leaves: he can no longer list them
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select public.leave_seat(current_setting('t.seat1')::uuid);
select throws_ok($$ select * from public.list_seats('a0000000-0000-0000-0000-000000000001') $$, '42501', null, 'a person who left cannot list the seats');

reset role;
set local role anon;
select throws_ok($$ select * from public.list_seats('a0000000-0000-0000-0000-000000000001') $$, '42501', null, 'anon cannot list the seats');

select * from finish();
rollback;
