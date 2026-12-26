begin;
select plan(105);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com');
update public.profiles set display_name = 'Cuenta de Bob' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
update public.profiles set display_name = 'Cuenta de Alice' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';

-- Alice runs the table; Bob plays Aldara and has an account name of his own; Carol is outside.
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('a8000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Humano', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a8000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c8000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Aldara"}'),
  ('c8000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Compañera"}');
insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e800000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', 'player', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1),
  ('5e800000-0000-0000-0000-000000000002', 'a8000000-0000-0000-0000-000000000001', 'ai', null, 2);
insert into public.seat_characters (seat_id, character_id, principal) values
  ('5e800000-0000-0000-0000-000000000001', 'c8000000-0000-0000-0000-000000000001', true),
  ('5e800000-0000-0000-0000-000000000002', 'c8000000-0000-0000-0000-000000000002', true);

create function pg_temp.as_user(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end;
$$;
create function pg_temp.event(p_actor text, p_kind text, p_visibility text, p_body jsonb, p_audience uuid default null)
returns bigint language sql as $$
  select (public.append_game_event(
    'a8000000-0000-0000-0000-000000000001',
    case p_actor when 'ai' then 'ai_gm' when 'seat' then 'companion' else 'person' end,
    case p_actor when 'bob' then 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' when 'alice' then 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' end::uuid,
    case p_actor when 'seat' then '5e800000-0000-0000-0000-000000000002' end::uuid,
    p_kind, p_visibility, p_audience, p_body, null
  ) ->> 'seq')::bigint
$$;
create temp table got (n int, r jsonb);
grant all on got to public;

-- Structure and permissions.
select has_column('public', 'game_sessions', 'summary_error', 'the table says why a try failed');
select has_column('public', 'game_sessions', 'summary_by_hand', 'whether a person wrote the summary');
select ok(has_column_privilege('authenticated', 'public.game_sessions', 'summary_error', 'select'), 'a person reads why');
select ok(has_column_privilege('authenticated', 'public.game_sessions', 'summary_by_hand', 'select'), 'and whether it is by hand');
select ok(not has_column_privilege('authenticated', 'public.game_sessions', 'summary_lease_id', 'select'), 'but not the lease');
select ok(not has_column_privilege('authenticated', 'public.game_sessions', 'summary_lease_until', 'select'), 'nor when it runs out');
select ok(not has_column_privilege('authenticated', 'public.game_sessions', 'summary_gm', 'select'), 'nor the summary of the game master');
select ok(has_function_privilege('service_role', 'public.claim_session_summary(uuid,int,int,boolean)', 'execute'), 'the server claims the work');
select ok(has_function_privilege('service_role', 'public.session_summary_lines(uuid,bigint,bigint,text)', 'execute'), 'reads the lines');
select ok(has_function_privilege('service_role', 'public.finish_session_summary(uuid,int,uuid,text,text)', 'execute'), 'finishes it');
select ok(has_function_privilege('service_role', 'public.fail_session_summary(uuid,int,uuid,text)', 'execute'), 'or fails it');
select ok(not has_function_privilege('service_role', 'public.session_summary_edit(uuid,int,text,text)', 'execute'), 'but does not write by hand');
select ok(not has_function_privilege('authenticated', 'public.claim_session_summary(uuid,int,int,boolean)', 'execute'), 'a person cannot claim');
select ok(not has_function_privilege('authenticated', 'public.session_summary_lines(uuid,bigint,bigint,text)', 'execute'), 'nor read the lines this way');
select ok(not has_function_privilege('authenticated', 'public.finish_session_summary(uuid,int,uuid,text,text)', 'execute'), 'nor finish');
select ok(not has_function_privilege('authenticated', 'public.fail_session_summary(uuid,int,uuid,text)', 'execute'), 'nor fail');
select ok(has_function_privilege('authenticated', 'public.session_summary_edit(uuid,int,text,text)', 'execute'), 'a person may ask to write by hand, the function decides');
select ok(not has_function_privilege('anon', 'public.session_summary_edit(uuid,int,text,text)', 'execute'), 'anon may not');
select ok(not has_function_privilege('anon', 'public.claim_session_summary(uuid,int,int,boolean)', 'execute'), 'nor claim');

-- A session with something said: a start, a group line, a line for the game master, a line for Bob only, a
-- sealed roll, a line by the companion, a line by the AI, and an end.
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select public.session_start('a8000000-0000-0000-0000-000000000001');
reset role;
set local role service_role;
select pg_temp.event('bob', 'message', 'all', '{"style":"speech","text":"Hola a todos"}');
select pg_temp.event('ai', 'narration', 'gm', '{"text":"El posadero es el espía"}');
select pg_temp.event('ai', 'narration', 'person', '{"text":"Notas un olor raro"}', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select pg_temp.event('alice', 'message', 'all', '{"style":"action","text":"Alice abre la puerta"}');
select pg_temp.event('seat', 'narration', 'all', '{"text":"La compañera asiente"}');
reset role;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into got select 1, public.session_end('a8000000-0000-0000-0000-000000000001');
reset role;
select is((select r -> 'session' ->> 'summary_state' from got where n = 1), 'pending', 'the session closes with the summary pending');
select is((select r -> 'session' ->> 'summary_by_hand' from got where n = 1), 'false', 'not by hand');
select is((select r -> 'session' -> 'summary_error' from got where n = 1), 'null'::jsonb, 'and with no failure');
select ok(not ((select r -> 'session' from got where n = 1) ? 'summary_lease_id'), 'the answer never carries the lease');
select ok(not ((select r -> 'session' from got where n = 1) ? 'summary_gm'), 'nor the summary of the game master');

-- The lines of each reader.
set local role service_role;
insert into got select 2, public.session_summary_lines('a8000000-0000-0000-0000-000000000001', 1, 99, 'group');
insert into got select 3, public.session_summary_lines('a8000000-0000-0000-0000-000000000001', 1, 99, 'gm');
insert into got select 4, public.session_summary_lines('a8000000-0000-0000-0000-000000000001', 3, 4, 'gm');
select throws_ok($$ select public.session_summary_lines('a8000000-0000-0000-0000-000000000001', 1, 99, 'everybody') $$, '22023', null, 'a reader is the group or the game master');
reset role;
select is((select count(*)::int from got, jsonb_array_elements(r) l where n = 2 and l ->> 'visibility' <> 'all'), 0, 'the group is given only what is for everyone');
select is((select jsonb_array_length(r) from got where n = 2), 5, 'all of it: the two lines of the session, and three more');
select is((select jsonb_array_length(r) from got where n = 3), 7, 'the game master is given everything, the line for one person and the secret too');
select is((select jsonb_array_length(r) from got where n = 4), 2, 'a stretch is the lines between its numbers, both included');
select is((select l ->> 'seq' from got, jsonb_array_elements(r) l where n = 4 limit 1), '3', 'from the first');
select is((select string_agg(l ->> 'seq', ',' order by (l ->> 'seq')::int) from got, jsonb_array_elements(r) l where n = 3), '1,2,3,4,5,6,7', 'in order, with every number of the record');
select ok(not exists (select 1 from got, jsonb_array_elements(r) l where n = 2 and l ->> 'body' like '%espía%'), 'the secret of the game master is not in the lines of the group');
select ok(not exists (select 1 from got, jsonb_array_elements(r) l where n = 2 and l ->> 'body' like '%olor raro%'), 'nor what was for one person');
select ok(exists (select 1 from got, jsonb_array_elements(r) l where n = 3 and l ->> 'body' like '%espía%'), 'but the game master has it');
select is((select l ->> 'author' from got, jsonb_array_elements(r) l where n = 2 and l ->> 'actor_user_id' = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and l ->> 'kind' = 'message'), 'Aldara', 'a player is the name of their character');
select is((select l ->> 'author' from got, jsonb_array_elements(r) l where n = 2 and l ->> 'actor_kind' = 'companion'), 'Compañera', 'a companion too');
select ok(not exists (select 1 from got, jsonb_array_elements(r) l where n in (2, 3) and l ->> 'author' like 'Cuenta%'), 'never the name of an account');
select is((select l ->> 'author' from got, jsonb_array_elements(r) l where n = 2 and l ->> 'actor_user_id' = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and l ->> 'kind' = 'message'), null, 'who plays no character has no name');
select is((select (l ->> 'author_runs_table')::boolean from got, jsonb_array_elements(r) l where n = 2 and l ->> 'actor_user_id' = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and l ->> 'kind' = 'message'), true, 'but it is known that they run the table');
select is((select (l ->> 'author_runs_table')::boolean from got, jsonb_array_elements(r) l where n = 2 and l ->> 'actor_user_id' = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' and l ->> 'kind' = 'message'), false, 'and that a player does not');
select is((select (l ->> 'author_runs_table')::boolean from got, jsonb_array_elements(r) l where n = 3 and l ->> 'actor_kind' = 'ai_gm' limit 1), false, 'the AI is no person');
select is(public.session_summary_lines('a8000000-0000-0000-0000-000000000001', 500, 600, 'gm') is not null, true, 'a stretch with no lines is an empty list');

-- Who plays two characters is named, in each message, as the one it was said through.
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c8000000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Bruna"}');
insert into public.boards (id, campaign_id, map_snapshot, schema_version, name) values
  ('b8000000-0000-0000-0000-000000000001', 'a8000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1, 'Plaza');
insert into public.tokens (id, board_id, owner_id, character_id, label, x, y, size, category, side) values
  ('d8000000-0000-0000-0000-000000000001', 'b8000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c8000000-0000-0000-0000-000000000003', 'Bruna', 1, 1, 1, 'medium', 'party'),
  ('d8000000-0000-0000-0000-000000000002', 'b8000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null, 'Lobo', 2, 1, 1, 'medium', 'party');
create temp table said (n int, seq bigint);
grant all on said to public;
set local role service_role;
insert into said select 921, pg_temp.event('bob', 'message', 'all', '{"style":"action","text":"Escondo la llave","token_id":"d8000000-0000-0000-0000-000000000001"}');
insert into said select 922, pg_temp.event('bob', 'message', 'all', '{"style":"action","text":"Aúllo","token_id":"d8000000-0000-0000-0000-000000000002"}');
insert into got select n, public.session_summary_lines('a8000000-0000-0000-0000-000000000001', seq, seq, 'gm') from said;
reset role;
delete from public.tokens where id = 'd8000000-0000-0000-0000-000000000001';
insert into got select 923, public.session_summary_lines('a8000000-0000-0000-0000-000000000001', seq, seq, 'gm') from said where n = 921;
select is((select r -> 0 ->> 'author' from got where n = 921), 'Bruna', 'a message is of the character it was said through');
select is((select r -> 0 ->> 'author' from got where n = 922), 'Aldara', 'of the principal when the token is of no character');
select is((select r -> 0 ->> 'author' from got where n = 923), 'Aldara', 'and when the token is gone');

-- Claim: the work goes to one.
set local role service_role;
select throws_ok($$ select public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 0, false) $$, '22023', null, 'a lease lasts at least a second');
select throws_ok($$ select public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 601, false) $$, '22023', null, 'and at most ten minutes');
select throws_ok($$ select public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, null, false) $$, '22023', null, 'and has a length');
select is(public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 7, 60, false) ->> 'status', 'missing', 'a session that is not there is missing');
insert into got select 5, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 60, false);
insert into got select 6, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 60, false);
reset role;
select is((select r ->> 'status' from got where n = 5), 'claimed', 'the first call gets the work');
select is((select r ->> 'status' from got where n = 6), 'busy', 'and the second, made at once, does not');
select is((select (r ->> 'from_seq')::int || '-' || (r ->> 'to_seq')::int from got where n = 5), '1-7', 'it says which stretch to read');
select is((select (r ->> 'number')::int from got where n = 5), 1, 'and which session');
select is((select summary_state from public.game_sessions where number = 1), 'pending', 'meanwhile it is pending');
select ok((select summary_lease_until > now() + interval '55 seconds' from public.game_sessions where number = 1), 'for the time of the lease');

-- Finishing with a lease that is not the one held changes nothing.
set local role service_role;
select is(public.finish_session_summary('a8000000-0000-0000-0000-000000000001', 1, gen_random_uuid(), 'x', 'y'), null, 'a stranger''s lease writes nothing');
select is(public.fail_session_summary('a8000000-0000-0000-0000-000000000001', 1, gen_random_uuid(), 'unavailable'), null, 'nor fails it');
select throws_ok(
  format($$ select public.fail_session_summary('a8000000-0000-0000-0000-000000000001', 1, %L, 'cualquier cosa') $$, (select r ->> 'lease_id' from got where n = 5)),
  '22023', null, 'a reason is one of the fixed codes');
reset role;
select is((select summary from public.game_sessions where number = 1), null, 'nothing was written');

-- A failure, and a try again that only someone who asks makes.
set local role service_role;
select is(public.fail_session_summary('a8000000-0000-0000-0000-000000000001', 1, (select (r ->> 'lease_id')::uuid from got where n = 5), 'out_of_budget'), 'failed', 'the work gives up with a reason');
insert into got select 7, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 60, false);
reset role;
select is((select summary_error from public.game_sessions where number = 1), 'out_of_budget', 'the reason is kept');
select is((select r ->> 'status' from got where n = 7), 'settled', 'a failed one is not taken again by itself');
select is((select summary_lease_id from public.game_sessions where number = 1), null, 'and holds no lease');
set local role service_role;
insert into got select 8, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 60, true);
reset role;
select is((select r ->> 'status' from got where n = 8), 'claimed', 'when asked again it is claimed');
select is((select summary_state || '/' || coalesce(summary_error, '-') from public.game_sessions where number = 1), 'pending/-', 'pending again, with no old reason');

