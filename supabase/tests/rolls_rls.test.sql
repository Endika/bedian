begin;
select plan(58);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('b0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'Bob''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

create function public.tmp_roll(p_actor uuid, p_campaign uuid, p_key uuid default gen_random_uuid())
returns void language sql as $$
  insert into public.rolls (campaign_id, actor_id, spec, outcome, total, success, anim_seed, request_key)
  values (p_campaign, p_actor, '1d20', '{"dice":[],"total":7,"success":null,"hit":null}', 7, null, 123, p_key);
$$;

select has_index('public', 'rolls', 'rolls_campaign_created_idx', 'rolls are indexed by campaign and date');
select matches(
  (select prosrc from pg_proc where oid = 'public.rolls_check_insert()'::regprocedure),
  'pg_advisory_xact_lock',
  'the limits are checked under an advisory lock'
);
select matches(
  (select qual from pg_policies where tablename = 'rolls' and policyname = 'rolls_select_member'),
  'my_campaign_ids',
  'reading goes through my_campaign_ids'
);
select is(
  (select count(*)::int from pg_policies where tablename = 'rolls'),
  1,
  'the only policy is the read one'
);
select is(
  (select array_agg(privilege_type::text order by privilege_type)
     from information_schema.role_table_grants
    where table_name = 'rolls' and table_schema = 'public' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated can only select'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_name = 'rolls' and table_schema = 'public' and grantee in ('anon', 'public')),
  0,
  'anon and public have no grants'
);
select ok(
  not has_function_privilege('authenticated', 'public.rolls_check_insert()', 'execute'),
  'authenticated cannot run the insert check'
);
select ok(
  not has_function_privilege('anon', 'public.export_rolls()', 'execute'),
  'anon cannot export rolls'
);

-- The function writes as service_role.
set local role service_role;

select lives_ok(
  $$ select public.tmp_roll('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', '11111111-1111-4111-8111-111111111111') $$,
  'the service role stores a roll of a member'
);
select lives_ok(
  $$ select public.tmp_roll('dddddddd-dddd-dddd-dddd-dddddddddddd', 'a0000000-0000-0000-0000-000000000001') $$,
  'the service role stores a roll of a player'
);
select lives_ok(
  $$ select public.tmp_roll('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001') $$,
  'the service role stores a roll in another campaign'
);
select throws_ok(
  $$ select public.tmp_roll('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', '11111111-1111-4111-8111-111111111111') $$,
  '23505',
  null,
  'the same request key cannot roll twice in a campaign'
);
select lives_ok(
  $$ select public.tmp_roll('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001', '11111111-1111-4111-8111-111111111111') $$,
  'the same request key is free in another campaign'
);
select throws_ok(
  $$ select public.tmp_roll('cccccccc-cccc-cccc-cccc-cccccccccccc', 'a0000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'a roll of someone who is not a member is refused even for the service role'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, purpose, outcome, total, anim_seed, request_key)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', repeat('x', 81), '{}', 1, 1, gen_random_uuid()) $$,
  '23514',
  null,
  'the purpose is at most 80 characters'
);
select lives_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, purpose, outcome, total, anim_seed, request_key)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', repeat('ñ', 80), '{}', 1, 1, gen_random_uuid()) $$,
  'a purpose of 80 characters fits'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', repeat('1', 65), '{}', 1, 1, gen_random_uuid()) $$,
  '23514',
  null,
  'the notation is at most 64 characters'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 1, 4294967296, gen_random_uuid()) $$,
  '23514',
  null,
  'the animation seed is at most 32 bits'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 1, -1, gen_random_uuid()) $$,
  '23514',
  null,
  'the animation seed is not negative'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, visibility)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 1, 1, gen_random_uuid(), 'secret') $$,
  '23514',
  null,
  'the visibility is public or gm'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, source)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 1, 1, gen_random_uuid(), 'client') $$,
  '23514',
  null,
  'the source is server, ai or physical'
);

reset role;

