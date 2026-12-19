begin;
select plan(119);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- Alice runs the three tables; Bob plays in the first two and Dan in the third; Carol is outside. The
-- second is run by the AI and the third is Alice's alone, where she plays too (a seat of her own).
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('a7000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Humano', 'srd-5.2', 'campaign', 'humano'),
  ('a7000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La IA', 'srd-5.2', 'campaign', 'ia'),
  ('a7000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'En solitario', 'srd-5.2', 'campaign', 'ia');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a7000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('a7000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('a7000000-0000-0000-0000-000000000003', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e700000-0000-0000-0000-000000000001', 'a7000000-0000-0000-0000-000000000003', 'player', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 1);

create temp table made on commit drop as
select (public.board_create(
  'a7000000-0000-0000-0000-000000000001', 'Posada', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"77777777-7777-4777-8777-777777777771","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
     "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Aldara","speed_feet":30,"light":null,
     "visible_to_party":true,"hidden":false,"hp_current":12,"hp_max":12},
    {"id":"77777777-7777-4777-8777-777777777772","side":"foe","owner_id":null,"character_id":null,"x":4,"y":4,"size":1,
     "category":"medium","label":"Orco","speed_feet":30,"light":null,"visible_to_party":true,"hidden":false,
     "hp_current":15,"hp_max":15}]',
  'AQ=='
)->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from made)
  where id = 'a7000000-0000-0000-0000-000000000001';

create function pg_temp.say(p_campaign uuid, p_text text) returns bigint language sql as $$
  select (public.append_game_event(p_campaign, 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null,
    'message', 'all', null, jsonb_build_object('style', 'speech', 'text', p_text), null) ->> 'seq')::bigint
$$;
create function pg_temp.as_user(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end;
$$;
create function pg_temp.note(p_campaign uuid) returns bigint language sql as $$
  select version from public.table_notices where campaign_id = p_campaign and kind = 'sessions'
$$;
create temp table got (n int, r jsonb);
grant all on got to public;

-- Structure.
select has_table('public', 'game_sessions', 'the sessions are a table');
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
    where table_schema = 'public' and table_name = 'game_sessions'),
  array['id', 'campaign_id', 'number', 'started_at', 'ended_at', 'from_seq', 'to_seq', 'summary', 'summary_gm', 'summary_state',
    'summary_error', 'summary_by_hand', 'summary_lease_id', 'summary_lease_until'],
  'with its columns'
);
select ok((select relrowsecurity from pg_class where oid = 'public.game_sessions'::regclass), 'row level security is on');
select is(
  (select indexdef from pg_indexes where schemaname = 'public' and indexname = 'game_sessions_one_open_idx'),
  'CREATE UNIQUE INDEX game_sessions_one_open_idx ON public.game_sessions USING btree (campaign_id) WHERE (ended_at IS NULL)',
  'at most one session is open in a campaign, kept by the database'
);
select col_is_unique('public', 'game_sessions', array['campaign_id', 'number'], 'a number is used once in a campaign');
select ok(public.game_event_body_ok('session', '{"step":"start","number":1}'), 'the line of a start is a kind of the record');
select ok(public.game_event_body_ok('session', '{"step":"end","number":100000}'), 'and of an end');
select ok(not public.game_event_body_ok('session', '{"step":"pause","number":1}'), 'nothing else is a step');
select ok(not public.game_event_body_ok('session', '{"step":"start","number":0}'), 'a number starts at 1');
select ok(not public.game_event_body_ok('session', '{"step":"start","number":1.5}'), 'and is whole');
select ok(not public.game_event_body_ok('session', '{"step":"start"}'), 'it has one');
select ok(not public.game_event_body_ok('session', '{"step":"start","number":1,"summary":"x"}'), 'and carries nothing else');
select ok(public.game_event_body_ok('message', '{"style":"ooc","text":"hola"}'), 'the kinds that were there still are');
select ok(public.game_event_body_ok('combat', '{"combat_id":"a7000000-0000-0000-0000-0000000000f1","step":"start","round":1}'),
  'the kinds of the combat too');
select is(
  (select count(*)::int from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'game_sessions'),
  0,
  'the table is not published: only its notice goes out'
);