-- A lease that ran out is taken again, as the server may have died.
update public.game_sessions set summary_lease_until = now() - interval '1 second' where number = 1;
set local role service_role;
insert into got select 9, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 60, false);
reset role;
select is((select r ->> 'status' from got where n = 9), 'claimed', 'a pending one whose lease ran out is claimed');
set local role service_role;
select is(public.finish_session_summary('a8000000-0000-0000-0000-000000000001', 1, (select (r ->> 'lease_id')::uuid from got where n = 8), 'viejo', 'viejo'), null, 'the lease of the one that died writes nothing');
select is(public.finish_session_summary('a8000000-0000-0000-0000-000000000001', 1, (select (r ->> 'lease_id')::uuid from got where n = 9), 'Para el grupo', 'Para el máster'), 'ready', 'the holder writes both summaries');
insert into got select 10, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 1, 60, true);
reset role;
select is((select summary from public.game_sessions where number = 1), 'Para el grupo', 'the one for the group');
select is((select summary_gm from public.game_sessions where number = 1), 'Para el máster', 'and the one for the game master, apart');
select is((select summary_state from public.game_sessions where number = 1), 'ready', 'it is ready');
select is((select r ->> 'status' from got where n = 10), 'settled', 'a ready one is never claimed, not even when asked again');
select is((select summary_lease_id from public.game_sessions where number = 1), null, 'the lease is released');

