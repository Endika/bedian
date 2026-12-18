begin;
select plan(48);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice owns the table and is its gm; bob is a second gm; dan plays; carol is nobody here;
-- erin runs another table.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'gm'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0e000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);

select has_table('public', 'gm_proposals', 'the proposals have a table');
select has_table('public', 'table_narrations', 'and the narrations a table');
select ok((select relrowsecurity from pg_class where oid = 'public.gm_proposals'::regclass), 'proposals have row level security on');
select ok((select relrowsecurity from pg_class where oid = 'public.table_narrations'::regclass), 'narrations too');
select is(
  (select array_agg(privilege_type::text order by privilege_type)
     from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'gm_proposals' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated can only select proposals'
);
select is(
  (select array_agg(privilege_type::text order by privilege_type)
     from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'table_narrations' and grantee = 'authenticated'),
  array['SELECT'],
  'and only select narrations'
);
select ok(not has_function_privilege('authenticated', 'public.create_gm_proposal(uuid, uuid, uuid, text, jsonb, jsonb, jsonb)', 'execute'), 'a person cannot create a proposal');
select ok(not has_function_privilege('authenticated', 'public.approve_gm_proposal(uuid, uuid, jsonb, boolean)', 'execute'), 'nor approve one: that is the server''s, which runs its tool calls');
select ok(has_function_privilege('service_role', 'public.create_gm_proposal(uuid, uuid, uuid, text, jsonb, jsonb, jsonb)', 'execute'), 'the service role creates');
select ok(has_function_privilege('service_role', 'public.approve_gm_proposal(uuid, uuid, jsonb, boolean)', 'execute'), 'and approves');
select ok(has_function_privilege('authenticated', 'public.discard_gm_proposal(uuid)', 'execute'), 'a signed-in person can ask to discard');
select ok(not has_function_privilege('anon', 'public.discard_gm_proposal(uuid)', 'execute'), 'anon cannot');
select ok(not has_function_privilege('anon', 'public.gm_proposal_waiting(uuid)', 'execute'), 'anon cannot ask whether one waits');

-- Writing, as the function does.
set local role service_role;
create temp table made (id uuid);
grant all on made to public;
insert into made select public.create_gm_proposal(
  'a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Ana abre la puerta',
  '[{"kind":"narration","text":"La puerta cruje."}]', '[]', '{}'
);
select is((select count(*)::int from made), 1, 'a gm gets a proposal made');
select throws_ok(
  $$ select public.create_gm_proposal('a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
       'dddddddd-dddd-dddd-dddd-dddddddddddd', null, '[]', '[]', '{}') $$,
  '42501', null, 'a player cannot have one made for them'
);
select throws_ok(
  $$ select public.create_gm_proposal('a0000000-0000-0000-0000-000000000001', '0e000000-0000-0000-0000-000000000001',
       'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, '[]', '[]', '{}') $$,
  '42501', null, 'the board must be the campaign''s'
);
select throws_ok(
  $$ select public.create_gm_proposal('a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
       'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, '{"kind":"narration"}', '[]', '{}') $$,
  '23514', null, 'blocks must be a list'
);

insert into made select public.create_gm_proposal(
  'a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
  'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null,
  '[{"kind":"narration","text":"Un eco responde."}]',
  '[{"id":"c1","name":"request_roll","args":{"dice":"1d20","reason":"Oír"}}]',
  '{"t1":"Mara","t2":"Sombra"}'
);
select is(
  (select array_agg(status order by created_at, status) from public.gm_proposals),
  array['discarded', 'pending'],
  'a second proposal replaces the one that was waiting'
);
select is(
  (select count(*)::int from public.gm_proposals where status = 'pending' and decided_at is null),
  1,
  'one is waiting, with no decision date'
);

-- Reading.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.gm_proposals), 2, 'a gm reads the proposals of the table');
select is(public.gm_proposal_waiting('a0000000-0000-0000-0000-000000000001'), true, 'and knows one waits');
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.gm_proposals), 0, 'a player reads no proposal');
select is(public.gm_proposal_waiting('a0000000-0000-0000-0000-000000000001'), true, 'but learns that one waits');
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.gm_proposals), 0, 'someone outside reads none');
select is(public.gm_proposal_waiting('a0000000-0000-0000-0000-000000000001'), false, 'and learns nothing of the table');
set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is((select count(*)::int from public.gm_proposals), 0, 'the gm of another table reads none');
select throws_ok(
  $$ insert into public.gm_proposals (campaign_id, board_id, requested_by, blocks, calls)
     values ('e0000000-0000-0000-0000-000000000001', '0e000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '[]', '[]') $$,
  '42501', null, 'nobody writes a proposal directly'
);
select throws_ok(
  $$ update public.gm_proposals set status = 'approved' $$,
  '42501', null, 'nobody decides one directly'
);

-- Discarding.
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  public.discard_gm_proposal((select id from made order by id limit 1)),
  false,
  'a player cannot discard, whatever the id'
);
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(public.discard_gm_proposal(gen_random_uuid()), false, 'an id that is not a proposal says false');

