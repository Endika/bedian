begin;
select plan(7);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Bran","hitPoints":{"current":0,"temporary":0}}'),
  ('c1000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Vera","hitPoints":{"current":0,"temporary":0}}'),
  ('c1000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Dormida","hitPoints":{"current":4,"temporary":0}}');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden, character_id, conditions, death_successes, death_failures, stable) values
  ('f0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001', 'party', 1, 1, 1, true, false, 'c1000000-0000-0000-0000-000000000001', '{prone,unconscious}', 1, 2, false),
  ('f0000000-0000-0000-0000-000000000002', '0a000000-0000-0000-0000-000000000001', 'party', 1, 1, 1, true, false, 'c1000000-0000-0000-0000-000000000002', '{unconscious}', 0, 0, true),
  ('f0000000-0000-0000-0000-000000000003', '0a000000-0000-0000-0000-000000000001', 'party', 1, 1, 1, true, false, 'c1000000-0000-0000-0000-000000000003', '{unconscious}', 0, 0, false);

create function pg_temp.set_hp(p_character text, p_current int) returns void language sql as $$
  update public.characters set data = jsonb_set(data, '{hitPoints,current}', to_jsonb(p_current))
   where id = p_character::uuid
$$;
create function pg_temp.state(p_token text) returns text language sql as $$
  select concat_ws(' ', conditions::text, death_successes, death_failures, stable) from public.tokens where id = p_token::uuid
$$;

select ok(not has_function_privilege('authenticated', 'public.characters_wake()', 'execute'), 'nobody calls it directly');

select pg_temp.set_hp('c1000000-0000-0000-0000-000000000001', 0);
select is(pg_temp.state('f0000000-0000-0000-0000-000000000001'), '{prone,unconscious} 1 2 f', 'a sheet saved with none left wakes nobody');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select pg_temp.set_hp('c1000000-0000-0000-0000-000000000001', 25);
reset role;
select is(pg_temp.state('f0000000-0000-0000-0000-000000000001'), '{prone} 0 0 f', 'the owner who writes some by hand wakes it, still on the floor');
select is(pg_temp.state('f0000000-0000-0000-0000-000000000002'), '{unconscious} 0 0 t', 'and no other character');

select pg_temp.set_hp('c1000000-0000-0000-0000-000000000002', 1);
select is(pg_temp.state('f0000000-0000-0000-0000-000000000002'), '{} 0 0 f', 'who was stable wakes too');

select pg_temp.set_hp('c1000000-0000-0000-0000-000000000003', 9);
select is(pg_temp.state('f0000000-0000-0000-0000-000000000003'), '{unconscious} 0 0 f', 'who sleeps with hit points left sleeps on when healed');

update public.tokens set conditions = '{unconscious}' where id = 'f0000000-0000-0000-0000-000000000001';
select pg_temp.set_hp('c1000000-0000-0000-0000-000000000001', 0);
select is(pg_temp.state('f0000000-0000-0000-0000-000000000001'), '{unconscious} 0 0 f', 'nor does a fall wake anybody');

select * from finish();
rollback;
