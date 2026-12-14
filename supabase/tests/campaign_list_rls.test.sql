begin;
select plan(17);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com');

-- alice has a campaign made before her sandbox and one after; bob has his own table where alice plays.
insert into public.campaigns (id, owner_id, title, profile_id, kind, created_at) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Old tale', 'srd-5.2', 'campaign', '2026-12-01T10:00:00Z'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa de pruebas', 'srd-5.2', 'sandbox', '2026-12-02T10:00:00Z'),
  ('a0000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'New tale', 'srd-5.2', 'campaign', '2026-12-03T10:00:00Z'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bob''s keep', 'srd-5.2', 'campaign', '2026-12-04T10:00:00Z');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('b0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'player'),
  ('b0000000-0000-0000-0000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'player');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select count(*)::int from public.list_my_campaigns()),
  4,
  'alice lists the three she owns and the one where she plays'
);
select is(
  (select array_agg(title::text) from public.list_my_campaigns()),
  array['Mesa de pruebas', 'Bob''s keep', 'New tale', 'Old tale'],
  'the sandbox comes first and then the newest'
);
select is(
  (select role from public.list_my_campaigns() where title = 'New tale'),
  'gm',
  'the owner is the gm of her own campaign'
);
select is(
  (select role from public.list_my_campaigns() where title = 'Bob''s keep'),
  'player',
  'she plays at the table of bob'
);
select is(
  (select member_count from public.list_my_campaigns() where title = 'Bob''s keep'),
  3,
  'the member count includes everyone at the table'
);
select is(
  (select member_count from public.list_my_campaigns() where title = 'Old tale'),
  1,
  'a table of one counts one'
);
select is(
  (select kind from public.list_my_campaigns() where title = 'Mesa de pruebas'),
  'sandbox',
  'the kind tells the sandbox apart'
);

-- creating through the table itself, as the app does
select lives_ok(
  $$ insert into public.campaigns (title, profile_id, kind) values ('Fresh start', 'srd-5.2', 'campaign') $$,
  'a signed in person creates a campaign with the insert grant'
);
select is(
  (select role || ':' || member_count from public.list_my_campaigns() where title = 'Fresh start'),
  'gm:1',
  'the creator is its gm and its only member'
);
select is(
  (select title from public.list_my_campaigns() offset 1 limit 1),
  'Fresh start',
  'the new campaign is the first after the sandbox'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is(
  (select count(*)::int from public.list_my_campaigns()),
  0,
  'someone who belongs nowhere sees nothing'
);

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is(
  (select array_agg(title::text) from public.list_my_campaigns()),
  array['Bob''s keep'],
  'bob does not see the tables of alice'
);

-- the cap: bob owns one, so 19 more fit and the next is refused
select lives_ok(
  $$ insert into public.campaigns (title, profile_id, kind)
     select 'Extra ' || n, 'srd-5.2', 'campaign' from generate_series(1, 19) as n $$,
  'a person can own 20 campaigns'
);
select throws_ok(
  $$ insert into public.campaigns (title, profile_id, kind) values ('One too many', 'srd-5.2', 'campaign') $$,
  '54000',
  null,
  'the 21st campaign is refused'
);
select is(
  (select count(*)::int from public.list_my_campaigns()),
  20,
  'the refused one left no trace'
);

reset role;
set local role anon;
select throws_ok($$ select * from public.list_my_campaigns() $$, '42501', null, 'anon cannot list campaigns');

select is(
  (select proconfig from pg_proc where oid = 'public.list_my_campaigns()'::regprocedure),
  array['search_path=""'],
  'list_my_campaigns pins an empty search path'
);

select * from finish();
rollback;
