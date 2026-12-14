begin;
select plan(52);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.maps (id, owner_id, name, schema_version, data) values
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bran', 1, '{"width":5}');
insert into public.maps (id, owner_id, name, schema_version, data, updated_at) values
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Old', 1, '{"width":5}', '2000-01-01');

create function public.tmp_update_count(target uuid) returns int
language plpgsql as $$
declare changed int;
begin
  update public.maps set data = '{"hacked":true}' where id = target;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
create function public.tmp_delete_count(target uuid) returns int
language plpgsql as $$
declare removed int;
begin
  delete from public.maps where id = target;
  get diagnostics removed = row_count;
  return removed;
end;
$$;
grant execute on function public.tmp_update_count(uuid), public.tmp_delete_count(uuid) to authenticated;

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select lives_ok(
  $$ insert into public.maps (id, name, schema_version, data)
     values ('a0000000-0000-0000-0000-000000000001', 'Cripta', 1, '{"width":10}') $$,
  'A creates a map'
);
select is(
  (select owner_id from public.maps where id = 'a0000000-0000-0000-0000-000000000001'),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid,
  'the owner is the signed in user'
);
select is(
  (select count(*)::int from public.maps),
  2,
  'A sees only their own maps'
);
select is(
  (select count(*)::int from public.maps where id = 'b0000000-0000-0000-0000-000000000001'),
  0,
  'A cannot read the map of B'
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
  $$ update public.maps set data = '{"width":11}', name = 'Cripta 2'
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'A updates their own map'
);
select is(
  (select name || ':' || (data ->> 'width') from public.maps where id = 'a0000000-0000-0000-0000-000000000001'),
  'Cripta 2:11',
  'the update of A is stored'
);
select lives_ok(
  $$ update public.maps set background_asset_id = '9b2f1c52-3d4e-4f60-8a71-0c5d6e7f8091'
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'A sets the background of their own map'
);
select lives_ok(
  $$ insert into public.maps (name, schema_version, data, background_asset_id)
     values ('Con fondo', 1, '{}', '9b2f1c52-3d4e-4f60-8a71-0c5d6e7f8091') $$,
  'A creates a map with a background that is not checked against any table yet'
);
select throws_ok(
  $$ insert into public.maps (id, owner_id, name, schema_version, data)
     values (gen_random_uuid(), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Mapa', 1, '{}') $$,
  '42501',
  null,
  'A cannot create a map for B'
);
select throws_ok(
  $$ update public.maps set owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'A cannot hand a map to B'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data, created_at)
     values ('Mapa', 1, '{}', '2000-01-01') $$,
  '42501',
  null,
  'the creation time cannot be set by the client'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data, updated_at)
     values ('Mapa', 1, '{}', '2000-01-01') $$,
  '42501',
  null,
  'the update time cannot be set on insert either'
);
select throws_ok(
  $$ update public.maps set updated_at = '2000-01-01' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the update time cannot be set by the client'
);
select throws_ok(
  $$ update public.maps set created_at = '2000-01-01' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the creation time cannot be changed by the client'
);

