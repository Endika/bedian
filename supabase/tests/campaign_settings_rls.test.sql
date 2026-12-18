begin;
select plan(56);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice owns the table and is its gm; bob is a second gm; dan is a player; carol is nobody here;
-- erin owns another table.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'gm'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select has_column('public', 'campaigns', 'play_mode', 'a campaign has a play mode');
select has_column('public', 'campaigns', 'gm_mode', 'a campaign has a gm mode');
select has_column('public', 'campaigns', 'lines', 'a campaign has lines');
select has_column('public', 'campaigns', 'veils', 'a campaign has veils');
select has_column('public', 'campaigns', 'romance', 'a campaign has a romance flag');
select is(
  (select play_mode from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'normal',
  'a new table plays on normal'
);
select is(
  (select gm_mode from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'ia',
  'a new table is run by the AI'
);
select is(
  (select lines from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  '{}'::text[],
  'a new table has no lines'
);
select is(
  (select veils from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  '{}'::text[],
  'a new table has no veils'
);
select is(
  (select romance from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  false,
  'a new table keeps romance off'
);
select ok(has_function_privilege('authenticated', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'a signed-in person can call the setter');
select ok(not has_function_privilege('anon', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'anon cannot call it');
select ok(not has_function_privilege('public', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'nobody gets it by default');
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.column_privileges where table_schema = 'public' and table_name = 'campaigns' and grantee = 'authenticated' and privilege_type = 'UPDATE'),
  array['title'],
  'authenticated can still update only the title'
);
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'humano', '{}', '{}', true) $$,
  '42501',
  null,
  'a player cannot change the settings'
);
select throws_ok(
  $$ update public.campaigns set play_mode = 'heroe' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'nor with a plain update'
);
select is(
  (select play_mode from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'normal',
  'a player reads the settings as they were'
);
select is(
  (select count(*)::int from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001' and lines = '{}' and veils = '{}' and not romance and gm_mode = 'ia'),
  1,
  'a player can select every new column'
);
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'humano', '{}', '{}', true) $$,
  '42501',
  null,
  'someone who is not at the table cannot change them'
);
select is(
  (select count(*)::int from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  0,
  'and does not see the table'
);
set local request.jwt.claims = '{"sub":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee","role":"authenticated"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'humano', '{}', '{}', true) $$,
  '42501',
  null,
  'the gm of another table cannot'
);
select throws_ok(
  $$ select public.set_campaign_settings('00000000-0000-0000-0000-00000000dead', 'normal', 'ia', '{}', '{}', false) $$,
  '42501',
  null,
  'a table that does not exist answers the same'
);
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', null, 'ia', '{}', '{}', false) $$,
  '42501',
  null,
  'a null play mode is not an answer'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', null, '{}', '{}', false) $$,
  '42501',
  null,
  'a null gm mode is not an answer'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', null, '{}', false) $$,
  '42501',
  null,
  'a null lines is not an answer'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', null, false) $$,
  '42501',
  null,
  'a null veils is not an answer'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', null) $$,
  '42501',
  null,
  'a null romance is not an answer'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'humano', array['spiders', 'war'], array['torture'], true),
  '{"play_mode":"heroe","gm_mode":"humano","lines":["spiders","war"],"veils":["torture"],"romance":true,"distance_unit":"m","reply_length":"breve","bar_colors":["#c93c3c","#3f9d57","#3b78d4"]}'::jsonb,
  'the gm changes every setting and gets the stored ones back'
);
select is(
  (select play_mode || ':' || gm_mode || ':' || romance from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'heroe:humano:true',
  'and they are stored'
);
select is(
  (select lines from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  array['spiders', 'war'],
  'with the lines in order'
);
select is(
  (select veils from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  array['torture'],
  'and the veils'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'facil', 'copiloto', array['  spiders  ', '', '   ', 'war', 'spiders', 'war ', 'fire'], array[' a ', 'a', 'b'], false) -> 'lines',
  '["spiders","war","fire"]'::jsonb,
  'items are trimmed, empty ones and repeats dropped, in first-seen order'
);
select is(
  (select veils from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  array['a', 'b'],
  'the same goes for veils'
);
select is(
  (select play_mode || ':' || gm_mode || ':' || romance from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'facil:copiloto:false',
  'and the other values changed with them'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false) -> 'lines',
  '[]'::jsonb,
  'the gm clears the lists'
);
select is(
  (select lines from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  '{}'::text[],
  'and they are empty'
);
select is(
  (public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', array[repeat('x', 120)], array[' ' || repeat('y', 120) || ' '], false) -> 'veils' ->> 0) = repeat('y', 120),
  true,
  'a 120-character item is accepted, also with spaces around it'
);
select is(
  (public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', array(select 'l' || g from generate_series(1, 10) g), '{}', false) -> 'lines' ->> 9),
  'l10',
  'ten lines are accepted'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', array['a','a','a','a','a','a','a','a','a','a','a','b'], '{}', false) -> 'lines',
  '["a","b"]'::jsonb,
  'eleven items that shrink to two are accepted'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'wild', 'ia', '{}', '{}', false) $$,
  '23514',
  null,
  'an unknown play mode is rejected'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', '', 'ia', '{}', '{}', false) $$,
  '23514',
  null,
  'an empty play mode is rejected'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'robot', '{}', '{}', false) $$,
  '23514',
  null,
  'an unknown gm mode is rejected'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', array(select 'l' || g from generate_series(1, 11) g), '{}', false) $$,
  '23514',
  null,
  'eleven lines are rejected'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', array(select 'v' || g from generate_series(1, 11) g), false) $$,
  '23514',
  null,
  'eleven veils are rejected'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', array[repeat('x', 121)], '{}', false) $$,
  '23514',
  null,
  'a 121-character line is rejected'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', array[repeat('x', 121)], false) $$,
  '23514',
  null,
  'a 121-character veil is rejected'
);
select is(
  (select lines from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  array['a', 'b'],
  'rejected calls changed nothing'
);
select throws_ok(
  $$ update public.campaigns set lines = array['x'] where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'even the owner cannot write lines with a plain update'
);
select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'ia', array['spiders'], array['gore'], true);
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select play_mode || ':' || romance from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'heroe:true',
  'a player reads the new settings'
);
select is(
  (select lines || veils from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  array['spiders', 'gore'],
  'and the lists'
);
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false) ->> 'play_mode',
  'normal',
  'a gm who does not own the table changes them'
);
select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'ia', array['spiders'], array['gore'], true);
select is(
  (select count(*)::int from public.export_campaigns() where title = 'Alice''s table' and play_mode = 'heroe' and gm_mode = 'ia' and lines = array['spiders'] and veils = array['gore'] and romance),
  1,
  'export_campaigns includes the settings'
);
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'ia', '{}', '{}', true) $$,
  '42501',
  null,
  'anon cannot change the settings'
);
select throws_ok(
  $$ select lines from public.campaigns $$,
  '42501',
  null,
  'anon cannot read them'
);
reset role;
insert into public.campaigns (owner_id, title, profile_id, kind) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Direct', 'srd-5.2', 'campaign');
select throws_ok(
  $$ update public.campaigns set lines = array['ok', null] where title = 'Direct' $$,
  '23514',
  null,
  'a null item inside a list is refused by the table'
);
select throws_ok(
  $$ update public.campaigns set veils = array['  '] where title = 'Direct' $$,
  '23514',
  null,
  'so is a blank item'
);

select * from finish();
rollback;