-- Approving.
reset role;
set local role service_role;
create temp table pending as select id from public.gm_proposals where status = 'pending';
grant all on pending to public;
select is(
  public.approve_gm_proposal((select id from pending), 'dddddddd-dddd-dddd-dddd-dddddddddddd', '[{"kind":"narration","text":"x"}]', false),
  false,
  'a player cannot approve, not even through the service role'
);
select is((select count(*)::int from public.table_narrations), 0, 'and nothing was published');
select is(
  public.approve_gm_proposal((select id from pending), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[{"kind":"narration","text":"Un eco muy distinto."},{"kind":"speech","speakerId":"t1","text":"Quién va."}]', true),
  true,
  'a gm approves the waiting proposal with her own text'
);
select is((select count(*)::int from public.table_narrations), 0, 'no narration is written to the table of narrations');
reset role;
select is(
  (select body ->> 'text' from public.game_events where kind = 'narration'),
  'Un eco muy distinto.',
  'the narration goes to the record as she settled on it'
);
set local role service_role;
select is(
  public.approve_gm_proposal((select id from pending), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[{"kind":"narration","text":"Otra vez"}]', false),
  false,
  'approving again says false'
);
reset role;
select is((select count(*)::int from public.game_events where kind = 'narration'), 1, 'and records nothing more');
set local role service_role;
select is(
  (select status from public.gm_proposals where id = (select id from pending)),
  'approved',
  'the proposal is approved'
);

-- A proposal with only tool calls publishes no narration.
create temp table other (id uuid);
grant all on other to public;
insert into other select public.create_gm_proposal(
  'a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, '[]',
  '[{"id":"c1","name":"move_token","args":{"tokenId":"t","x":1,"y":1}}]',
  '{}'
);
select is(
  public.approve_gm_proposal((select id from other), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '[]', false),
  true,
  'a second gm approves a proposal that only moves'
);
reset role;
select is((select count(*)::int from public.game_events where kind = 'narration'), 1, 'it adds no narration');

-- What the table reads of the history: a row written before approving stopped writing it.
reset role;
insert into public.table_narrations (campaign_id, blocks, edited)
values ('a0000000-0000-0000-0000-000000000001', '[{"kind":"narration","text":"Antes."}]', false);
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.table_narrations), 1, 'a player reads what was published');
select is(public.gm_proposal_waiting('a0000000-0000-0000-0000-000000000001'), false, 'and no longer sees a proposal waiting');
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.table_narrations), 0, 'someone outside reads no narration');
select throws_ok(
  $$ insert into public.table_narrations (campaign_id, blocks, edited)
     values ('a0000000-0000-0000-0000-000000000001', '[{"kind":"narration","text":"x"}]', false) $$,
  '42501', null, 'nobody writes a narration directly'
);

-- Discarding what waits.
reset role;
set local role service_role;
create temp table waiting (id uuid);
grant all on waiting to public;
insert into waiting select public.create_gm_proposal(
  'a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, '[{"kind":"narration","text":"y"}]', '[]', '{}'
);
reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is(public.discard_gm_proposal((select id from waiting)), false, 'the gm of another table cannot discard it');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(public.discard_gm_proposal((select id from waiting)), true, 'a gm discards the waiting proposal');
select is(public.discard_gm_proposal((select id from waiting)), false, 'and cannot discard it twice');
select is(public.gm_proposal_waiting('a0000000-0000-0000-0000-000000000001'), false, 'nothing waits after that');
select is((select count(*)::int from public.table_narrations), 1, 'and nothing was published');

select * from finish();
rollback;