-- Permissions.
select ok(not has_table_privilege('authenticated', 'public.game_sessions', 'insert'), 'a signed-in person cannot insert');
select ok(not has_table_privilege('authenticated', 'public.game_sessions', 'update'), 'nor update');
select ok(not has_table_privilege('authenticated', 'public.game_sessions', 'delete'), 'nor delete');
select ok(not has_table_privilege('anon', 'public.game_sessions', 'select'), 'anon reads nothing');
select ok(not has_column_privilege('anon', 'public.game_sessions', 'summary', 'select'), 'not even a column');
select ok(has_column_privilege('authenticated', 'public.game_sessions', 'summary', 'select'), 'a person may read the summary of the group');
select ok(not has_column_privilege('authenticated', 'public.game_sessions', 'summary_gm', 'select'), 'but never the one of the game master');
select ok(not has_column_privilege('authenticated', 'public.game_sessions', 'summary_gm', 'update'), 'nor write it');
select ok(not has_function_privilege('anon', 'public.session_start(uuid)', 'execute'), 'anon cannot start a session');
select ok(not has_function_privilege('anon', 'public.session_end(uuid)', 'execute'), 'nor end one');
select ok(not has_function_privilege('anon', 'public.game_session_gm_summary(uuid,int)', 'execute'), 'nor ask for a summary');
select ok(not has_function_privilege('anon', 'public.export_game_sessions()', 'execute'), 'nor export');
select ok(not has_function_privilege('authenticated', 'public.game_session_json(public.game_sessions)', 'execute'), 'the helper is private');

-- An event outside a session is as normal as ever.
set local role service_role;
select is(pg_temp.say('a7000000-0000-0000-0000-000000000001', 'Antes de empezar'), 1::bigint, 'a line before any session is written');
reset role;

