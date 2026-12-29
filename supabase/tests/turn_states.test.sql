begin;
select plan(168);

-- The rounds of these tests are opened by hand, one step at a time: the trigger that opens them when a line is
-- written (turn_open_on_action.test.sql) is out of the way.
alter table public.game_events disable trigger turn_open_on_action;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- Alice runs the table (and owns it, so the AI acts as her); Bob and Dan play; Carol is outside.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('f3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa de Alice', 'srd-5.2', 'campaign'),
  ('f3000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Otra de Alice', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('f3000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

-- The companions sit at positions 2 and 4, made in the reverse order; position 3 is an AI seat with
-- no character, and position 1 is a person.
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Brisa"}'),
  ('c3000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Roble"}');
insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e300000-0000-0000-0000-000000000004', 'f3000000-0000-0000-0000-000000000001', 'ai', null, 4),
  ('5e300000-0000-0000-0000-000000000003', 'f3000000-0000-0000-0000-000000000001', 'ai', null, 3),
  ('5e300000-0000-0000-0000-000000000002', 'f3000000-0000-0000-0000-000000000001', 'ai', null, 2),
  ('5e300000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', 'player', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1);
insert into public.seat_characters (seat_id, character_id, principal) values
  ('5e300000-0000-0000-0000-000000000004', 'c3000000-0000-0000-0000-000000000002', true),
  ('5e300000-0000-0000-0000-000000000002', 'c3000000-0000-0000-0000-000000000001', true);

-- Who asks, for the functions that are a person's: Bob, until the tests say otherwise.
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';

create function pg_temp.say(p_user uuid, p_style text, p_campaign uuid default 'f3000000-0000-0000-0000-000000000001')
returns bigint language sql as $$
  select (public.append_game_event(p_campaign, 'person', p_user, null, 'message', 'all', null,
    jsonb_build_object('style', p_style, 'text', 'Hola'), null) ->> 'seq')::bigint;
$$;
create function pg_temp.turn(p_campaign uuid default 'f3000000-0000-0000-0000-000000000001')
returns public.turn_states language sql as $$
  select t from public.turn_states t where t.campaign_id = p_campaign;
$$;
create function pg_temp.lease(p_campaign uuid default 'f3000000-0000-0000-0000-000000000001')
returns uuid language sql as $$
  select lease_id from public.turn_states where campaign_id = p_campaign;
$$;
create function pg_temp.speech(p_actor text, p_seat uuid default null)
returns jsonb language sql as $$
  select jsonb_strip_nulls(jsonb_build_object('actor_kind', p_actor, 'actor_seat_id', p_seat, 'kind', 'speech',
    'visibility', 'all', 'body', jsonb_build_object('token_id', '11111111-1111-4111-8111-111111111111', 'name', 'Brisa', 'text', 'Vamos.')));
$$;
create function pg_temp.events(p_campaign uuid default 'f3000000-0000-0000-0000-000000000001')
returns bigint language sql as $$
  select count(*) from public.game_events where campaign_id = p_campaign;
$$;
-- A new transaction would start with no notice told yet.
create function pg_temp.next_transaction() returns void language sql as $$
  select set_config('bedian.noticed.' || key, '', true) from (values
    ('turn_f3000000000000000000000000000001'), ('events_f3000000000000000000000000000001')
  ) as keys (key)
$$;
create function pg_temp.hold_lock(p_campaign uuid default 'f3000000-0000-0000-0000-000000000001')
returns boolean language sql as $$
  select exists (
    select 1 from pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid()
      and ((classid::bigint << 32) | objid::bigint) = hashtextextended('game_events:campaign:' || p_campaign::text, 0)
  );
$$;

-- The speech block of the record.
select lives_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"Brisa","text":"Vamos."}', null) $$,
  'a speech carries the token, the name and the text');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"Brisa","text":"Vamos.","style":"x"}', null) $$,
  '23514', null, 'and nothing else');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"name":"Brisa","text":"Vamos."}', null) $$,
  '23514', null, 'it needs its token');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"no","name":"Brisa","text":"Vamos."}', null) $$,
  '23514', null, 'which is an id');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"","text":"Vamos."}', null) $$,
  '23514', null, 'a name is not empty');
