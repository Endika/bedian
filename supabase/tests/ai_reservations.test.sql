begin;
select plan(42);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

select has_column('public', 'ai_calls', 'estimated', 'a call can be marked as an estimate');
select col_default_is('public', 'ai_calls', 'estimated', 'false', 'and a call is not one unless it says so');

select ok(not has_function_privilege('authenticated', 'public.ai_reserve(uuid, uuid, bigint, bigint, bigint)', 'execute'), 'authenticated cannot reserve');
select ok(not has_function_privilege('anon', 'public.ai_reserve(uuid, uuid, bigint, bigint, bigint)', 'execute'), 'nor can anon');
select ok(has_function_privilege('service_role', 'public.ai_reserve(uuid, uuid, bigint, bigint, bigint)', 'execute'), 'the service role can');
select ok(not has_function_privilege('authenticated', 'public.ai_settle(uuid, uuid, text, int, int, int, int, bigint, int, text)', 'execute'), 'authenticated cannot settle');
select ok(has_function_privilege('service_role', 'public.ai_settle(uuid, uuid, text, int, int, int, int, bigint, int, text)', 'execute'), 'the service role can settle');

-- caps: 100 a day for a person, 1000 a month for everybody
select is(
  (public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 60, 100, 1000)) ? 'id',
  true,
  'a reservation that fits is granted'
);
select is(
  (select count(*)::int from public.ai_calls where estimated),
  1,
  'it leaves one row'
);
select results_eq(
  $$ select role, model, cost_microusd, input_tokens + output_tokens, duration_ms, campaign_id, estimated
     from public.ai_calls $$,
  $$ values ('tool'::text, 'estimate'::text, 60::bigint, 0, 0, 'a0000000-0000-0000-0000-000000000001'::uuid, true) $$,
  'with the estimate as its cost, no tokens, and the campaign'
);

select is(
  public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 60, 100, 1000),
  '{"refused": "daily"}'::jsonb,
  'a second reservation that together pass the daily cap is refused'
);
select is((select count(*)::int from public.ai_calls), 1, 'and leaves no row');

select is(
  (public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 40, 100, 1000)) ? 'id',
  true,
  'being exactly at the daily cap is allowed'
);
select is(
  public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 1, 100, 1000),
  '{"refused": "daily"}'::jsonb,
  'one micro-USD over it is not'
);
select is(
  (public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 0, 100, 1000)) ? 'id',
  true,
  'a reservation of nothing fits even at the cap'
);

