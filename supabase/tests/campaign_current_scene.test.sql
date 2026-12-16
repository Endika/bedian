begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'player@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select has_column('public', 'campaigns', 'current_scene_id', 'a campaign remembers the scene the group is in');
select col_is_null('public', 'campaigns', 'current_scene_id', 'and may be in none');
select is(
  (select current_scene_id from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  null, 'a campaign starts in no scene'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select public.campaign_set_current_scene('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001') $$,
  '42501', null, 'a player cannot say where the group is'
);

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok(
  $$ select public.campaign_set_current_scene('a0000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001') $$,
  'the game master does'
);
select is(
  (select current_scene_id::text from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  'b0000000-0000-0000-0000-000000000001', 'and it is kept, though no such scene is checked'
);
select throws_ok(
  $$ update public.campaigns set current_scene_id = null where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501', null, 'the column cannot be written from the browser'
);
select lives_ok(
  $$ select public.campaign_set_current_scene('a0000000-0000-0000-0000-000000000001', null) $$,
  'the game master may leave no scene'
);
select is(
  (select current_scene_id from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  null, 'which is kept'
);

select * from finish();
rollback;