select throws_ok(format($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"%s","text":"Vamos."}', null) $$, repeat('n', 81)),
  '23514', null, 'nor longer than 80');
select lives_ok(format($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"Brisa","text":"%s"}', null) $$, repeat('t', 400)),
  'a text may be 400 long');
select throws_ok(format($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"Brisa","text":"%s"}', null) $$, repeat('t', 401)),
  '23514', null, 'and no longer');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'speech', 'all', null,
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"Brisa","text":""}', null) $$,
  '23514', null, 'and not empty');
select throws_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'narration', 'all', null,
  '{"text":"Llueve.","token_id":"11111111-1111-4111-8111-111111111111"}', null) $$,
  '23514', null, 'a narration takes no new key');
select lives_ok($$ select public.append_game_event('f3000000-0000-0000-0000-000000000002', 'ai_gm', null, null, 'narration', 'all', null,
  '{"text":"Llueve.","speaker":"Brisa"}', null) $$,
  'and keeps its body');

-- The table of the turn.
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
    where table_schema = 'public' and table_name = 'turn_states'),
  array['campaign_id', 'round', 'phase', 'gm_step', 'proposal_id', 'opened_by', 'opened_seq', 'answering_upto',
    'answered_seq', 'companion_after', 'acting_seat_id', 'attempts', 'retry_at', 'last_error', 'busy_until',
    'lease_id', 'updated_at', 'combat_id', 'step_combat_id', 'step_kind', 'doing', 'step', 'max_steps'],
  'a turn has the columns of the design');
select ok((select relrowsecurity from pg_class where oid = 'public.turn_states'::regclass), 'it has row level security on');
select is(
  (select array_agg(column_name::text order by column_name) from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'turn_states' and grantee = 'authenticated' and privilege_type = 'SELECT'),
  array['acting_seat_id', 'answered_seq', 'attempts', 'busy_until', 'campaign_id', 'combat_id', 'companion_after', 'doing',
    'gm_step', 'last_error', 'max_steps', 'opened_by', 'opened_seq', 'phase', 'retry_at', 'round', 'step', 'updated_at'],
  'a person reads all but the lease, the proposal and what the answer covers');
select ok(not has_table_privilege('authenticated', 'public.turn_states', 'insert'), 'nobody inserts from the browser');
select ok(not has_table_privilege('authenticated', 'public.turn_states', 'update'), 'nor updates');
select ok(not has_table_privilege('authenticated', 'public.turn_states', 'delete'), 'nor deletes');
select ok(not has_table_privilege('anon', 'public.turn_states', 'select'), 'anon reads nothing');
select is(
  (select count(*)::int from pg_trigger where tgname = 'table_notice_turn' and tgrelid = 'public.turn_states'::regclass),
  1, 'a change of the turn is a notice');

select is(
  (select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like 'turn\_%' or p.proname in ('claim_turn_step', 'finish_turn_step', 'fail_turn_step', 'end_gm_answer', 'retry_turn'))
    and p.proname <> 'turn_states'),
  22, 'twenty-two functions keep the turn');
select is(
  (select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like 'turn\_%' or p.proname in ('claim_turn_step', 'finish_turn_step', 'fail_turn_step', 'end_gm_answer', 'retry_turn'))
    and p.prosecdef and p.proconfig = array['search_path=""']),
  22, 'all of them run as the owner with an empty search path');
select is(
  (select count(*)::int from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like 'turn\_%' or p.proname in ('claim_turn_step', 'finish_turn_step', 'fail_turn_step', 'end_gm_answer', 'retry_turn'))
    and has_function_privilege('anon', p.oid, 'execute')),
  0, 'anon runs none');
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like 'turn\_%' or p.proname in ('claim_turn_step', 'finish_turn_step', 'fail_turn_step', 'end_gm_answer', 'retry_turn'))
    and has_function_privilege('authenticated', p.oid, 'execute')),
  array['end_gm_answer', 'retry_turn'], 'a person runs the two that are theirs');