select is(
  (public.ai_reserve('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 50, 100, 1000)) ? 'id',
  true,
  'the daily cap is of each person: bob has room when alice has none'
);
select is(
  public.ai_reserve('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 10, 100, 159),
  '{"refused": "monthly"}'::jsonb,
  'the monthly cap is of everybody: 150 reserved plus 10 pass 159'
);
select is(
  (public.ai_reserve('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 10, 100, 160)) ? 'id',
  true,
  'and exactly at the monthly cap is allowed'
);
select is(
  public.ai_reserve('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 10, 20, 10000),
  '{"refused": "daily"}'::jsonb,
  'the caps are the ones that are given: bob has already reserved 60 of a daily 20'
);
select is(
  public.ai_reserve('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 10, 20, 10),
  '{"refused": "daily"}'::jsonb,
  'the daily cap is checked first'
);

select ok(
  (select count(*) from pg_locks where locktype = 'advisory' and pid = pg_backend_pid()) >= 1,
  'a reservation takes an advisory lock, held to the end of its transaction, so that two at once cannot both pass'
);

select throws_ok(
  $$ select public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, -1, 100, 1000) $$,
  '22023', null, 'a negative estimate is refused'
);
select throws_ok(
  $$ select public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 1, -1, 1000) $$,
  '22023', null, 'a negative daily cap is refused'
);
select throws_ok(
  $$ select public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 1, 100, -1) $$,
  '22023', null, 'a negative monthly cap is refused'
);

-- the day and the month are UTC: the last microsecond of yesterday and of last month do not count
update public.ai_calls
set created_at = (date_trunc('day', now() at time zone 'utc') at time zone 'utc') - interval '1 microsecond'
where user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is(
  (public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 100, 100, 100000)) ? 'id',
  true,
  'what was reserved the day before does not count for the daily cap'
);
update public.ai_calls
set created_at = (date_trunc('month', now() at time zone 'utc') at time zone 'utc') - interval '1 microsecond';
select is(
  (public.ai_reserve('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 100, 100, 100)) ? 'id',
  true,
  'and what was reserved the month before does not count for the monthly one'
);

-- and the first instant of the day and of the month do
delete from public.ai_calls;
insert into public.ai_calls (user_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms, created_at) values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'tool', 'm', 0, 0, 100, 0, date_trunc('day', now() at time zone 'utc') at time zone 'utc');
select is(
  public.ai_reserve('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 1, 100, 100000),
  '{"refused": "daily"}'::jsonb,
  'the first instant of the day counts'
);
update public.ai_calls set created_at = date_trunc('month', now() at time zone 'utc') at time zone 'utc';
select is(
  public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 1, 100000, 100),
  '{"refused": "monthly"}'::jsonb,
  'the first instant of the month counts, for everybody'
);

-- settling
delete from public.ai_calls;
create temp table granted as
  select (public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'a0000000-0000-0000-0000-000000000001', 80, 100, 1000) ->> 'id')::uuid as id;
select is(
  public.ai_settle((select id from granted), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sonnet', 1000, 200, 30, 40, 25, 4100),
  true,
  'a reservation is settled'
);
select results_eq(
  $$ select estimated, model, input_tokens, output_tokens, cache_read_tokens, cache_write_tokens, cost_microusd, duration_ms, role, campaign_id
     from public.ai_calls $$,
  $$ values (false, 'sonnet'::text, 1000, 200, 30, 40, 25::bigint, 4100, 'tool'::text, 'a0000000-0000-0000-0000-000000000001'::uuid) $$,
  'with the real usage, the real cost, and no longer an estimate'
);
select is(
  (public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 75, 100, 1000)) ? 'id',
  true,
  'the room that the estimate did not use is free again'
);
select is(
  public.ai_settle((select id from granted), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sonnet', 1, 1, 1, 1, 1, 1),
  false,
  'a call already settled is not settled twice'
);
select is((select cost_microusd from public.ai_calls where id = (select id from granted)), 25::bigint, 'and keeps what it was settled with');
select is(
  public.ai_settle(
    (select id from public.ai_calls where estimated), 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'sonnet', 1, 1, 1, 1, 1, 1
  ),
  false,
  'a reservation of somebody else is not settled'
);
select is((select cost_microusd from public.ai_calls where estimated), 75::bigint, 'and keeps its estimate');
select is(
  public.ai_settle('00000000-0000-4000-8000-000000000000', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sonnet', 1, 1, 1, 1, 1, 1),
  false,
  'a row that does not exist is not settled'
);
select throws_ok(
  $$ select public.ai_settle((select id from public.ai_calls where estimated), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sonnet', -1, 1, 1, 1, 1, 1) $$,
  '23514', null, 'a settlement keeps the checks of the table'
);
select is(
  (select count(*)::int from public.ai_calls where estimated),
  1,
  'a call that is never settled keeps its estimate'
);
-- the role of a turn
delete from public.ai_calls;
create temp table turn_booking as
  select (public.ai_reserve('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null, 10, 100, 1000) ->> 'id')::uuid as id;
select is(
  public.ai_settle((select id from turn_booking), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'sonnet', 1, 1, 1, 1, 1, 1, 'companion'),
  true,
  'a reservation is settled under the role of the turn'
);
select is((select role from public.ai_calls where id = (select id from turn_booking)), 'companion', 'and keeps that role');
select ok(not has_table_privilege('authenticated', 'public.ai_calls', 'update'), 'nobody but the service role can edit a call');
select policies_are('public', 'ai_calls', array['ai_calls_select_own'], 'the policies are still only the read one');

select * from finish();
rollback;
