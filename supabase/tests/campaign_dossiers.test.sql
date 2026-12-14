begin;
select plan(37);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice owns the table and is its gm; bob is a second gm; dan is a player; carol is nobody here;
-- erin runs another table.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'gm'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select has_table('public', 'campaign_dossiers', 'the dossiers have a table');
select ok(
  (select relrowsecurity from pg_class where oid = 'public.campaign_dossiers'::regclass),
  'with row level security on'
);
select ok(has_function_privilege('authenticated', 'public.dossier_save(uuid, jsonb, int)', 'execute'), 'a signed-in person can call the save');
select ok(not has_function_privilege('anon', 'public.dossier_save(uuid, jsonb, int)', 'execute'), 'anon cannot');
select ok(not has_function_privilege('public', 'public.dossier_save(uuid, jsonb, int)', 'execute'), 'nobody gets it by default');
select ok(not has_function_privilege('anon', 'public.export_dossiers()', 'execute'), 'anon cannot export');
select ok(not has_table_privilege('authenticated', 'public.campaign_dossiers', 'insert, update, delete'), 'authenticated has no write grant on the table');
select ok(has_table_privilege('authenticated', 'public.campaign_dossiers', 'select'), 'only the select grant');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(
  public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"La mina"}', 0),
  1,
  'the gm saves a first dossier, from version 0, and it is version 1'
);
select is(
  public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"La mina 2"}', 1),
  2,
  'saving the version read gives the next one'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"Viejo"}', 1) $$,
  '40001',
  null,
  'an old version is refused'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"Otra vez"}', 0) $$,
  '40001',
  null,
  'so is a first save over a dossier that exists'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"Futuro"}', 9) $$,
  '40001',
  null,
  'and a version from the future'
);
select is(
  (select data ->> 'title' from public.campaign_dossiers where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  'La mina 2',
  'a refused save leaves the dossier as it was'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"x"}', -1) $$,
  '22023',
  null,
  'a negative version is invalid'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', null, 2) $$,
  '22023',
  null,
  'no data is invalid'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"x"}', null) $$,
  '22023',
  null,
  'no version is invalid'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '[]', 2) $$,
  '23514',
  null,
  'a dossier that is not an object is refused'
);
select lives_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', jsonb_build_object('t', repeat('x', 32000)), 2) $$,
  'a dossier of almost 32 KB is stored'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', jsonb_build_object('t', repeat('x', 33000)), 3) $$,
  '23514',
  null,
  'one past 32 KB is refused'
);
select lives_ok(
  $$ select public.dossier_save(
    'a0000000-0000-0000-0000-000000000001',
    jsonb_build_object('secrets', (
      select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'text', repeat('a', 540), 'revealWhen', ''))
      from generate_series(1, 40)
    )),
    3
  ) $$,
  'a dossier of the largest size the domain allows, 24 KB of JSON, is stored with its jsonb overhead'
);
select ok(
  (select octet_length(data::text) from public.campaign_dossiers where campaign_id = 'a0000000-0000-0000-0000-000000000001') between 24000 and 32768,
  'and it is about 24 KB'
);
select is(
  (select count(*)::int from public.campaign_dossiers),
  1,
  'the gm reads the dossier of their table, and no other'
);
select throws_ok(
  $$ update public.campaign_dossiers set data = '{}' $$,
  '42501',
  null,
  'a plain update is refused, even for the gm'
);
select throws_ok(
  $$ insert into public.campaign_dossiers (campaign_id, data) values ('e0000000-0000-0000-0000-000000000001', '{}') $$,
  '42501',
  null,
  'so is a plain insert'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  (select count(*)::int from public.campaign_dossiers),
  1,
  'a second gm reads it too'
);
select lives_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"Bob"}', 4) $$,
  'and saves it'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select count(*)::int from public.campaign_dossiers),
  0,
  'a player reads nothing'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"Dan"}', 5) $$,
  '42501',
  null,
  'a player cannot save'
);
select is(
  (select count(*)::int from public.export_dossiers()),
  0,
  'a player has no dossier to export'
);

set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is(
  (select count(*)::int from public.campaign_dossiers),
  0,
  'someone from outside reads nothing'
);
select throws_ok(
  $$ select public.dossier_save('a0000000-0000-0000-0000-000000000001', '{"title":"Carol"}', 5) $$,
  '42501',
  null,
  'and cannot save'
);

set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select is(
  public.dossier_save('e0000000-0000-0000-0000-000000000001', '{"title":"Erin"}', 0),
  1,
  'the gm of another table keeps their own'
);
select is(
  (select array_agg(campaign_id::text) from public.export_dossiers()),
  array['e0000000-0000-0000-0000-000000000001'],
  'and exports only theirs'
);

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(
  (select jsonb_agg(jsonb_build_array(campaign_id, data ->> 'title', version) order by campaign_id) from public.export_dossiers()),
  '[["a0000000-0000-0000-0000-000000000001", "Bob", 5]]'::jsonb,
  'the export holds the dossier of the tables the person runs, with its version'
);

reset role;
delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.campaign_dossiers where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  0,
  'the dossier goes with its campaign'
);
delete from auth.users where id = 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee';
select is(
  (select count(*)::int from public.campaign_dossiers),
  0,
  'and with the person who owns it'
);

select * from finish();
rollback;
