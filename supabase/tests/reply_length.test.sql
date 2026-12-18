begin;
select plan(16);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- alice owns the table and is its gm; bob is a second gm; dan is a player.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'gm'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select has_column('public', 'campaigns', 'reply_length', 'a campaign has a reply length');
select col_not_null('public', 'campaigns', 'reply_length', 'and it is never null');
select is(
  (select reply_length from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'breve',
  'a new table has brief replies'
);
select throws_ok(
  $$ update public.campaigns set reply_length = 'largo' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'only brief, normal and detailed are lengths'
);
select ok(has_function_privilege('authenticated', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'a signed-in person can call the setter with a length');
select ok(not has_function_privilege('anon', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'anon cannot');
select ok(not has_function_privilege('public', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'nobody gets it by default');
select hasnt_function('public', 'set_campaign_settings', array['uuid', 'text', 'text', 'text[]', 'text[]', 'boolean', 'text'], 'the setter of seven arguments is gone, so a call is never ambiguous');

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'm', 'detallado') $$,
  '42501',
  null,
  'a player cannot change the length'
);
select throws_ok(
  $$ update public.campaigns set reply_length = 'detallado' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'nor with a plain update'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'm', 'detallado') ->> 'reply_length',
  'detallado',
  'a gm changes the length and gets the stored one back'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'ft') ->> 'reply_length',
  'detallado',
  'a call from before the length keeps it'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'm', 'largo') $$,
  '23514',
  null,
  'the setter refuses a length that is not one'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, null, 'normal') ->> 'distance_unit',
  'ft',
  'a length alone leaves the unit as it was'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select reply_length from public.export_campaigns() where title = 'Alice''s table'),
  'normal',
  'the export carries the length'
);

reset role;
select is(
  (select reply_length from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'normal',
  'and the table has it stored'
);

select * from finish();
rollback;
