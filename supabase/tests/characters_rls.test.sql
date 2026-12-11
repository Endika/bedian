begin;
select plan(38);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Bran"}');
insert into public.characters (id, owner_id, profile_id, schema_version, data, updated_at) values
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Old"}', '2000-01-01');

create function public.tmp_update_count(target uuid) returns int
language plpgsql as $$
declare changed int;
begin
  update public.characters set data = '{"name":"hacked"}' where id = target;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
create function public.tmp_delete_count(target uuid) returns int
language plpgsql as $$
declare removed int;
begin
  delete from public.characters where id = target;
  get diagnostics removed = row_count;
  return removed;
end;
$$;
grant execute on function public.tmp_update_count(uuid), public.tmp_delete_count(uuid) to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select lives_ok(
  $$ insert into public.characters (id, profile_id, schema_version, data)
     values ('a0000000-0000-0000-0000-000000000001', 'srd-5.2', 1, '{"name":"Aldara"}') $$,
  'A creates a character'
);
select is(
  (select owner_id from public.characters where id = 'a0000000-0000-0000-0000-000000000001'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'the owner is the signed in user'
);
select is(
  (select count(*)::int from public.characters),
  2,
  'A sees only their own characters'
);
select is(
  (select count(*)::int from public.characters where id = 'b0000000-0000-0000-0000-000000000001'),
  0,
  'A cannot read the character of B'
);

select is(
  public.tmp_update_count('b0000000-0000-0000-0000-000000000001'),
  0,
  'A updates 0 rows of B'
);
select is(
  public.tmp_delete_count('b0000000-0000-0000-0000-000000000001'),
  0,
  'A deletes 0 rows of B'
);

select lives_ok(
  $$ update public.characters set data = '{"name":"Alda"}' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'A updates their own character'
);
select is(
  (select data ->> 'name' from public.characters where id = 'a0000000-0000-0000-0000-000000000001'),
  'Alda',
  'the update of A is stored'
);
select throws_ok(
  $$ insert into public.characters (id, owner_id, profile_id, schema_version, data)
     values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{}') $$,
  '42501',
  null,
  'A cannot create a character for B'
);
select throws_ok(
  $$ update public.characters set owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'A cannot hand a character to B'
);
select throws_ok(
  $$ update public.characters set profile_id = 'other' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the profile of a character cannot change'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data, created_at)
     values ('srd-5.2', 1, '{}', '2000-01-01') $$,
  '42501',
  null,
  'the creation time cannot be set by the client'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data, updated_at)
     values ('srd-5.2', 1, '{}', '2000-01-01') $$,
  '42501',
  null,
  'the update time cannot be set on insert either'
);
select throws_ok(
  $$ update public.characters set updated_at = '2000-01-01' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the update time cannot be set by the client'
);

reset role;
select is(
  (select data ->> 'name' from public.characters where id = 'b0000000-0000-0000-0000-000000000001'),
  'Bran',
  'the character of B was neither changed nor deleted by A'
);
select is(
  (select updated_at from public.characters where id = 'a0000000-0000-0000-0000-000000000002'),
  '2000-01-01'::timestamptz,
  'updated_at stays put until the character changes'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

update public.characters set data = '{"name":"New"}' where id = 'a0000000-0000-0000-0000-000000000002';
reset role;
select ok(
  (select updated_at > '2000-01-02'::timestamptz from public.characters where id = 'a0000000-0000-0000-0000-000000000002'),
  'the trigger moves updated_at forward on update'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('srd-5.2', 1, '[]') $$,
  '23514',
  null,
  'data must be an object'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data)
     values ('srd-5.2', 1, jsonb_build_object('text', repeat('x', 262144))) $$,
  '23514',
  null,
  'data of 256 KB or more is rejected'
);
select lives_ok(
  $$ insert into public.characters (profile_id, schema_version, data)
     values ('srd-5.2', 1, jsonb_build_object('text', repeat('x', 262000))) $$,
  'data just under 256 KB is accepted'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('SRD 5.2', 1, '{}') $$,
  '23514',
  null,
  'a profile id with capitals or spaces is rejected'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('', 1, '{}') $$,
  '23514',
  null,
  'an empty profile id is rejected'
);
select lives_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values (repeat('a', 64), 1, '{}') $$,
  'a profile id of 64 characters is accepted'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values (repeat('a', 65), 1, '{}') $$,
  '23514',
  null,
  'a profile id of 65 characters is rejected'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('srd-5.2', 0, '{}') $$,
  '23514',
  null,
  'a schema version below 1 is rejected'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('srd-5.2', 1, null) $$,
  '23502',
  null,
  'data cannot be null'
);

delete from public.characters where profile_id <> 'srd-5.2' or data ->> 'text' is not null or data = '{}';
select is(
  (select count(*)::int from public.characters),
  2,
  'A is back to two characters'
);

reset role;
insert into public.characters (owner_id, profile_id, schema_version, data)
  select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{}' from generate_series(1, 197);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select lives_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('srd-5.2', 1, '{}') $$,
  'A can create the 200th character'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('srd-5.2', 1, '{}') $$,
  '54000',
  null,
  'A cannot create the 201st character'
);
select throws_ok(
  $$ insert into public.characters (id, profile_id, schema_version, data)
     select id, 'srd-5.2', 1, '{}' from public.characters order by id limit 1 $$,
  '23505',
  null,
  'a retried create at the limit reaches the unique id, not the limit'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select lives_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('srd-5.2', 1, '{}') $$,
  'the limit of A does not count against B'
);

set local role anon;
reset request.jwt.claims;
select throws_ok(
  $$ select count(*) from public.characters $$,
  '42501',
  null,
  'anon cannot read characters'
);
select throws_ok(
  $$ insert into public.characters (profile_id, schema_version, data) values ('srd-5.2', 1, '{}') $$,
  '42501',
  null,
  'anon cannot create characters'
);
select throws_ok(
  $$ update public.characters set data = '{}' $$,
  '42501',
  null,
  'anon cannot update characters'
);
select throws_ok(
  $$ delete from public.characters $$,
  '42501',
  null,
  'anon cannot delete characters'
);

reset role;
delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is(
  (select count(*)::int from public.characters where owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'deleting the account deletes its characters'
);
select is(
  (select count(*)::int from public.characters),
  2,
  'the characters of B remain'
);

select matches(
  (select prosrc from pg_proc where oid = 'public.characters_limit()'::regprocedure),
  'pg_advisory_xact_lock',
  'the limit trigger serialises the inserts of one owner'
);

select * from finish();
rollback;
