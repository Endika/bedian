begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into auth.audit_log_entries (id, payload) values
  (gen_random_uuid(), '{"actor_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","action":"login"}'),
  (gen_random_uuid(), '{"actor_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","action":"login"}');

insert into public.assets (id, owner_id, key, kind, bytes, width, height)
values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/11111111-1111-4111-8111-111111111111.webp', 'image', 10, 100, 50);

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

select * from finish();
rollback;
