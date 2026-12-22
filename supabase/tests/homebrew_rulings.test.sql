begin;
select plan(15);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice runs the table where dan plays with d1; erin runs another one. d2 is dan's and plays nowhere.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Kaela"}'),
  ('d0000000-0000-0000-0000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Bren"}');
delete from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001';
insert into public.campaign_seats (id, campaign_id, position, controller, user_id) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, 'player', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('50000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', true);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.homebrew_rulings'::regclass),
  'the rulings have row level security on'
);
select ok(not has_table_privilege('authenticated', 'public.homebrew_rulings', 'insert, update, delete'), 'nobody writes the table by hand');
select ok(not has_table_privilege('anon', 'public.homebrew_rulings', 'select'), 'anon reads nothing');
select ok(not has_function_privilege('anon', 'public.homebrew_rule(uuid, uuid, text, text, text)', 'execute'), 'anon decides nothing');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok(
  $$ select public.homebrew_rule('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'h1', 'uno', 'accepted') $$,
  'the gm accepts an item of a character of the table'
);
select lives_ok(
  $$ select public.homebrew_rule('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'h1', 'dos', 'plain') $$,
  'and changes their mind'
);
select results_eq(
  $$ select content, verdict from public.homebrew_rulings $$,
  $$ values ('dos', 'plain') $$,
  'only the last decision stays'
);
select throws_ok(
  $$ select public.homebrew_rule('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'h1', 'uno', 'accepted') $$,
  '22023', null, 'a character that does not play here is not theirs to decide'
);
select throws_ok(
  $$ select public.homebrew_rule('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'h1', 'uno', 'maybe') $$,
  '23514', null, 'there are only two verdicts'
);
select throws_ok(
  $$ select public.homebrew_rule('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'h1', repeat('a', 8001), 'plain') $$,
  '23514', null, 'the content has a limit'
);
select throws_ok(
  $$ select public.homebrew_rule('e0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'h1', 'uno', 'accepted') $$,
  '42501', null, 'the table of another gm is not hers'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*) from public.homebrew_rulings), 1::bigint, 'a player of the table reads what was decided');
select throws_ok(
  $$ select public.homebrew_rule('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'h1', 'uno', 'accepted') $$,
  '42501', null, 'and decides nothing'
);

set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is_empty($$ select 1 from public.homebrew_rulings $$, 'someone from another table reads nothing');

reset role;
delete from public.characters where id = 'd0000000-0000-0000-0000-000000000001';
select is_empty($$ select 1 from public.homebrew_rulings $$, 'the decisions go with the character');

select * from finish();
rollback;
