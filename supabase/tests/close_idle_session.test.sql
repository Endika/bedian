begin;
select plan(15);

-- The hours of silence are written on the lines.
alter table public.game_events disable trigger game_events_append_only;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La IA', 'srd-5.2', 'campaign', 'ia'),
  ('c9000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Humano', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('c9000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

create function pg_temp.play_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.tidy(p_table int) returns jsonb language sql as $$
  select public.session_close_idle(('c9000000-0000-0000-0000-00000000000' || p_table)::uuid)
$$;
create function pg_temp.silent_for(p_ago interval) returns void language sql as $$
  update public.game_events set created_at = now() - p_ago where campaign_id::text like 'c9%';
$$;
create function pg_temp.sessions(p_table int) returns text language sql as $$
  select string_agg(s.number || case when s.ended_at is null then ' open' else ' closed' end, ', ' order by s.number)
  from public.game_sessions s where s.campaign_id = ('c9000000-0000-0000-0000-00000000000' || p_table)::uuid
$$;
create function pg_temp.nothing() returns jsonb language sql as $$ select '{"changed":false,"session":null}'::jsonb $$;

select pg_temp.play_as('dddddddd-dddd-dddd-dddd-dddddddddddd');
select throws_ok('select pg_temp.tidy(1)', '42501', null, 'a player closes no session');
select pg_temp.play_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(pg_temp.tidy(1), pg_temp.nothing(), 'with none there is nothing to close');
select public.session_start('c9000000-0000-0000-0000-000000000001'), public.session_start('c9000000-0000-0000-0000-000000000002');
select pg_temp.silent_for('3 hours 59 minutes');
select is(pg_temp.tidy(1), pg_temp.nothing(), 'a pause for dinner is no end');
select is(pg_temp.sessions(1), '1 open', 'and the session goes on');

select pg_temp.silent_for('4 hours 1 minute');
select is(pg_temp.tidy(2), pg_temp.nothing(), 'a person who runs the table closes theirs');
select is(pg_temp.sessions(2), '1 open', 'which stays open');
select results_eq(
  $$ select t ->> 'changed', t -> 'session' ->> 'number', t -> 'session' ->> 'summary_state' from pg_temp.tidy(1) t $$,
  $$ values ('true', '1', 'pending') $$, 'after hours of silence it is over, and its summaries wait'
);
select is(
  (select now() - ended_at from public.game_sessions where campaign_id = 'c9000000-0000-0000-0000-000000000001'),
  interval '4 hours 1 minute', 'it ended when the last thing was said'
);
select is(
  (select actor_kind || ' ' || (body ->> 'step') || ' ' || (body ->> 'number') from public.game_events
    where campaign_id = 'c9000000-0000-0000-0000-000000000001' order by seq desc limit 1),
  'ai_gm end 1', 'and the record tells it'
);
select is(pg_temp.tidy(1) -> 'changed', 'true'::jsonb, 'they are offered until somebody asks for them');
select public.claim_session_summary('c9000000-0000-0000-0000-000000000001', 1, 60, false);
select is(pg_temp.tidy(1), pg_temp.nothing(), 'and not again');

select is(public.session_resume('c9000000-0000-0000-0000-000000000001'), true, 'to write then opens the next one');
select pg_temp.silent_for('5 hours');
select is(public.session_resume('c9000000-0000-0000-0000-000000000001'), true, 'and so it does with one left open');
select is(pg_temp.sessions(1), '1 closed, 2 closed, 3 open', 'which is closed first');
select ok(
  not has_function_privilege('anon', 'public.session_close_idle(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.close_idle_session(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.close_idle_session(uuid)', 'execute'),
  'nobody closes one without an account, or with no check'
);

select * from finish();
rollback;
