begin;
select plan(18);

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

select has_column('public', 'campaigns', 'distance_unit', 'a campaign has a distance unit');
select col_not_null('public', 'campaigns', 'distance_unit', 'and it is never null');
select is(
  (select distance_unit from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'm',
  'a new table counts in metres'
);
select throws_ok(
  $$ update public.campaigns set distance_unit = 'yd' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'only metres and feet are units'
);
select ok(has_function_privilege('authenticated', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'a signed-in person can call the setter with a unit');
select ok(not has_function_privilege('anon', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'anon cannot');
select ok(not has_function_privilege('public', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'nobody gets it by default');
select hasnt_function('public', 'set_campaign_settings', array['uuid', 'text', 'text', 'text[]', 'text[]', 'boolean'], 'the setter of six arguments is gone, so a call is never ambiguous');

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'ft') $$,
  '42501',
  null,
  'a player cannot change the unit'
);
select throws_ok(
  $$ update public.campaigns set distance_unit = 'ft' where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'nor with a plain update'
);
select is(
  (select distance_unit from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'm',
  'a player reads the unit as it was'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'ft') ->> 'distance_unit',
  'ft',
  'a gm changes the unit and gets the stored one back'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'heroe', 'ia', '{}', '{}', false) ->> 'distance_unit',
  'ft',
  'a call that leaves the unit out keeps it'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'yd') $$,
  '23514',
  null,
  'the setter refuses a unit that is not one'
);
select is(
  (select distance_unit from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'ft',
  'and the stored unit stays'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'm') ->> 'distance_unit',
  'm',
  'the gm goes back to metres'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select distance_unit from public.export_campaigns() where title = 'Alice''s table'),
  'm',
  'the export carries the unit'
);

reset role;
select is(
  (select distance_unit from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'm',
  'and the table has it stored'
);

select * from finish();
rollback;