select is(
  (select array_agg(p.proname::text order by p.proname) from pg_proc p where p.pronamespace = 'public'::regnamespace
    and (p.proname like 'turn\_%' or p.proname in ('claim_turn_step', 'finish_turn_step', 'fail_turn_step', 'end_gm_answer', 'retry_turn'))
    and has_function_privilege('service_role', p.oid, 'execute')),
  array['claim_turn_step', 'fail_turn_step', 'finish_turn_step', 'turn_progress'], 'and the service role runs the four of the steps');

-- Nothing is there until it is used, and a claim finds nothing to do in a table with the players.
select is((select count(*)::int from public.turn_states where campaign_id = 'f3000000-0000-0000-0000-000000000001'), 0, 'a table has no turn until it is used');
select ok(not pg_temp.hold_lock(), 'nor has the record been locked');
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'with the players, there is no step to claim');
select ok(pg_temp.hold_lock(), 'a claim takes the lock of the record');
select is((pg_temp.turn()).phase, 'players', 'and the turn starts with the players');
select throws_ok($$ select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 0) $$, '22023', null, 'a lease lasts at least a second');
select throws_ok($$ select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 601) $$, '22023', null, 'and at most ten minutes');
select is(public.claim_turn_step(gen_random_uuid(), 150), null::jsonb, 'a table that does not exist has none');

-- A round opens with the players' action.
select is(public.turn_open('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action')),
  true, 'a message opens a round');
select is((pg_temp.turn()).round, 1::bigint, 'the first');
select is((pg_temp.turn()).phase, 'gm', 'with the game master');
select is((pg_temp.turn()).gm_step, 'ai', 'which is the AI when the mode is ia');
select is((pg_temp.turn()).opened_by, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'opened by who spoke');
select is((pg_temp.turn()).opened_seq, 1::bigint, 'at its event');
select is(public.turn_open('f3000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', 'speech')),
  false, 'a second one in that round joins it');
select is((pg_temp.turn()).opened_by, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'and the round stays the first one''s');
select is((pg_temp.turn()).round, 1::bigint, 'it is not another round');

-- The step of the game master.
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'step'), 'gm', 'the game master''s step is claimed');
select is((pg_temp.turn()).answering_upto, 2::bigint, 'it covers what was said until then');
select is((pg_temp.turn()).busy_until > now() + interval '149 seconds', true, 'under a lease of the seconds asked');
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'a second claim gets nothing');
select is(public.turn_open('f3000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 3), false, 'a message after the claim does not join the round');
select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', 'action');
create temp table claimed as select pg_temp.lease() as lease;
select is((select lease from claimed) is not null, true, 'the lease is kept by the server');
select is(public.finish_turn_step('f3000000-0000-0000-0000-000000000001', gen_random_uuid(), '[]', null), null::jsonb, 'a lease that is not the one held changes nothing');
select is(public.finish_turn_step('f3000000-0000-0000-0000-000000000001', null, '[]', null), null::jsonb, 'nor does none');

select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[%s]', null) $$,
  (select lease from claimed), pg_temp.speech('companion', '5e300000-0000-0000-0000-000000000002')),
  '22023', null, 'the game master''s step takes no event of a companion');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[%s]', null) $$,
  (select lease from claimed), replace(pg_temp.speech('ai_gm')::text, '"speech"', '"message"')),
  '22023', null, 'nor one of a kind a step does not make');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[%s, %s]', null) $$,
  (select lease from claimed), pg_temp.speech('ai_gm'), replace(pg_temp.speech('ai_gm')::text, '"Vamos."', '""')),
  '23514', null, 'an event the record refuses refuses the step');
select is(pg_temp.events(), 3::bigint, 'and nothing of it is kept');
select is((pg_temp.turn()).phase, 'gm', 'the round has not moved');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '{}', null) $$, (select lease from claimed)),
  '22023', null, 'the events are a list');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[]', gen_random_uuid()) $$, (select lease from claimed)),
  '22023', null, 'a proposal must exist');

