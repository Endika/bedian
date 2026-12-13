begin;
select plan(24);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

insert into public.ai_calls (user_id, campaign_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 'gm', 'm', 10, 5, 1234, 800),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 'tool', 'm', 1, 1, 1, 1),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 'companion', 'm', 2, 2, 2, 2);

select has_index('public', 'ai_calls', 'ai_calls_user_day_idx', 'calls are indexed by person and date');
select is((select count(*)::int from pg_policies where tablename = 'ai_calls'), 1, 'the only policy is the read one');
select is(
  (select cache_read_tokens + cache_write_tokens from public.ai_calls where cost_microusd = 1234),
  0,
  'the cache counts default to zero'
);
select is(
  (select data_type::text from information_schema.columns
    where table_name = 'ai_calls' and column_name = 'cost_microusd'),
  'bigint',
  'the cost is an integer'
);
select throws_ok(
  $$ insert into public.ai_calls (user_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'player', 'm', 1, 1, 1, 1) $$,
  '23514', null, 'the role is one of the three'
);
select throws_ok(
  $$ insert into public.ai_calls (user_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 'm', -1, 1, 1, 1) $$,
  '23514', null, 'tokens are not negative'
);
select throws_ok(
  $$ insert into public.ai_calls (user_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 'm', 1, 1, -1, 1) $$,
  '23514', null, 'the cost is not negative'
);

select ok(not has_function_privilege('authenticated', 'public.ai_spent(uuid, timestamptz, timestamptz)', 'execute'), 'authenticated cannot ask for the sums');
select ok(has_function_privilege('service_role', 'public.ai_spent(uuid, timestamptz, timestamptz)', 'execute'), 'the service role can');

update public.ai_calls set created_at = '2026-12-01 00:00:00+00' where cost_microusd = 1234;
update public.ai_calls set created_at = '2026-12-01 23:59:59.999999+00' where cost_microusd = 1;
update public.ai_calls set created_at = '2026-12-02 00:00:00+00' where cost_microusd = 2;
select is(public.ai_spent('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01 00:00:00+00', '2026-12-02 00:00:00+00'), 1235::bigint, 'the day includes its first instant and its last microsecond');
select is(public.ai_spent('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '2026-12-01 00:00:01+00', '2026-12-02 00:00:00+00'), 1::bigint, 'the start is included and not before');
select is(public.ai_spent('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '2026-12-01 00:00:00+00', '2026-12-02 00:00:00+00'), 0::bigint, 'the end is excluded and nobody else''s counts');
select is(public.ai_spent(null, '2026-12-01 00:00:00+00', '2026-12-03 00:00:00+00'), 1237::bigint, 'null adds up everybody');
select is(public.ai_spent(null, '2027-01-01 00:00:00+00', '2027-02-01 00:00:00+00'), 0::bigint, 'nothing is zero, not null');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.ai_calls), 2, 'a person reads their own calls');
select is((select sum(cost_microusd)::int from public.ai_calls), 1235, 'and only theirs add up');
select throws_ok(
  $$ insert into public.ai_calls (user_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms)
     values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm', 'm', 1, 1, 0, 1) $$,
  '42501', null, 'nobody inserts from the browser'
);
select throws_ok($$ update public.ai_calls set cost_microusd = 0 $$, '42501', null, 'nor updates');
select throws_ok($$ delete from public.ai_calls $$, '42501', null, 'nor deletes');

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*)::int from public.ai_calls), 1, 'someone else reads only their own');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';
select throws_ok($$ select count(*) from public.ai_calls $$, '42501', null, 'anonymous cannot read calls');

reset role;
delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001';
select is(
  (select count(*)::int from public.ai_calls where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  2,
  'deleting a campaign keeps the spend'
);
delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is(
  (select count(*)::int from public.ai_calls where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  0,
  'deleting the account deletes its calls'
);
select is((select count(*)::int from public.ai_calls), 1, 'and nobody else''s');

select * from finish();
rollback;
