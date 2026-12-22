begin;
select plan(17);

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
  (select relrowsecurity from pg_class where oid = 'public.homebrew_grants'::regclass),
  'what is given has row level security on'
);
select ok(not has_table_privilege('authenticated', 'public.homebrew_grants', 'insert, update, delete'), 'nobody writes the table by hand');
select ok(not has_table_privilege('anon', 'public.homebrew_grants', 'select'), 'anon reads nothing');
select ok(not has_function_privilege('anon', 'public.homebrew_grant(uuid, uuid, jsonb, text)', 'execute'), 'anon gives nothing');
select ok(not has_function_privilege('anon', 'public.homebrew_grant_close(uuid)', 'execute'), 'nor closes anything');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok(
  $$ select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '{"id":"h1","name":"Botas"}', 'uno') $$,
  'the gm gives an item to a character of the table'
);
select results_eq(
  $$ select item_id, content, verdict from public.homebrew_rulings $$,
  $$ values ('h1', 'uno', 'accepted') $$,
  'which is accepted there from the start'
);
select is_empty($$ select 1 from public.homebrew_grants $$, 'and it is for its owner to see');
select throws_ok(
  $$ select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', '{"id":"h1"}', 'uno') $$,
  '22023', null, 'a character that does not play here is given nothing'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select results_eq(
  $$ select item ->> 'name' from public.homebrew_grants $$, $$ values ('Botas') $$, 'the owner reads what waits for them'
);
select throws_ok(
  $$ select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '{"id":"h2"}', 'uno') $$,
  '42501', null, 'a player gives nothing, not even to themselves'
);
select set_config('t.grant', (select id::text from public.homebrew_grants), true);

set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is_empty($$ select 1 from public.homebrew_grants $$, 'someone else reads nothing');
select public.homebrew_grant_close(current_setting('t.grant')::uuid);
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*) from public.homebrew_grants), 1::bigint, 'nor closes what is not theirs');
select public.homebrew_grant_close(current_setting('t.grant')::uuid);
select is_empty($$ select 1 from public.homebrew_grants $$, 'the owner closes it once taken');

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok(
  $$ select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', jsonb_build_object('id', 'g' || n), 'x') from generate_series(1, 20) n $$,
  'up to twenty may wait'
);
select throws_ok(
  $$ select public.homebrew_grant('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', '{"id":"g21"}', 'x') $$,
  '54000', null, 'and no more'
);

reset role;
delete from public.characters where id = 'd0000000-0000-0000-0000-000000000001';
select is_empty($$ select 1 from public.homebrew_grants $$, 'what waits goes with the character');

select * from finish();
rollback;