select is(
  (public.finish_turn_step('f3000000-0000-0000-0000-000000000001', (select lease from claimed),
    jsonb_build_array(pg_temp.speech('ai_gm'),
      jsonb_build_object('actor_kind', 'ai_gm', 'kind', 'narration', 'visibility', 'all', 'body', '{"text":"Llueve."}'::jsonb)), null) ->> 'appended')::int,
  2, 'the step finishes with its events');
select is((select array_agg(seq order by seq) from public.game_events
    where campaign_id = 'f3000000-0000-0000-0000-000000000001' and actor_kind = 'ai_gm'),
  array[4::bigint, 5], 'numbered after what was there, with no gap');
select is((select array_agg(kind order by seq) from public.game_events
    where campaign_id = 'f3000000-0000-0000-0000-000000000001' and actor_kind = 'ai_gm'),
  array['speech', 'narration'], 'in order, as the AI game master''s');
select is((pg_temp.turn()).phase, 'companions', 'and the round goes to the companions');
select is((pg_temp.turn()).answered_seq, 2::bigint, 'having answered what the claim covered, not what came after');
select is((pg_temp.turn()).lease_id, null::uuid, 'the lease is given back');
select is(public.finish_turn_step('f3000000-0000-0000-0000-000000000001', (select lease from claimed), '[]', null), null::jsonb,
  'finishing twice changes nothing');

-- The companions go in the order of their seats, once each.
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'seat_id')::uuid,
  '5e300000-0000-0000-0000-000000000002'::uuid, 'the first is the companion of the lowest position');
select is((pg_temp.turn()).acting_seat_id, '5e300000-0000-0000-0000-000000000002'::uuid, 'who is the one acting');
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'and has the step to themself');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[%s]', null) $$,
  pg_temp.lease(), pg_temp.speech('ai_gm')),
  '22023', null, 'a companion''s step takes no event of the game master');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[%s]', null) $$,
  pg_temp.lease(), pg_temp.speech('companion', '5e300000-0000-0000-0000-000000000004')),
  '22023', null, 'nor of another companion');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[%s]', null) $$,
  pg_temp.lease(), pg_temp.speech('companion')),
  '22023', null, 'nor of none');
select is(
  (public.finish_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(),
    jsonb_build_array(pg_temp.speech('companion', '5e300000-0000-0000-0000-000000000002')), null) ->> 'appended')::int,
  1, 'the companion''s own event is kept');
select is((select actor_seat_id from public.game_events
    where campaign_id = 'f3000000-0000-0000-0000-000000000001' and actor_kind = 'companion'),
  '5e300000-0000-0000-0000-000000000002'::uuid, 'as theirs, with their seat');
select is((pg_temp.turn()).companion_after, 2, 'the round remembers where the companions are');
select is((pg_temp.turn()).phase, 'companions', 'and goes on');
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'seat_id')::uuid,
  '5e300000-0000-0000-0000-000000000004'::uuid, 'the next is the one after, the seat with no character left out');

-- Someone spoke while the round ran: when it ends, the next begins.
select is(
  (public.finish_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), '[]', null) ->> 'phase'),
  'gm', 'with no companion left, the round ends and, as a message waits, another one opens');
select is((pg_temp.turn()).round, 2::bigint, 'the second round');
select is((pg_temp.turn()).opened_by, 'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid, 'opened for the one who was not answered');
select is((pg_temp.turn()).opened_seq, 3::bigint, 'at that event');
select is((pg_temp.turn()).companion_after, null::int, 'and the companions are all to come again');

-- Retries: three attempts, 10 seconds and then 30, and some errors that are not retried.
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'attempt')::int, 1, 'the first attempt');
select is((public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'unavailable', true) ->> 'attempts')::int, 1, 'a failure is counted');
select ok((pg_temp.turn()).retry_at between now() + interval '9 seconds' and now() + interval '11 seconds', 'to be tried after 10 seconds');
select is((pg_temp.turn()).last_error, 'unavailable', 'with its error');
select is((pg_temp.turn()).phase, 'gm', 'the round waits');
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'nobody claims it before then');
select is((pg_temp.turn()).answering_upto, null::bigint, 'and what is said meanwhile is covered by the next attempt');
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'attempt')::int, 2, 'then it does');
select is((public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'invalid_reply', true) ->> 'attempts')::int, 2, 'the second failure');
select ok((pg_temp.turn()).retry_at between now() + interval '29 seconds' and now() + interval '31 seconds', 'waits 30');
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'attempt')::int, 3, 'the third attempt');
select is((public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'unavailable', true) ->> 'phase'), 'players',
  'the third failure gives the table back to the players');