-- A roll cannot be rewritten, not even by a role that may update the table.
select throws_ok(
  $$ update public.rolls set outcome = '{"dice":[],"total":20,"success":null,"hit":null}'
      where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the outcome cannot be updated'
);
select throws_ok(
  $$ update public.rolls set total = 20 where request_key = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'the total cannot be updated'
);
select throws_ok(
  $$ update public.rolls set success = true where request_key = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'the verdict cannot be updated'
);
select throws_ok(
  $$ update public.rolls set anim_seed = 5 where request_key = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'the animation seed cannot be updated'
);
select throws_ok(
  $$ update public.rolls set spec = '1d4' where request_key = '11111111-1111-4111-8111-111111111111' $$,
  '42501',
  null,
  'the notation cannot be updated'
);
select throws_ok(
  $$ update public.rolls set campaign_id = 'b0000000-0000-0000-0000-000000000001' where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the campaign id cannot be updated'
);
select throws_ok(
  $$ update public.rolls set actor_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the actor id cannot be updated'
);
select throws_ok(
  $$ update public.rolls set created_at = now() - interval '3 days' where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the created at cannot be updated'
);
select throws_ok(
  $$ update public.rolls set visibility = 'gm' where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the visibility cannot be updated'
);
select throws_ok(
  $$ update public.rolls set source = 'ai' where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the source cannot be updated'
);
select throws_ok(
  $$ update public.rolls set request_key = gen_random_uuid() where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the request key cannot be updated'
);
select throws_ok(
  $$ update public.rolls set actor_token_id = gen_random_uuid() where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the actor token id cannot be updated'
);
select throws_ok(
  $$ update public.rolls set purpose = 'changed' where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the purpose cannot be updated'
);
select throws_ok(
  $$ update public.rolls set commitment = 'abc' where request_key = '11111111-1111-4111-8111-111111111111' and campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'the commitment cannot be updated'
);
set local role service_role;
select throws_ok(
  $$ update public.rolls set purpose = 'changed' where campaign_id = 'a0000000-0000-0000-0000-000000000001' $$,
  '42501',
  null,
  'not even the service role can rewrite a row'
);
reset role;

-- Alice is a member of the first campaign.
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select count(*)::int from public.rolls),
  3,
  'a member reads the rolls of their campaign, and only those'
);
select is(
  (select count(*)::int from public.rolls where campaign_id = 'b0000000-0000-0000-0000-000000000001'),
  0,
  'a member cannot read the rolls of another campaign'
);
select throws_ok(
  $$ insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key)
     values ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20', '{}', 20, 1, gen_random_uuid()) $$,
  '42501',
  null,
  'a member cannot insert a roll by hand'
);
select throws_ok(
  $$ update public.rolls set total = 20 $$,
  '42501',
  null,
  'a member cannot update a roll'
);
select throws_ok(
  $$ delete from public.rolls $$,
  '42501',
  null,
  'a member cannot delete a roll'
);
select is(
  (select count(*)::int from jsonb_array_elements(public.export_rolls())),
  2,
  'the export holds only the rolls the person made'
);
select is(
  (select (public.export_rolls() -> 0 ->> 'actor_id')),
  'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  'and they are theirs'
);

set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.rolls), 0, 'someone outside every campaign reads no rolls');
select is(public.export_rolls(), '[]'::jsonb, 'and exports none');

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.rolls), 3, 'a player reads the rolls of the campaign');
select is((select count(*)::int from jsonb_array_elements(public.export_rolls())), 1, 'and exports only their own');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select count(*) from public.rolls $$, '42501', null, 'anonymous cannot read rolls');

reset role;

-- Limits: 60 rolls a minute per person.
set local role service_role;
select lives_ok(
  $$ select public.tmp_roll('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001') from generate_series(1, 58) $$,
  'a person can roll up to the limit in a minute'
);
select throws_ok(
  $$ select public.tmp_roll('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001') $$,
  '53400',
  null,
  'the 61st roll in a minute is refused'
);
select lives_ok(
  $$ select public.tmp_roll('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001') $$,
  'the limit is per person'
);
reset role;
alter table public.rolls disable trigger rolls_immutable;
update public.rolls set created_at = now() - interval '2 minutes'
  where actor_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
alter table public.rolls enable trigger rolls_immutable;
set local role service_role;
select lives_ok(
  $$ select public.tmp_roll('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001') $$,
  'a minute later the person can roll again'
);
reset role;

-- Limits: 50 000 rolls per campaign.
alter table public.rolls disable trigger rolls_check_insert;
insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key, created_at)
select 'a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', '1d20', '{}', 1, 1,
       gen_random_uuid(), now() - interval '1 day'
  from generate_series(1, 50000 - (select count(*)::int from public.rolls where campaign_id = 'a0000000-0000-0000-0000-000000000001'));
alter table public.rolls enable trigger rolls_check_insert;
select is(
  (select count(*)::int from public.rolls where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  50000,
  'the campaign is at the limit'
);
set local role service_role;
select throws_ok(
  $$ select public.tmp_roll('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001') $$,
  '54000',
  null,
  'the 50 001st roll of a campaign is refused'
);
select lives_ok(
  $$ select public.tmp_roll('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'b0000000-0000-0000-0000-000000000001', gen_random_uuid()) $$,
  'another campaign is not affected'
);
reset role;

-- Cascades.
delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.rolls where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  0,
  'deleting a campaign deletes its rolls'
);
select ok(
  (select count(*) from public.rolls where actor_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') > 0,
  'the rolls of another campaign stay'
);
delete from auth.users where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select is(
  (select count(*)::int from public.rolls where actor_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'),
  0,
  'deleting an account deletes its rolls'
);

select * from finish();
rollback;
