begin;
select plan(11);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into auth.audit_log_entries (id, payload) values
  (gen_random_uuid(), '{"actor_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","action":"login"}'),
  (gen_random_uuid(), '{"actor_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","action":"login"}');

insert into public.assets (id, owner_id, key, kind, bytes, width, height)
values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111.webp', 'image', 10, 100, 50);

-- A character on the board of the campaign of the person who leaves must not stop the deletion.
insert into auth.users (id, email) values ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'cris@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind)
values ('c0000000-0000-4000-8000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'Mesa de Cris', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data)
values ('c1000000-0000-4000-8000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'srd-5.2', 1, '{"name":"Brunilda"}');
create temp table made on commit drop as
select (public.board_create(
  'c0000000-0000-4000-8000-000000000001', 'Sala', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[]}', null,
  '[{"id":"c2000000-0000-4000-8000-000000000001","side":"party","owner_id":"cccccccc-cccc-cccc-cccc-cccccccccccc","character_id":"c1000000-0000-4000-8000-000000000001","x":1,"y":1,"size":1,
     "category":"medium","label":"Brunilda","speed_feet":25,"light":null,"visible_to_party":true,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

select ok(not has_function_privilege('authenticated', 'public.delete_account_of(uuid)', 'execute'), 'authenticated cannot delete accounts through it');
select ok(not has_function_privilege('anon', 'public.delete_account_of(uuid)', 'execute'), 'anon cannot either');
select ok(has_function_privilege('service_role', 'public.delete_account_of(uuid)', 'execute'), 'the service role can');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok(
  $$ select public.delete_account_of('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$,
  '42501',
  null,
  'a signed in person cannot call it, not even on themselves'
);

reset role;
set local role service_role;
select lives_ok($$ select public.delete_account_of('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa') $$, 'the service role deletes A');

reset role;
select is(
  (select count(*)::int from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
    + (select count(*)::int from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
    + (select count(*)::int from public.assets where owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'the user, the profile and the files of A are gone'
);
select is(
  (select count(*)::int from auth.audit_log_entries where payload ->> 'actor_id' = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'the audit log entries of A are gone'
);
select is(
  (select count(*)::int from auth.audit_log_entries where payload ->> 'actor_id' = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  1,
  'the audit log entries of B remain'
);
select is(
  (select count(*)::int from auth.users where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')
    + (select count(*)::int from public.profiles where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  2,
  'B remains'
);

select lives_ok($$ select public.delete_account_of('cccccccc-cccc-cccc-cccc-cccccccccccc') $$, 'the service role deletes the owner of a table with a character on its board');
select is(
  (select count(*)::int from public.characters where id = 'c1000000-0000-4000-8000-000000000001')
    + (select count(*)::int from public.campaigns where id = 'c0000000-0000-4000-8000-000000000001')
    + (select count(*)::int from public.tokens where id = 'c2000000-0000-4000-8000-000000000001'),
  0,
  'the character, the campaign and its tokens are gone'
);

select * from finish();
rollback;