-- Who may run a session.
set local role authenticated;
select pg_temp.as_user('cccccccc-cccc-cccc-cccc-cccccccccccc');
select throws_ok($$ select public.session_start('a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'a stranger cannot start a session');
select throws_ok($$ select public.session_end('a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor end one');
select pg_temp.as_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select throws_ok($$ select public.session_start('a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'a player cannot start one');
select throws_ok($$ select public.session_end('a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor end one');
select throws_ok($$ select public.session_start('a7000000-0000-0000-0000-000000000099') $$, '42501', null, 'no table, no session');
select throws_ok($$ select public.session_start(null) $$, '42501', null, 'and no null');
select throws_ok($$ select public.session_start('a7000000-0000-0000-0000-000000000003') $$, '42501', null, 'a player of another table cannot');
reset role;
set local role anon;
select throws_ok($$ select public.session_start('a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'anonymous cannot start one');
reset role;
set local role service_role;
select throws_ok($$ select public.session_start('a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'the service role has no person, so it cannot run a session as the gm');
select throws_ok($$ select public.session_end('a7000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor close one');
reset role;
select is((select count(*)::int from public.game_sessions), 0, 'none of that made a session');
select is((select count(*)::int from public.game_events where kind = 'session'), 0, 'or a line');

-- The game master starts one.
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into got select 1, public.session_start('a7000000-0000-0000-0000-000000000001');
insert into got select 2, public.session_start('a7000000-0000-0000-0000-000000000001');
reset role;
select is((select r ->> 'changed' from got where n = 1), 'true', 'the game master starts a session');
select is((select r -> 'session' ->> 'number' from got where n = 1), '1', 'the first is number 1');
select is((select r -> 'session' ->> 'from_seq' from got where n = 1), '2', 'it starts at its own line of the record');
select is((select r -> 'session' ->> 'summary_state' from got where n = 1), 'none', 'with no summary yet');
select is((select r -> 'session' ->> 'ended_at' from got where n = 1), null, 'and open');
select is((select r ->> 'changed' from got where n = 2), 'false', 'starting again changes nothing');
select is((select r -> 'session' ->> 'id' from got where n = 2), (select r -> 'session' ->> 'id' from got where n = 1), 'and answers the open one');
select is((select count(*)::int from public.game_sessions where campaign_id = 'a7000000-0000-0000-0000-000000000001'), 1, 'there is one session');
select is((select count(*)::int from public.game_events where kind = 'session'), 1, 'and one line');
select results_eq(
  $$ select seq::int, actor_kind, actor_user_id::text, visibility, body from public.game_events where kind = 'session' $$,
  $$ values (2, 'person', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'all', '{"step":"start","number":1}'::jsonb) $$,
  'the line is the game master''s, for everyone, with the number'
);
select is(pg_temp.note('a7000000-0000-0000-0000-000000000001'), 1::bigint, 'the table is told that its sessions changed');
select is((select count(*)::int from public.table_notices where kind = 'sessions' and campaign_id::text like 'a7000000-%'), 1, 'and only that table');

-- What a person reads.
set local role authenticated;
select pg_temp.as_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is((select count(*)::int from public.game_sessions), 1, 'a player reads the sessions of their table');
select is((select count(*)::int from public.table_notices where kind = 'sessions'), 1, 'and hears the notice');
select is(
  (select number from public.game_sessions where campaign_id = 'a7000000-0000-0000-0000-000000000001'), 1,
  'by the columns they have');
select throws_ok($$ select summary_gm from public.game_sessions $$, '42501', null, 'a player cannot select the summary of the game master');
select throws_ok($$ select * from public.game_sessions $$, '42501', null, 'nor with a star');
select throws_ok($$ select g.summary_gm from public.game_sessions g join public.campaigns c on c.id = g.campaign_id $$, '42501', null, 'nor by a join');
select throws_ok($$ select to_jsonb(g) from public.game_sessions g $$, '42501', null, 'nor as the row of the table');
select throws_ok($$ select count(*) from public.game_sessions where summary_gm is not null $$, '42501', null, 'nor by asking what it says');
select throws_ok($$ select public.game_session_gm_summary('a7000000-0000-0000-0000-000000000001', 1) $$, '42501', null, 'nor by the function of the game master');
select throws_ok($$ update public.game_sessions set summary = 'mío' $$, '42501', null, 'a player writes nothing');
reset role;

-- The game master closes it, with a combat running.
set local role service_role;
select pg_temp.say('a7000000-0000-0000-0000-000000000001', 'Durante la sesión');
reset role;
select public.combat_begin(
  'a7000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"77777777-7777-4777-8777-777777777771","position":2,"initiative":15,"controller":"player"},
    {"token_id":"77777777-7777-4777-8777-777777777772","position":1,"initiative":18,"controller":"gm"}]',
  '[]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
);
create temp table before_end as
select c.id, c.round, c.turn_position, c.version, (select count(*) from public.combatants k where k.combat_id = c.id) as n,
  (select t.combat_id from public.turn_states t where t.campaign_id = c.campaign_id) as turn_combat
from public.combats c where c.campaign_id = 'a7000000-0000-0000-0000-000000000001';
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into got select 3, public.session_end('a7000000-0000-0000-0000-000000000001');
insert into got select 4, public.session_end('a7000000-0000-0000-0000-000000000001');
reset role;
select is((select r ->> 'changed' from got where n = 3), 'true', 'the game master ends the session, with a combat on');
select is((select r -> 'session' ->> 'number' from got where n = 3), '1', 'it is the one that was open');
select is((select r -> 'session' ->> 'to_seq' from got where n = 3), (select max(seq)::text from public.game_events where kind = 'session'), 'it ends at its own line');
select ok((select r -> 'session' ->> 'ended_at' from got where n = 3) is not null, 'with the time');
select is((select r -> 'session' ->> 'summary_state' from got where n = 3), 'pending', 'and a summary to write');
select is((select r ->> 'changed' from got where n = 4), 'false', 'ending again says so');
select is((select r -> 'session' from got where n = 4), 'null'::jsonb, 'and that there is none open');
select is((select count(*)::int from public.game_events where kind = 'session'), 2, 'and writes nothing');
select results_eq(
  $$ select body from public.game_events where kind = 'session' order by seq $$,
  $$ values ('{"step":"start","number":1}'::jsonb), ('{"step":"end","number":1}'::jsonb) $$,
  'the record has the start and the end, with their number'
);
select is(
  (select to_seq - from_seq from public.game_sessions where campaign_id = 'a7000000-0000-0000-0000-000000000001'), 2::bigint,
  'the session covers the lines between them');
select results_eq(
  $$ select c.id, c.round, c.turn_position, c.version, (select count(*) from public.combatants k where k.combat_id = c.id),
       (select t.combat_id from public.turn_states t where t.campaign_id = c.campaign_id)
     from public.combats c where c.campaign_id = 'a7000000-0000-0000-0000-000000000001' $$,
  $$ select id, round, turn_position, version, n, turn_combat from before_end $$,
  'the combat is as it was'
);

-- Playing between sessions, and the next one.
set local role service_role;
select is(pg_temp.say('a7000000-0000-0000-0000-000000000001', 'Entre sesiones'), 5::bigint, 'a line after the end is written as ever');
reset role;
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into got select 5, public.session_start('a7000000-0000-0000-0000-000000000001');
reset role;
select is((select r -> 'session' ->> 'number' from got where n = 5), '2', 'the next session is number 2');
select is((select r -> 'session' ->> 'from_seq' from got where n = 5), '6', 'after the lines that belong to none');
select is((select count(*)::int from public.game_sessions where campaign_id = 'a7000000-0000-0000-0000-000000000001' and ended_at is null), 1, 'one is open');

-- The rule of one, as far as a test in one connection goes: the database refuses a second open one by itself.
select throws_ok(
  $$ insert into public.game_sessions (campaign_id, number, from_seq) values ('a7000000-0000-0000-0000-000000000001', 3, 7) $$,
  '23505', null, 'a second open session is refused by the index, whoever writes');
select throws_ok(
  $$ insert into public.game_sessions (campaign_id, number, from_seq, ended_at, to_seq)
     values ('a7000000-0000-0000-0000-000000000001', 1, 7, now(), 8) $$,
  '23505', null, 'and a number used twice');
select throws_ok(
  $$ insert into public.game_sessions (campaign_id, number, from_seq, ended_at) values ('a7000000-0000-0000-0000-000000000001', 3, 7, now()) $$,
  '23514', null, 'a closed session has its end line');
select throws_ok(
  $$ insert into public.game_sessions (campaign_id, number, from_seq, ended_at, to_seq)
     values ('a7000000-0000-0000-0000-000000000001', 3, 7, now(), 6) $$,
  '23514', null, 'after its start');
select throws_ok(
  $$ insert into public.game_sessions (campaign_id, number, from_seq, summary_state) values ('a7000000-0000-0000-0000-000000000001', 3, 7, 'ready') $$,
  '23514', null, 'an open session has no summary');
select throws_ok(
  $$ insert into public.game_sessions (campaign_id, number, from_seq, ended_at, to_seq, summary)
     values ('a7000000-0000-0000-0000-000000000001', 3, 7, now(), 8, repeat('x', 8001)) $$,
  '23514', null, 'a summary has a limit');
select throws_ok(
  $$ select public.append_game_event('a7000000-0000-0000-0000-000000000001', 'person', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null,
       'session', 'all', null, '{"step":"pause","number":2}', null) $$,
  '23514', null, 'a line of the record that is not a start or an end is refused');

-- The summaries. They are written by the server; here, by the owner of the database.
update public.game_sessions set summary = 'Para el grupo', summary_gm = 'Secreto del máster: el posadero es el espía', summary_state = 'ready'
  where campaign_id = 'a7000000-0000-0000-0000-000000000001' and number = 1;

set local role authenticated;
select pg_temp.as_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is((select summary from public.game_sessions where number = 1), 'Para el grupo', 'a player reads the summary of the group');
select is((select summary_state from public.game_sessions where number = 1), 'ready', 'and its state');
select throws_ok($$ select summary_gm from public.game_sessions $$, '42501', null, 'but the one of the game master is not theirs');
select throws_ok($$ select * from public.game_sessions $$, '42501', null, 'with no way round, by a star');
select throws_ok($$ select public.game_session_gm_summary('a7000000-0000-0000-0000-000000000001', 1) $$, '42501', null, 'or by the function');
select is((select public.export_game_sessions()), '[]'::jsonb, 'and their export has no sessions of a table they do not run');
select is(
  (select count(*)::int from public.game_events where body::text ilike '%espía%' or body::text ilike '%Secreto%'), 0,
  'the record of the table has no word of it');
select is(
  (select count(*)::int from public.table_notices where to_jsonb(table_notices)::text ilike '%espía%'), 0,
  'nor the notices');
select pg_temp.as_user('cccccccc-cccc-cccc-cccc-cccccccccccc');
select is((select count(*)::int from public.game_sessions), 0, 'a stranger reads no session');
select is((select count(*)::int from public.table_notices where kind = 'sessions'), 0, 'hears no notice');
select throws_ok($$ select public.game_session_gm_summary('a7000000-0000-0000-0000-000000000001', 1) $$, '42501', null, 'and cannot ask for the summary');
select is((select public.export_game_sessions()), '[]'::jsonb, 'nor export it');
reset role;
set local role anon;
select throws_ok($$ select count(*) from public.game_sessions $$, '42501', null, 'anonymous reads none');
reset role;

-- The game master asks for it by name; the table is run by the AI and the owner plays at it.
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(public.game_session_gm_summary('a7000000-0000-0000-0000-000000000001', 1), 'Secreto del máster: el posadero es el espía', 'the game master asks for it and gets it');
select is(public.game_session_gm_summary('a7000000-0000-0000-0000-000000000001', 9), null, 'a session that is not there has none');
select is(public.game_session_gm_summary('a7000000-0000-0000-0000-000000000001', 2), null, 'nor has one that is not written');
select is((select summary from public.game_sessions where number = 1), 'Para el grupo', 'the game master reads the summary of the group like anyone');
select throws_ok($$ select summary_gm from public.game_sessions $$, '42501', null, 'but selecting the other one fails even for them');
select throws_ok($$ select * from public.game_sessions $$, '42501', null, 'also with a star');
select is(
  (select r -> 'session' ? 'summary_gm' from got where n = 1), false, 'the answers of the functions never carry it');
select is(
  (select public.export_game_sessions() -> 0 ->> 'summary_gm'), 'Secreto del máster: el posadero es el espía',
  'only the export of the one who runs the table has it');
select is((select jsonb_array_length(public.export_game_sessions())), 2, 'with all their sessions');
select ok(
  (select jsonb_agg(e -> 'body') from jsonb_array_elements(public.export_game_events()) e where e ->> 'kind' = 'session') @> '[{"step":"start","number":1}]',
  'the lines of the record are in the export of their events, as they wrote them');
reset role;

-- The table that the AI runs, and the owner who plays in it.
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into got select 6, public.session_start('a7000000-0000-0000-0000-000000000002');
insert into got select 7, public.session_start('a7000000-0000-0000-0000-000000000003');
reset role;
select is((select r -> 'session' ->> 'number' from got where n = 6), '1', 'the person who made a table the AI runs still starts its sessions');
select is((select r -> 'session' ->> 'number' from got where n = 7), '1', 'and so do they in the one where they play: each table counts its own');
update public.game_sessions set summary_gm = 'Secreto en solitario', summary = 'Público en solitario'
  where campaign_id = 'a7000000-0000-0000-0000-000000000003';
set local role authenticated;
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select throws_ok($$ select summary_gm from public.game_sessions where campaign_id = 'a7000000-0000-0000-0000-000000000003' $$,
  '42501', null, 'the owner who plays does not get the secret by reading the table');
select is(public.game_session_gm_summary('a7000000-0000-0000-0000-000000000003', 1), 'Secreto en solitario', 'only by asking for it as the game master');
select pg_temp.as_user('dddddddd-dddd-dddd-dddd-dddddddddddd');
select is((select summary from public.game_sessions), 'Público en solitario', 'the player of that table reads the public one');
select throws_ok($$ select public.game_session_gm_summary('a7000000-0000-0000-0000-000000000003', 1) $$, '42501', null, 'and cannot ask for the other');
reset role;

-- Cascades: a campaign takes its sessions with it, and so does an account that owns it.
select is((select count(*)::int from public.game_sessions where campaign_id::text like 'a7000000-%'), 4, 'four sessions before');
delete from public.campaigns where id = 'a7000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.game_sessions where campaign_id = 'a7000000-0000-0000-0000-000000000002'), 0, 'deleting a campaign takes its sessions');
select is((select count(*)::int from public.game_sessions where campaign_id::text like 'a7000000-%'), 3, 'and only its own');
select public.delete_account_of('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is((select count(*)::int from public.game_sessions where campaign_id::text like 'a7000000-%'), 0, 'deleting the account of the owner takes the rest');
select is((select count(*)::int from public.game_events where kind = 'session' and campaign_id::text like 'a7000000-%'), 0, 'and their lines of the record');

select * from finish();
rollback;