select is((pg_temp.turn()).last_error, 'unavailable', 'with the error to show');
select is((pg_temp.turn()).answered_seq, 2::bigint, 'and what was not answered still is not');
select is((pg_temp.turn()).attempts, 0::smallint, 'the attempts start over');
select is((pg_temp.turn()).gm_step, null::text, 'with no step of the game master');

select throws_ok($$ select public.fail_turn_step('f3000000-0000-0000-0000-000000000001', gen_random_uuid(), 'boom', true) $$,
  '22023', null, 'an error is one the row can keep');
select is(public.fail_turn_step('f3000000-0000-0000-0000-000000000001', gen_random_uuid(), 'unavailable', true), null::jsonb,
  'a failure with another lease changes nothing');

-- The error that cannot pass is not retried, and the round that failed is reopened by anyone.
select is(public.retry_turn('f3000000-0000-0000-0000-000000000001'), true, 'asking again reopens the round');
select is((pg_temp.turn()).round, 3::bigint, 'as a new one');
select is((pg_temp.turn()).last_error, null::text, 'with no error');
select is((pg_temp.turn()).phase, 'gm', 'with the game master');
select is(public.retry_turn('f3000000-0000-0000-0000-000000000001'), false, 'and there is nothing to retry now');
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select is((public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'out_of_budget', true) ->> 'phase'), 'players',
  'an exhausted budget is not tried again');
select is((pg_temp.turn()).last_error, 'out_of_budget', 'and says why');
select public.turn_open('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action'));
select is((pg_temp.turn()).round, 4::bigint, 'the next message opens the round again as well');
select is((pg_temp.turn()).last_error, null::text, 'clearing the error');
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select is((public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'no_board', true) ->> 'phase'), 'players', 'no board is not retried');
select public.retry_turn('f3000000-0000-0000-0000-000000000001');
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select is((public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'not_configured', true) ->> 'phase'), 'players', 'nor is a table with no AI');
select public.retry_turn('f3000000-0000-0000-0000-000000000001');
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select is((public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'unavailable', false) ->> 'phase'), 'players', 'a failure that says it cannot pass is not either');

-- A lease that runs out was a step that never came back.
select public.retry_turn('f3000000-0000-0000-0000-000000000001');
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
create temp table old_lease as select pg_temp.lease() as lease;
update public.turn_states set busy_until = now() - interval '1 second' where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'an expired lease is found by the next claim');
select is((pg_temp.turn()).attempts, 1::smallint, 'which counts it as a failed attempt');
select is((pg_temp.turn()).last_error, 'timeout', 'a timeout');
select is(public.finish_turn_step('f3000000-0000-0000-0000-000000000001', (select lease from old_lease), '[]', null), null::jsonb,
  'and the step that comes back late changes nothing');
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
update public.turn_states set busy_until = now() - interval '1 second', attempts = 2 where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select is((pg_temp.turn()).phase, 'players', 'three attempts that time out give the table back');
select is((pg_temp.turn()).last_error, 'timeout', 'with that error');

-- A companion that fails is skipped, and the round goes on.
select public.retry_turn('f3000000-0000-0000-0000-000000000001');
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), '[]', null);
select is((pg_temp.turn()).phase, 'companions', 'the companions are up');
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'no_board', true);
select is((pg_temp.turn()).companion_after, 2, 'a companion with no token on the board is skipped');
select is((pg_temp.turn()).phase, 'companions', 'and the round goes on');
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'seat_id')::uuid,
  '5e300000-0000-0000-0000-000000000004'::uuid, 'with the next');
