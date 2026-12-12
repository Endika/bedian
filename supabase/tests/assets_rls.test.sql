begin;
select plan(53);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'eve@example.com');

create function public.tmp_asset(
  p_owner uuid, p_id uuid, p_bytes int default 1000, p_kind text default 'image', p_ext text default 'webp'
) returns void language sql as $$
  insert into public.assets (id, owner_id, key, kind, bytes, width, height)
  values (p_id, p_owner, 'u/' || p_owner || '/' || p_id || '.' || p_ext, p_kind, p_bytes, 100, 50);
$$;

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('a0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'player');
insert into public.boards (id, campaign_id, map_snapshot, schema_version, background_asset_id) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001',
   '{"edges":"EQ==","zones":[],"tokens":[]}', 1, '11111111-1111-4111-8111-111111111111'),
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001',
   '{"edges":"EQ==","zones":[],"tokens":[]}', 1, 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5'),
  ('0a000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000001',
   '{"edges":"EQ==","zones":[],"tokens":[]}', 1, '11111111-1111-4111-8111-111111111112');

select has_index('public', 'assets', 'assets_owner_idx', 'assets are indexed by owner');
select is(
  (select count(*)::int from pg_policies where tablename = 'assets'),
  1,
  'the only policy is the read one'
);
select is(
  (select array_agg(privilege_type::text) from information_schema.role_table_grants
    where table_name = 'assets' and table_schema = 'public' and grantee = 'anon'),
  null,
  'anon has no table grants'
);
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.column_privileges
    where table_name = 'assets' and table_schema = 'public' and grantee = 'authenticated'
      and privilege_type = 'SELECT'),
  array['bytes', 'created_at', 'height', 'id', 'kind', 'owner_id', 'status', 'width'],
  'authenticated reads every column but the key'
);
select is(
  (select count(*)::int from information_schema.column_privileges
    where table_name = 'assets' and table_schema = 'public' and grantee = 'authenticated'
      and privilege_type <> 'SELECT'),
  0,
  'authenticated can do nothing but select'
);
select ok(not has_function_privilege('authenticated', 'public.assets_visible(uuid, uuid[])', 'execute'), 'authenticated cannot ask who sees what');
select ok(has_function_privilege('service_role', 'public.assets_visible(uuid, uuid[])', 'execute'), 'the service role can');
select ok(not has_function_privilege('anon', 'public.export_assets()', 'execute'), 'anon cannot export files');
select ok(not has_function_privilege('authenticated', 'public.assets_check_insert()', 'execute'), 'authenticated cannot run the insert check');

set local role service_role;

select lives_ok(
  $$ select public.tmp_asset('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111') $$,
  'the service role stores a pending file'
);
select is(
  (select status from public.assets where id = '11111111-1111-4111-8111-111111111111'),
  'pending',
  'it starts pending'
);
select lives_ok(
  $$ select public.tmp_asset('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111112', 1000, 'image', 'jpg') $$,
  'a JPEG key is accepted'
);
select lives_ok(
  $$ select public.tmp_asset('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 60000, 'portrait') $$,
  'a portrait of 60000 bytes fits'
);
select throws_ok(
  $$ select public.tmp_asset('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222223', 60001, 'portrait') $$,
  '23514', null, 'a portrait of 60001 bytes does not'
);
select lives_ok(
  $$ select public.tmp_asset('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222224', 600000) $$,
  'an image of 600000 bytes fits'
);
select throws_ok(
  $$ select public.tmp_asset('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222225', 600001) $$,
  '23514', null, 'an image of 600001 bytes does not'
);
select throws_ok(
  $$ select public.tmp_asset('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222226', 0) $$,
  '23514', null, 'an empty file does not'
);
select throws_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height)
     values ('33333333-3333-4333-8333-333333333333', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
             'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/33333333-3333-4333-8333-333333333333.webp', 'image', 10, 1, 1) $$,
  '23514', null, 'a key under someone else''s prefix is refused'
);
select throws_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height)
     values ('33333333-3333-4333-8333-333333333334', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
             'u/cccccccc-cccc-cccc-cccc-cccccccccccc/other.webp', 'image', 10, 1, 1) $$,
  '23514', null, 'a key that is not named after the id is refused'
);
select throws_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height)
     values ('33333333-3333-4333-8333-333333333335', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
             'u/cccccccc-cccc-cccc-cccc-cccccccccccc/33333333-3333-4333-8333-333333333335.svg', 'image', 10, 1, 1) $$,
  '23514', null, 'an extension that is not webp or jpg is refused'
);
select throws_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height)
     values ('33333333-3333-4333-8333-333333333336', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
             'u/cccccccc-cccc-cccc-cccc-cccccccccccc/33333333-3333-4333-8333-333333333336.webp', 'video', 10, 1, 1) $$,
  '23514', null, 'the kind is image or portrait'
);
select throws_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height)
     values ('33333333-3333-4333-8333-333333333337', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
             'u/cccccccc-cccc-cccc-cccc-cccccccccccc/33333333-3333-4333-8333-333333333337.webp', 'image', 10, 2561, 1) $$,
  '23514', null, 'a side is at most 2560'
);
select throws_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height)
     values ('33333333-3333-4333-8333-333333333338', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
             'u/cccccccc-cccc-cccc-cccc-cccccccccccc/33333333-3333-4333-8333-333333333338.webp', 'image', 10, 1, 0) $$,
  '23514', null, 'a side is at least 1'
);
select lives_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height, status, created_at)
     values ('33333333-3333-4333-8333-333333333339', 'cccccccc-cccc-cccc-cccc-cccccccccccc',
             'u/cccccccc-cccc-cccc-cccc-cccccccccccc/33333333-3333-4333-8333-333333333339.webp', 'image', 10, 1, 1,
             'ready', now() - interval '3 days') $$,
  'a row can be inserted with a made-up status and date'
);
select is(
  (select status from public.assets where id = '33333333-3333-4333-8333-333333333339'),
  'pending',
  'but it always starts pending'
);
select ok(
  (select created_at > now() - interval '1 minute' from public.assets where id = '33333333-3333-4333-8333-333333333339'),
  'and its date is the server''s'
);

