begin;
select plan(11);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c8000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La IA', 'srd-5.2', 'campaign', 'ia'),
  ('c8000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Humano', 'srd-5.2', 'campaign', 'humano');

create function pg_temp.resume(p_table int) returns boolean language sql as $$
  select public.session_resume(('c8000000-0000-0000-0000-00000000000' || p_table)::uuid)
$$;
create function pg_temp.closed_ago(p_ago interval) returns void language sql as $$
  update public.game_sessions
  set started_at = now() - p_ago - interval '1 hour', ended_at = now() - p_ago, to_seq = from_seq,
    summary_state = 'pending';
$$;

select is(pg_temp.resume(1), false, 'the first session begins with the adventure');
select set_config('request.jwt.claims',
  '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select lives_ok($$
  select public.session_start('c8000000-0000-0000-0000-000000000001'),
    public.session_start('c8000000-0000-0000-0000-000000000002')
$$, 'both tables open one');
select is(pg_temp.resume(1), false, 'an open one is played on');
select pg_temp.closed_ago('59 minutes');
select is(pg_temp.resume(1), false, 'what is said just after closing is a goodbye');
select pg_temp.closed_ago('61 minutes');
select is(pg_temp.resume(2), false, 'a person who runs the table opens theirs');
update public.campaigns set ended_at = now() where gm_mode = 'ia';
select is(pg_temp.resume(1), false, 'an adventure that ended is not taken up again');
update public.campaigns set ended_at = null;
select is(pg_temp.resume(1), true, 'later on, the next one opens');
select is(pg_temp.resume(1), false, 'only once');
select is(
  (select actor_kind || ' ' || (body ->> 'step') || ' ' || (body ->> 'number') from public.game_events
    where campaign_id = 'c8000000-0000-0000-0000-000000000001' order by seq desc limit 1),
  'ai_gm start 2', 'and the record tells it'
);
select is(
  (select count(*)::int from public.game_sessions
    where campaign_id = 'c8000000-0000-0000-0000-000000000001' and number = 2 and ended_at is null),
  1, 'as the second session'
);
select ok(
  has_function_privilege('service_role', 'public.session_resume(uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.session_resume(uuid)', 'execute')
  and not has_function_privilege('service_role', 'public.open_next_session(uuid, text, uuid)', 'execute'),
  'only the server may ask'
);

select * from finish();
rollback;
