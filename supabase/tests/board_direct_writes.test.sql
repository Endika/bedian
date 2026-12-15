begin;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';
insert into public.board_secrets (board_id, data) values
  ('0a000000-0000-0000-0000-000000000001', '{"edges":"YA==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden) values
  ('f0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001', 'party', 1, 1, 1, false, false),
  ('f0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-000000000001', 'foe', 2, 1, 1, false, false),
  ('f0000000-0000-0000-0000-000000000003', '0a000000-0000-0000-0000-000000000001', 'foe', 3, 1, 1, true, true),
  ('f0000000-0000-0000-0000-000000000004', '0a000000-0000-0000-0000-000000000001', 'ambient', 4, 1, 1, false, false);

create function public.tmp_affected(q text) returns int
language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end;
$$;
grant execute on function public.tmp_affected(text) to authenticated;

select is((select count(*)::int from pg_policies where tablename in ('tokens', 'board_secrets') and cmd <> 'SELECT'), 0, 'no policy writes tokens or secrets');
select ok(
  not has_table_privilege('authenticated', 'public.tokens', 'insert')
    and not has_table_privilege('authenticated', 'public.tokens', 'update')
    and not has_table_privilege('authenticated', 'public.tokens', 'delete')
    and not has_column_privilege('authenticated', 'public.tokens', 'x', 'update')
    and not has_column_privilege('authenticated', 'public.tokens', 'hidden', 'insert'),
  'authenticated has no write privilege on tokens, whole table or column'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is((select count(*)::int from public.tokens), 4, 'the game master reads every token, hidden ones too');
select is((select count(*)::int from public.board_secrets), 1, 'and the secrets of the board');
select throws_ok(
  $$ insert into public.tokens (board_id, side, x, y, size) values ('0a000000-0000-0000-0000-000000000001', 'foe', 5, 5, 1) $$,
  '42501', null, 'the game master cannot insert a token through the REST API'
);
select throws_ok(
  $$ select public.tmp_affected($q$ update public.tokens set hidden = false, visible_to_party = true where id = 'f0000000-0000-0000-0000-000000000003' $q$) $$,
  '42501', null, 'nor update one'
);
select throws_ok(
  $$ select public.tmp_affected($q$ delete from public.tokens where id = 'f0000000-0000-0000-0000-000000000002' $q$) $$,
  '42501', null, 'nor delete one'
);
select throws_ok(
  $$ insert into public.board_secrets (board_id, data) values ('0a000000-0000-0000-0000-000000000001', '{}') $$,
  '42501', null, 'nor insert secrets'
);
select throws_ok(
  $$ select public.tmp_affected($q$ update public.board_secrets set data = '{}' $q$) $$,
  '42501', null, 'nor rewrite them'
);
select throws_ok(
  $$ select public.tmp_affected($q$ delete from public.board_secrets $q$) $$,
  '42501', null, 'nor delete them'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select array_agg(id::text order by id) from public.tokens),
  array['f0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000004'],
  'a player still reads only the party and the scenery: not an unseen foe nor a hidden one'
);
select is((select count(*)::int from public.board_secrets), 0, 'and no secret');

reset role;
select is(
  (select count(*)::int from public.tokens where board_id = '0a000000-0000-0000-0000-000000000001'),
  4,
  'nothing was written'
);
select cmp_ok(
  (select public.board_apply_place_many('0a000000-0000-0000-0000-000000000001', s.v,
     '[{"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":6,"y":6,"size":1,"category":"medium","label":"Rata",
       "speed_feet":30,"visible_to_party":false,"hidden":false}]', 'AQ==', '{}') - s.v
     from (select version as v from public.boards) s),
  '>', 0,
  'the board function still writes them, and the version moves'
);

select * from finish();
rollback;
