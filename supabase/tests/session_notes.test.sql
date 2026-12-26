begin;
select plan(22);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('a9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La IA', 'srd-5.2', 'campaign', 'ia');

create function pg_temp.say(p_length int) returns bigint language sql as $$
  select (public.append_game_event('a9000000-0000-0000-0000-000000000001', 'ai_gm', null, null,
    'narration', 'all', null, jsonb_build_object('text', repeat('a', p_length)), null) ->> 'seq')::bigint
$$;
create function pg_temp.claim(p_min int, p_max int) returns jsonb language sql as $$
  select public.claim_session_notes('a9000000-0000-0000-0000-000000000001', p_min, p_max, 150)
$$;
create temp table got (n int, r jsonb);
create temp table line (n int, seq bigint);

-- Who may touch them.
select ok(not has_table_privilege('authenticated', 'public.session_notes', 'select'), 'nobody reads them from the browser');
select ok(not has_table_privilege('anon', 'public.session_notes', 'select'), 'nor without an account');
select ok((select relrowsecurity from pg_class where oid = 'public.session_notes'::regclass), 'and the rows are closed too');
select ok(has_table_privilege('service_role', 'public.session_notes', 'select'), 'the server reads them');
select ok(not has_function_privilege('authenticated', 'public.claim_session_notes(uuid, int, int, int)', 'execute'), 'nobody takes the work');
select ok(not has_function_privilege('authenticated', 'public.finish_session_notes(uuid, uuid, text, bigint)', 'execute'), 'nor writes it');

-- When there is something to do.
select is(pg_temp.claim(1, 1000), null, 'a table with no session has no notes');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select isnt(public.session_start('a9000000-0000-0000-0000-000000000001'), null, 'the session starts');
reset role;
insert into line select 1, pg_temp.say(100);
insert into line select 2, pg_temp.say(100);
insert into line select 3, pg_temp.say(100);
select is(pg_temp.claim(1000, 2000), null, 'nothing is done until enough was said');

insert into got select 1, pg_temp.claim(300, 270);
select is((select (r ->> 'from_seq')::bigint from got where n = 1),
  (select from_seq from public.game_sessions where campaign_id = 'a9000000-0000-0000-0000-000000000001'), 'the first ones tell from the start of the session');
select is((select (r ->> 'to_seq')::bigint from got where n = 1), (select seq from line where n = 2), 'and stop where the call would be too long, counting a line with no text');
select is((select r ->> 'text' from got where n = 1), '', 'with nothing before');
select is(pg_temp.claim(1, 1000), null, 'two at once do not take the same work');

select ok(not public.finish_session_notes((select (r ->> 'session_id')::uuid from got where n = 1), gen_random_uuid(), 'Otra', 99), 'a lease that is not held writes nothing');
select ok(public.finish_session_notes((select (r ->> 'session_id')::uuid from got where n = 1),
  (select (r ->> 'lease_id')::uuid from got where n = 1), 'Notas', (select seq from line where n = 2)), 'the one held does');
insert into got select 2, pg_temp.claim(100, 50);
select is((select r ->> 'text' from got where n = 2), 'Notas', 'the next work adds to the notes');
select is((select (r ->> 'from_seq')::bigint from got where n = 2), (select seq + 1 from line where n = 2), 'from the line after them');
select is((select (r ->> 'to_seq')::bigint from got where n = 2), (select seq from line where n = 3), 'and a line that is alone too long is still taken');

-- A work that was lost.
update public.session_notes set lease_until = now() - interval '1 second';
select isnt(pg_temp.claim(100, 1000), null, 'is taken again when its lease ran out');
select ok(not public.finish_session_notes((select (r ->> 'session_id')::uuid from got where n = 2),
  (select (r ->> 'lease_id')::uuid from got where n = 2), 'Tarde', 99), 'and the first one writes nothing any more');

select is((select count(*)::int from public.session_notes n join public.game_sessions s on s.id = n.session_id
  where s.campaign_id = 'a9000000-0000-0000-0000-000000000001'), 1, 'a session has one set of notes');
delete from public.campaigns where id = 'a9000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.session_notes n join public.game_sessions s on s.id = n.session_id
  where s.campaign_id = 'a9000000-0000-0000-0000-000000000001'), 0, 'that goes with its campaign');

select * from finish();
rollback;