select public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'unavailable', true);
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'unavailable', true);
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150);
select public.fail_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), 'unavailable', true);
select is((pg_temp.turn()).phase, 'players', 'a companion who fails three times is skipped too, and being the last, the round ends');
select is((pg_temp.turn()).last_error, null::text, 'without blaming the table');

-- What opens a round: what is said or done in character, and the game master's own only if it is the AI.
select is(public.turn_opens_round('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', '{"style":"ooc","text":"x"}'),
  false, 'but out of character never opens one');
select is(public.turn_opens_round('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', '{"style":"speech","text":"x"}'),
  true, 'speech does');
select is(public.turn_opens_round('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'roll', '{}'), false, 'a roll does not');
select is(public.turn_opens_round('f3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'message', '{"style":"action","text":"x"}'),
  true, 'with the AI as game master, the game master''s action does');
update public.campaigns set gm_mode = 'humano' where id = 'f3000000-0000-0000-0000-000000000001';
select is(public.turn_opens_round('f3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'message', '{"style":"action","text":"x"}'),
  false, 'with a person, it does not');
select is(public.turn_opens_round('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', '{"style":"action","text":"x"}'),
  true, 'and a player''s still does');

-- A person is the game master: nobody claims, and they end their answer themselves.
update public.turn_states set phase = 'players', gm_step = null, last_error = null, busy_until = null, lease_id = null,
  attempts = 0, retry_at = null where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select public.turn_open('f3000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', 'action'));
select is((pg_temp.turn()).gm_step, 'person', 'with a human game master the answer is theirs');
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'no step is claimed for it');
select is((pg_temp.turn()).busy_until, null::timestamptz, 'and there is no lease and no time limit');

create temp table round_before as select (pg_temp.turn()).round as n;
grant all on round_before to public;
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select public.end_gm_answer('f3000000-0000-0000-0000-000000000001', 5) $$, '42501', null, 'a player cannot end the answer');
select throws_ok($$ select public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) $$, '42501', null, 'nor claim a step');
select throws_ok($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', gen_random_uuid(), '[]', null) $$, '42501', null, 'nor finish one');
select throws_ok($$ select public.fail_turn_step('f3000000-0000-0000-0000-000000000001', gen_random_uuid(), 'timeout', true) $$, '42501', null, 'nor fail one');
select throws_ok($$ select public.turn_open('f3000000-0000-0000-0000-000000000001', null, 1) $$, '42501', null, 'nor open a round by hand');
select throws_ok($$ select public.turn_settle('f3000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor settle one');
select is(public.retry_turn('f3000000-0000-0000-0000-000000000001'), false, 'a player may retry, and finds nothing to');
select is((select count(*)::int from public.turn_states), 1, 'a member reads the turn of their table');
select is((select phase from public.turn_states), 'gm', 'and where it is');
select throws_ok($$ select lease_id from public.turn_states $$, '42501', null, 'but not its lease');
select throws_ok($$ select proposal_id from public.turn_states $$, '42501', null, 'nor its proposal');
select throws_ok($$ select answering_upto from public.turn_states $$, '42501', null, 'nor what the answer covers');
select throws_ok($$ update public.turn_states set round = 9 $$, '42501', null, 'and writes none of it');

set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.turn_states), 0, 'someone outside reads nothing');
select throws_ok($$ select public.retry_turn('f3000000-0000-0000-0000-000000000001') $$, '42501', null, 'nor retries a turn');
select throws_ok($$ select public.end_gm_answer('f3000000-0000-0000-0000-000000000001', 5) $$, '42501', null, 'nor ends an answer');

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(public.end_gm_answer('f3000000-0000-0000-0000-000000000001', 99), false, 'ending the answer of another round does nothing');
select is(public.end_gm_answer('f3000000-0000-0000-0000-000000000001', (select n from round_before)), true, 'the game master ends their answer of the round');
reset role;
select is((pg_temp.turn()).phase, 'companions', 'and the companions go on');
select is((pg_temp.turn()).answered_seq, pg_temp.events() + 0, 'having answered all that was said');
select is(public.end_gm_answer('f3000000-0000-0000-0000-000000000001', (select n from round_before)), false, 'ending it twice does nothing');

