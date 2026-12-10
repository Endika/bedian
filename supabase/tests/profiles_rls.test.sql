begin;
select plan(24);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', repeat('c', 50) || '@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', null);

insert into auth.audit_log_entries (id, payload) values
  (gen_random_uuid(), '{"actor_id":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","action":"login"}'),
  (gen_random_uuid(), '{"actor_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","action":"login"}');

create policy tmp_select_all on public.profiles for select to authenticated using (true);
create function public.tmp_update_count(target uuid) returns int
language plpgsql as $$
declare changed int;
begin
  update public.profiles set display_name = 'hacked' where id = target;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
grant execute on function public.tmp_update_count(uuid) to authenticated;

select is(
  (select display_name from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'alice',
  'the trigger names the profile after the local part of the email'
);
select is(
  (select display_name from public.profiles where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  repeat('c', 40),
  'the trigger truncates the name to 40 characters'
);
select is(
  (select display_name from public.profiles where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  'Sin nombre',
  'the trigger falls back when there is no email'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select count(*)::int from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  1,
  'A reads their own profile'
);
select is(
  public.tmp_update_count('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0,
  'even with a permissive select policy, A updates 0 rows of B'
);

reset role;
drop policy tmp_select_all on public.profiles;
drop function public.tmp_update_count(uuid);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select count(*)::int from public.profiles where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0,
  'A cannot read the profile of B'
);
select is(
  (select count(*)::int from public.profiles),
  1,
  'A sees only one profile in total'
);

update public.profiles set display_name = 'hacked'
  where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
update public.profiles set display_name = 'Alicia'
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

select is(
  (select display_name from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'Alicia',
  'A updates their own display name'
);

select throws_ok(
  $$ update public.profiles set display_name = '' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '23514',
  null,
  'an empty display name is rejected'
);
select throws_ok(
  $$ update public.profiles set display_name = repeat('x', 41) where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '23514',
  null,
  'a display name of 41 characters is rejected'
);
select lives_ok(
  $$ update public.profiles set display_name = repeat('x', 40) where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'a display name of 40 characters is accepted'
);
select throws_ok(
  $$ update public.profiles set display_name = '   ' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '23514',
  null,
  'a blank display name is rejected'
);
select throws_ok(
  $$ insert into public.profiles (id, display_name) values (gen_random_uuid(), 'x') $$,
  '42501',
  null,
  'authenticated users cannot insert profiles'
);
select throws_ok(
  $$ delete from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'authenticated users cannot delete profiles'
);
select throws_ok(
  $$ update public.profiles set created_at = now() where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '42501',
  null,
  'only the display name can be updated'
);

reset role;
select is(
  (select display_name from public.profiles where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  'bob',
  'the update of A did not touch the profile of B'
);

set local role anon;
reset request.jwt.claims;
select throws_ok(
  $$ select count(*) from public.profiles $$,
  '42501',
  null,
  'anon cannot read profiles'
);
select throws_ok(
  $$ select public.delete_own_account() $$,
  '42501',
  null,
  'anon cannot delete accounts'
);

reset role;
set local role authenticated;
reset request.jwt.claims;
select throws_ok(
  $$ select public.delete_own_account() $$,
  '28000',
  null,
  'delete_own_account fails without a signed in user'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.delete_own_account() $$, 'A deletes their own account');

reset role;
select is(
  (select count(*)::int from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
    + (select count(*)::int from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'the user and the profile of A are gone'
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
  (select count(*)::int from auth.users where id <> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa')
    + (select count(*)::int from public.profiles where id <> 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  6,
  'the other users and profiles remain'
);

select * from finish();
rollback;