-- Quotas: 300 files, 100 MB.
insert into public.assets (id, owner_id, key, kind, bytes, width, height)
select g, 'cccccccc-cccc-cccc-cccc-cccccccccccc',
       'u/cccccccc-cccc-cccc-cccc-cccccccccccc/' || g || '.webp', 'image', 100, 1, 1
from (select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid as g from generate_series(1, 298) n) s;
select is((select count(*)::int from public.assets where owner_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'), 299, 'the person has 299 files');
select lives_ok(
  $$ select public.tmp_asset('cccccccc-cccc-cccc-cccc-cccccccccccc', '44444444-4444-4444-8444-444444444444') $$,
  'the 300th fits'
);
select throws_ok(
  $$ select public.tmp_asset('cccccccc-cccc-cccc-cccc-cccccccccccc', '44444444-4444-4444-8444-444444444445') $$,
  '54000', null, 'the 301st does not'
);
select lives_ok(
  $$ select public.tmp_asset('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '55555555-5555-4555-8555-555555555555') $$,
  'another person is not affected'
);

reset role;
delete from public.assets where owner_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
set local role service_role;
insert into public.assets (id, owner_id, key, kind, bytes, width, height)
select g, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
       'u/bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb/' || g || '.webp', 'image', 600000, 1, 1
from (select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid as g from generate_series(1001, 1166) n) s;
select lives_ok(
  $$ select public.tmp_asset('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '66666666-6666-4666-8666-666666666662', 400000) $$,
  'bytes up to exactly 100 MB fit'
);
select throws_ok(
  $$ select public.tmp_asset('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '66666666-6666-4666-8666-666666666663', 1) $$,
  '54000', null, 'one byte over 100 MB does not'
);

-- The only change a row may have is pending to ready.
select lives_ok(
  $$ update public.assets set status = 'ready' where id = '11111111-1111-4111-8111-111111111111' $$,
  'the function marks a file as ready'
);
select throws_ok(
  $$ update public.assets set status = 'pending' where id = '11111111-1111-4111-8111-111111111111' $$,
  '42501', null, 'a ready file never goes back'
);
select throws_ok(
  $$ update public.assets set bytes = 5 where id = '11111111-1111-4111-8111-111111111112' $$,
  '42501', null, 'the size cannot be rewritten'
);
select throws_ok(
  $$ update public.assets set status = 'ready', key = key || 'x' where id = '11111111-1111-4111-8111-111111111112' $$,
  '42501', null, 'nor the key, even together with the status'
);

reset role;

-- Reading: the owner's rows and the signing function.
select is(
  (select count(*)::int from public.assets_visible('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['11111111-1111-4111-8111-111111111111', '11111111-1111-4111-8111-111111111112']::uuid[])),
  1,
  'the signing function returns only ready files of the person'
);
select is(
  (select count(*)::int from public.assets_visible('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', array['11111111-1111-4111-8111-111111111111']::uuid[])),
  1,
  'and, for a board of a campaign they are in, the background that its game master uploaded'
);
select is(
  (select count(*)::int from public.assets_visible('cccccccc-cccc-cccc-cccc-cccccccccccc', array['11111111-1111-4111-8111-111111111111']::uuid[])),
  0,
  'but nothing to someone outside the campaign'
);
select is(
  (select count(*)::int from public.assets_visible('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', array['11111111-1111-4111-8111-111111111112']::uuid[])),
  0,
  'and nothing of a file that is not ready, even as a background'
);
select lives_ok(
  $$ select public.tmp_asset('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5') $$,
  'a player uploads a file'
);
select lives_ok(
  $$ update public.assets set status = 'ready' where id = 'e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5' $$,
  'and it becomes ready'
);
select is(
  (select count(*)::int from public.assets_visible('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['e5e5e5e5-e5e5-4e5e-8e5e-e5e5e5e5e5e5']::uuid[])),
  0,
  'the game master does not get a player''s file just because a board names it'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.assets), 3, 'a person reads their own rows');
select throws_ok($$ select key from public.assets $$, '42501', null, 'but not the key column');
select throws_ok(
  $$ insert into public.assets (id, owner_id, key, kind, bytes, width, height)
     values ('88888888-8888-4888-8888-888888888888', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
             'u/aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa/88888888-8888-4888-8888-888888888888.webp', 'image', 10, 1, 1) $$,
  '42501', null, 'nor insert by hand'
);
select throws_ok($$ update public.assets set status = 'ready' $$, '42501', null, 'nor update');
select throws_ok($$ delete from public.assets $$, '42501', null, 'nor delete');
select is((select count(*)::int from jsonb_array_elements(public.export_assets())), 3, 'the export lists their files');
select is(
  (select (public.export_assets() -> 0) ? 'key'),
  false,
  'without the key'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.assets), 0, 'someone else reads none of them');
select is(public.export_assets(), '[]'::jsonb, 'and exports none');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select count(*) from public.assets $$, '42501', null, 'anonymous cannot read files');

reset role;
select * from finish();
rollback;