-- Nothing said: no text at all is the plain state `empty`.
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select public.session_start('a8000000-0000-0000-0000-000000000001');
reset role;
set local role service_role;
select is(public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 2, 60, false) ->> 'status', 'open', 'a session still going on has nothing to summarise');
reset role;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select public.session_end('a8000000-0000-0000-0000-000000000001');
reset role;
set local role service_role;
insert into got select 12, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 2, 60, false);
select is(public.finish_session_summary('a8000000-0000-0000-0000-000000000001', 2, (select (r ->> 'lease_id')::uuid from got where n = 12), null, null), 'empty', 'with no text the state is empty');
select is(public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 2, 60, true) ->> 'status', 'settled', 'and it is settled');
reset role;
select is((select summary_gm from public.game_sessions where number = 2), null, 'with nothing written');

-- The game master writes by hand.
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, 'mío', 'mío') $$, '42501', null, 'a player cannot write a summary');
select pg_temp.as_user('cccccccc-cccc-cccc-cccc-cccccccccccc');
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, 'mío', 'mío') $$, '42501', null, 'nor a stranger');
select throws_ok($$ select public.session_summary_edit(null, 1, 'mío', 'mío') $$, '42501', null, 'nor with no table');
reset role;
set local role anon;
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, 'mío', 'mío') $$, '42501', null, 'nor anonymous');
reset role;
select is((select summary from public.game_sessions where number = 1), 'Para el grupo', 'none of that changed it');
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, '  ', null) $$, '22023', null, 'a summary says something');
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, repeat('a', 8001), null) $$, '22023', null, 'and has 8000 characters at most');
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, null, repeat('a', 8001)) $$, '22023', null, 'the one of the game master too');
select lives_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, repeat('a', 8000), null) $$, '8000 is allowed');
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 9, 'x', 'y') $$, '22023', null, 'a session that is not there has none');
select public.session_start('a8000000-0000-0000-0000-000000000001');
select throws_ok($$ select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 3, 'x', 'y') $$, '22023', null, 'one that is still going on has none');
select public.session_end('a8000000-0000-0000-0000-000000000001');
reset role;
-- Session 3 is closed and pending: a lease is held on it while the game master writes.
set local role service_role;
insert into got select 13, public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 3, 60, false);
reset role;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into got select 14, public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 3, '  Lo del grupo  ', ' ');
reset role;
select is((select summary from public.game_sessions where number = 3), 'Lo del grupo', 'the text is trimmed');
select is((select summary_gm from public.game_sessions where number = 3), null, 'and a blank one is none');
select is((select summary_state from public.game_sessions where number = 3), 'ready', 'it is ready');
select is((select summary_by_hand from public.game_sessions where number = 3), true, 'and by hand');
select is((select summary_lease_id from public.game_sessions where number = 3), null, 'the lease of the server is gone');
select is((select r ->> 'summary' from got where n = 14), 'Lo del grupo', 'the answer is the session');
select ok(not ((select r from got where n = 14) ? 'summary_gm'), 'without the summary of the game master');
set local role service_role;
select is(public.finish_session_summary('a8000000-0000-0000-0000-000000000001', 3, (select (r ->> 'lease_id')::uuid from got where n = 13), 'del modelo', 'del modelo'), null, 'what the server finishes later goes nowhere');
select is(public.claim_session_summary('a8000000-0000-0000-0000-000000000001', 3, 60, true) ->> 'status', 'by_hand', 'and it is never claimed again, not even when asked');
reset role;
select is((select summary from public.game_sessions where number = 3), 'Lo del grupo', 'the model never wrote over it');

-- Corrected after the model wrote it, and read back by the game master alone.
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select public.session_summary_edit('a8000000-0000-0000-0000-000000000001', 1, 'Corregido', 'Corregido para el máster');
select is(public.game_session_gm_summary('a8000000-0000-0000-0000-000000000001', 1), 'Corregido para el máster', 'the game master reads theirs by name');
select is((select r -> 0 ->> 'summary_by_hand' from (select public.export_game_sessions() as r) x), 'true', 'the export says it is by hand');
select is((select r -> 0 ->> 'summary_gm' from (select public.export_game_sessions() as r) x), 'Corregido para el máster', 'and carries the text');
select is((select r -> 0 ->> 'summary_error' from (select public.export_game_sessions() as r) x), null, 'with no failure');
select pg_temp.as_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is((select summary from public.game_sessions where number = 1), 'Corregido', 'a player reads the one of the group');
select throws_ok($$ select summary_lease_id from public.game_sessions $$, '42501', null, 'and cannot read the lease');
select is((select count(*)::int from public.game_sessions where summary_by_hand), 2, 'nor is by-hand a secret');
reset role;

select * from finish();
rollback;