reset role;
select is(
  (select data ->> 'width' from public.maps where id = 'b0000000-0000-0000-0000-000000000001'),
  '5',
  'the map of B was neither changed nor deleted by A'
);
select is(
  (select updated_at from public.maps where id = 'a0000000-0000-0000-0000-000000000002'),
  '2000-01-01'::timestamptz,
  'updated_at stays put until the map changes'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

update public.maps set data = '{"width":6}' where id = 'a0000000-0000-0000-0000-000000000002';
reset role;
select ok(
  (select updated_at > '2000-01-02'::timestamptz from public.maps where id = 'a0000000-0000-0000-0000-000000000002'),
  'the trigger moves updated_at forward on update'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values ('Mapa', 1, '[]') $$,
  '23514',
  null,
  'data must be an object'
);
select lives_ok(
  $$ insert into public.maps (name, schema_version, data)
     values ('Justo', 1, jsonb_build_object('t', repeat('x', 65536 - length('{"t": ""}')))) $$,
  'data of exactly 64 KB is accepted'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data)
     values ('Largo', 1, jsonb_build_object('t', repeat('x', 65536 - length('{"t": ""}') + 1))) $$,
  '23514',
  null,
  'data of one byte over 64 KB is rejected'
);
select is(
  (select max(octet_length(data::text)) from public.maps where name = 'Justo'),
  65536,
  'the accepted data weighs exactly 65536 bytes'
);
select lives_ok(
  $$ update public.maps set data = jsonb_build_object('t', repeat('x', 65536 - length('{"t": ""}')))
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'an update to exactly 64 KB is accepted'
);
select throws_ok(
  $$ update public.maps set data = jsonb_build_object('t', repeat('x', 65536 - length('{"t": ""}') + 1))
     where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'an update to one byte over 64 KB is rejected'
);
select lives_ok(
  $$ insert into public.maps (name, schema_version, data) values (repeat('n', 80), 1, '{}') $$,
  'a name of 80 characters is accepted'
);
select lives_ok(
  $$ insert into public.maps (name, schema_version, data) values (repeat('ñ', 80), 1, '{}') $$,
  'a name of 80 two-byte characters is accepted'
);
select lives_ok(
  $$ insert into public.maps (name, schema_version, data) values ('x', 1, '{}') $$,
  'a name of 1 character is accepted'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values (repeat('n', 81), 1, '{}') $$,
  '23514',
  null,
  'a name of 81 characters is rejected'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values ('', 1, '{}') $$,
  '23514',
  null,
  'an empty name is rejected'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values (E'a\tb', 1, '{}') $$,
  '23514',
  null,
  'a name with a tab is rejected'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values (E'a\nb', 1, '{}') $$,
  '23514',
  null,
  'a name with a line break is rejected'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values (U&'a\0085b', 1, '{}') $$,
  '23514',
  null,
  'a name with a C1 control character is rejected'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values ('   ', 1, '{}') $$,
  '23514',
  null,
  'a name of only spaces is rejected'
);
select lives_ok(
  $$ insert into public.maps (name, schema_version, data) values (' a ', 1, '{}') $$,
  'a name with spaces around a letter is accepted'
);
select throws_ok(
  $$ update public.maps set name = '   ' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'a map cannot be renamed to only spaces'
);
select throws_ok(
  $$ update public.maps set name = '' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'a map cannot be renamed to nothing'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values ('Mapa', 0, '{}') $$,
  '23514',
  null,
  'a schema version below 1 is rejected'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values ('Mapa', 1, null) $$,
  '23502',
  null,
  'data cannot be null'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values (null, 1, '{}') $$,
  '23502',
  null,
  'the name cannot be null'
);

delete from public.maps where name not in ('Cripta 2', 'Old');
select is(
  (select count(*)::int from public.maps),
  2,
  'A is back to two maps'
);

reset role;
insert into public.maps (owner_id, name, schema_version, data)
  select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'm' || n, 1, '{}' from generate_series(1, 97) n;
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select lives_ok(
  $$ insert into public.maps (name, schema_version, data) values ('cien', 1, '{}') $$,
  'A can create the 100th map'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values ('ciento uno', 1, '{}') $$,
  '54000',
  null,
  'A cannot create the 101st map'
);

select throws_ok(
  $$ insert into public.maps (id, name, schema_version, data)
     values ('a0000000-0000-0000-0000-000000000001', 'Cripta 2', 1, '{}') $$,
  '23505',
  null,
  'a retried create of a map that exists is a unique violation even at the limit'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select lives_ok(
  $$ insert into public.maps (name, schema_version, data) values ('de B', 1, '{}') $$,
  'the limit of A does not count against B'
);

set local role anon;
reset request.jwt.claims;
select throws_ok(
  $$ select count(*) from public.maps $$,
  '42501',
  null,
  'anon cannot read maps'
);
select throws_ok(
  $$ insert into public.maps (name, schema_version, data) values ('Mapa', 1, '{}') $$,
  '42501',
  null,
  'anon cannot create maps'
);
select throws_ok(
  $$ update public.maps set data = '{}' $$,
  '42501',
  null,
  'anon cannot update maps'
);
select throws_ok(
  $$ delete from public.maps $$,
  '42501',
  null,
  'anon cannot delete maps'
);

reset role;
delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is(
  (select count(*)::int from public.maps where owner_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'deleting the account deletes its maps'
);
select is(
  (select count(*)::int from public.maps where owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  2,
  'the maps of B remain'
);

select matches(
  (select prosrc from pg_proc where oid = 'public.maps_limit()'::regprocedure),
  'pg_advisory_xact_lock',
  'the limit trigger serialises the inserts of one owner'
);

select * from finish();
rollback;
