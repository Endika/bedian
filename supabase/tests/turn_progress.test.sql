begin;
select plan(18);
alter table public.game_events disable trigger turn_open_on_action;

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('f3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa de Alice', 'srd-5.2', 'campaign');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

create function pg_temp.turn() returns public.turn_states language sql as $$
  select t from public.turn_states t where t.campaign_id = 'f3000000-0000-0000-0000-000000000001';
$$;
create function pg_temp.open_step() returns void language sql as $$
  select public.turn_open('f3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    (public.append_game_event('f3000000-0000-0000-0000-000000000001', 'person', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null,
      'message', 'all', null, '{"style":"action","text":"Abro la puerta."}', null) ->> 'seq')::bigint);
  select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
$$;
create function pg_temp.progress(p_doing text, p_step int, p_max int) returns boolean language sql as $$
  select public.turn_progress('f3000000-0000-0000-0000-000000000001', (pg_temp.turn()).lease_id, p_doing, p_step, p_max);
$$;
create function pg_temp.fail(p_error text, p_again boolean) returns jsonb language sql as $$
  select public.fail_turn_step('f3000000-0000-0000-0000-000000000001', (pg_temp.turn()).lease_id, p_error, p_again);
$$;
create function pg_temp.lost() returns jsonb language sql as $$
  select coalesce(jsonb_agg(body order by seq), '[]') from public.game_events where kind = 'gm_lost';
$$;

select pg_temp.open_step();
select is((pg_temp.turn()).doing, null::text, 'a step that has just begun is doing nothing yet');
select is(pg_temp.progress('moving', 2, 6), true, 'who holds the lease says what it is doing');
select is((pg_temp.turn()).doing, 'moving', 'which is kept');
select is((pg_temp.turn()).step, 2::smallint, 'with its step');
select is((pg_temp.turn()).max_steps, 6::smallint, 'and how many there are');
select is(public.turn_progress('f3000000-0000-0000-0000-000000000001', gen_random_uuid(), 'telling', 3, 6), false, 'nobody else does');
select is((pg_temp.turn()).doing, 'moving', 'so nothing changes');
select throws_ok($$ select pg_temp.progress('a trap', 2, 6) $$, '23514', null, 'only the few words of the list are said');
select throws_ok($$ select pg_temp.progress('moving', 7, 6) $$, '23514', null, 'and no step past the last');

select pg_temp.fail('unavailable', true);
select is(pg_temp.lost(), '[]'::jsonb, 'a failure that is tried again tells nothing');
update public.turn_states set retry_at = now() - interval '1 second';
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select is((pg_temp.turn()).doing, null::text, 'the next try starts with a clean slate');
select pg_temp.progress('fighting', 1, 6);
select pg_temp.fail('timeout', false);
select is(pg_temp.lost(), '[{"doing": "fighting", "reason": "timeout"}]'::jsonb, 'giving up says what it was doing');
select is((select actor_kind || ' ' || visibility from public.game_events where kind = 'gm_lost'), 'ai_gm all', 'to everybody');

select pg_temp.open_step();
select pg_temp.fail('out_of_budget', true);
select is(pg_temp.lost() -> 1, '{"reason": "out_of_budget"}'::jsonb, 'or only why, before its first step');
select pg_temp.open_step();
select pg_temp.fail('not_configured', true);
select pg_temp.open_step();
select pg_temp.fail('no_board', true);
select is(jsonb_array_length(pg_temp.lost()), 2, 'what is not up to the AI leaves no line');

select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000001', 'ai_gm', null, null, 'gm_lost', 'all', null,
  '{"reason":"boom"}', null) $$, '23514', null, 'a line has a reason of the list');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000001', 'ai_gm', null, null, 'gm_lost', 'all', null,
  '{"reason":"timeout","doing":"a trap"}', null) $$, '23514', null, 'and a deed of the list');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000001', 'ai_gm', null, null, 'gm_lost', 'all', null,
  '{"doing":"moving"}', null) $$, '23514', null, 'and the reason is never missing');

select * from finish();
rollback;