-- The copilot: its step makes a proposal for the game master to review, not events.
update public.campaigns set gm_mode = 'copiloto' where id = 'f3000000-0000-0000-0000-000000000001';
update public.turn_states set phase = 'players', gm_step = null, companion_after = null where campaign_id = 'f3000000-0000-0000-0000-000000000001';
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('b3000000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('b3000000-0000-0000-0000-000000000002', 'f3000000-0000-0000-0000-000000000002', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls) values
  ('d3000000-0000-0000-0000-000000000001', 'f3000000-0000-0000-0000-000000000001', 'b3000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]'),
  ('d3000000-0000-0000-0000-000000000002', 'f3000000-0000-0000-0000-000000000002', 'b3000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]');
select public.turn_open('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'speech'));
select is((pg_temp.turn()).gm_step, 'ai', 'with the copilot the AI still makes the first step');
select is((public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150) ->> 'gm_mode'), 'copiloto', 'and the claim says so');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[]', 'd3000000-0000-0000-0000-000000000002') $$, pg_temp.lease()),
  '22023', null, 'the proposal is one of this table');
select throws_ok(format($$ select public.finish_turn_step('f3000000-0000-0000-0000-000000000001', %L, '[%s]', 'd3000000-0000-0000-0000-000000000001') $$, pg_temp.lease(), pg_temp.speech('ai_gm')),
  '22023', null, 'and comes with no event');
select is((public.finish_turn_step('f3000000-0000-0000-0000-000000000001', pg_temp.lease(), '[]', 'd3000000-0000-0000-0000-000000000001') ->> 'gm_step'),
  'review', 'the round waits for the game master''s review');
select is((pg_temp.turn()).proposal_id, 'd3000000-0000-0000-0000-000000000001'::uuid, 'with the proposal kept');
select is((pg_temp.turn()).answering_upto is not null, true, 'and what the proposal covers, so that what is said meanwhile stays unanswered');
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'and no step is claimed meanwhile');
select is((pg_temp.turn()).busy_until, null::timestamptz, 'with no time limit');
select is((pg_temp.turn()).opened_seq is not null, true, 'it still says what opened the round');

-- A game master that changes the mode while the AI step waits: a person answers.
update public.turn_states set phase = 'players', gm_step = null, proposal_id = null where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select public.turn_open('f3000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action'));
update public.campaigns set gm_mode = 'humano' where id = 'f3000000-0000-0000-0000-000000000001';
select is(public.claim_turn_step('f3000000-0000-0000-0000-000000000001', 150), null::jsonb, 'a claim after the mode became human gives nothing');
select is((pg_temp.turn()).gm_step, 'person', 'and the step is a person''s');

-- The notice of the turn.
select pg_temp.next_transaction();
update public.turn_states set updated_at = now() where campaign_id = 'f3000000-0000-0000-0000-000000000001';
select ok(exists (select 1 from public.table_notices where campaign_id = 'f3000000-0000-0000-0000-000000000001' and kind = 'turn'), 'the turn has its notice');
select ok((select version from public.table_notices where campaign_id = 'f3000000-0000-0000-0000-000000000001' and kind = 'turn') > 1,
  'which grows with each change');
select is((select count(*)::int from public.table_notices where campaign_id = 'f3000000-0000-0000-0000-000000000001' and kind = 'turn'),
  1, 'one row for the table');

-- A table that goes takes its turn.
select lives_ok($$ delete from public.campaigns where id = 'f3000000-0000-0000-0000-000000000001' $$, 'a table can be deleted');
select is((select count(*)::int from public.turn_states where campaign_id = 'f3000000-0000-0000-0000-000000000001'), 0, 'and its turn goes with it');

select * from finish();
rollback;
