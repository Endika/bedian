begin;
select plan(18);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', repeat('c', 50) || '@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', null);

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

select matches(
  (select display_name from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  '^Alma errante [1-9][0-9]{3}$',
  'a new profile gets a numbered neutral name'
);
select ok(
  (select position('alice' in display_name) = 0 from public.profiles
   where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  'the name gives nothing of the email away'
);
select matches(
  (select display_name from public.profiles where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd'),
  '^Alma errante [1-9][0-9]{3}$',
  'a person without an email gets the same kind of name'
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
select matches(
  (select display_name from public.profiles where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  '^Alma errante [1-9][0-9]{3}$',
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
select hasnt_function('public', 'delete_own_account', 'there is no way to delete an account from the client');

select * from finish();
rollback;
