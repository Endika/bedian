begin;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0e000000-0000-0000-0000-000000000001', 'e0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);

set local role service_role;
create temp table made (id uuid);
grant all on made to public;
insert into made select public.create_gm_proposal(
  'a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, '[{"kind":"narration","text":"Hola"}]', '[]', '{}');
select public.approve_gm_proposal((select id from made), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '[{"kind":"narration","text":"Hola"}]', false);
select public.create_gm_proposal(
  'a0000000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-000000000001',
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, '[{"kind":"narration","text":"Otra"}]', '[]', '{}');
select public.create_gm_proposal(
  'e0000000-0000-0000-0000-000000000001', '0e000000-0000-0000-0000-000000000001',
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', null, '[{"kind":"narration","text":"Erin"}]', '[]', '{}');
select public.approve_gm_proposal((select id from public.gm_proposals where campaign_id = 'e0000000-0000-0000-0000-000000000001'),
  'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '[{"kind":"narration","text":"Erin"}]', false);
reset role;

-- Approving no longer writes a narration, so the history is made of rows written directly.
insert into public.table_narrations (campaign_id, blocks, edited) values
  ('a0000000-0000-0000-0000-000000000001', '[{"kind":"narration","text":"Hola"}]', false),
  ('e0000000-0000-0000-0000-000000000001', '[{"kind":"narration","text":"Erin"}]', false);

select ok(not has_function_privilege('anon', 'public.export_gm_proposals()', 'execute'), 'anon cannot export proposals');
select ok(not has_function_privilege('anon', 'public.export_table_narrations()', 'execute'), 'nor narrations');
select ok(has_function_privilege('authenticated', 'public.export_gm_proposals()', 'execute'), 'a signed-in person can ask for theirs');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.export_gm_proposals()), 2, 'a gm exports the proposals of their table, decided or not');
select is((select count(*)::int from public.export_table_narrations()), 1, 'and its narrations');
select is(
  (select array_agg(distinct campaign_id::text) from public.export_gm_proposals()),
  array['a0000000-0000-0000-0000-000000000001'],
  'and nothing of another table'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.export_gm_proposals()), 0, 'a player exports no proposal');
select is((select count(*)::int from public.export_table_narrations()), 0, 'and no narration: the gm wrote them');

set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is((select count(*)::int from public.export_table_narrations()), 1, 'another gm exports only their own narrations');
reset role;

set local role service_role;
select public.delete_account_of('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
reset role;
select is((select count(*)::int from public.gm_proposals where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'deleting the account deletes its proposals');
select is((select count(*)::int from public.table_narrations where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'and its narrations');
select is((select count(*)::int from public.gm_proposals), 1, 'and leaves other tables'' proposals');
select is((select count(*)::int from public.table_narrations), 1, 'and narrations');

select * from finish();
rollback;
