begin;
select plan(169);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- Alice runs both tables and owns them (the AI acts as her). The first has a combat, the second never does.
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Combate', 'srd-5.2', 'campaign', 'ia'),
  ('c5000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin combate', 'srd-5.2', 'campaign', 'ia');
insert into public.campaign_members (campaign_id, user_id, role)
select c.id, p.id, 'player'
from public.campaigns c, (values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid), ('dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid)
) as p(id)
where c.id::text like 'c5000000-%';

insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c5c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":12,"temporary":0}}'),
  ('c5c00000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Brisa"}');
insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e500000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000001', 'ai', null, 3);
insert into public.seat_characters (seat_id, character_id, principal) values
  ('5e500000-0000-0000-0000-000000000001', 'c5c00000-0000-0000-0000-000000000002', true);

create function pg_temp.tok(p_id text, p_side text, p_owner text, p_char text, p_label text, p_x int) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'side', p_side, 'owner_id', p_owner, 'character_id', p_char, 'x', p_x, 'y', 1,
    'size', 1, 'category', 'medium', 'label', p_label, 'speed_feet', 30, 'light', null, 'visible_to_party', true, 'hidden', false)
$$;

create temp table made on commit drop as
select
  (public.board_create(
    'c5000000-0000-0000-0000-000000000001', 'Posada', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    jsonb_build_array(
      pg_temp.tok('11111111-1111-4111-8111-111111111111', 'party', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c5c00000-0000-0000-0000-000000000001', 'Aldara', 1),
      pg_temp.tok('22222222-2222-4222-8222-222222222222', 'foe', null, null, 'Orco', 2),
      pg_temp.tok('33333333-3333-4333-8333-333333333333', 'party', null, 'c5c00000-0000-0000-0000-000000000002', 'Brisa', 3),
      pg_temp.tok('44444444-4444-4444-8444-444444444444', 'foe', null, null, 'Goblin', 4),
      pg_temp.tok('55555555-5555-4555-8555-555555555555', 'party', 'dddddddd-dddd-dddd-dddd-dddddddddddd', null, 'Dan', 5),
      pg_temp.tok('66666666-6666-4666-8666-666666666666', 'foe', null, null, 'Lobo', 6),
      pg_temp.tok('77777777-7777-4777-8777-777777777777', 'foe', null, null, 'Cultista', 7),
      pg_temp.tok('88888888-8888-4888-8888-888888888888', 'party', 'dddddddd-dddd-dddd-dddd-dddddddddddd', null, 'Mula', 8),
      pg_temp.tok('99999999-9999-4999-8999-999999999999', 'foe', null, null, 'Fantasma', 9)
    ),
    'AQ=='
  )->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from made)
  where id = 'c5000000-0000-0000-0000-000000000001';
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('b5000000-0000-0000-0000-000000000001', 'c5000000-0000-0000-0000-000000000002', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);

-- Alice is the one who asks of the functions that are a person's.
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

create temp table claims (name text primary key, r jsonb);
create function pg_temp.turn() returns public.turn_states language sql as $$
  select t from public.turn_states t where t.campaign_id = 'c5000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.combat() returns uuid language sql as $$
  select id from public.combats where campaign_id = 'c5000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.c() returns public.combats language sql as $$
  select c from public.combats c where c.campaign_id = 'c5000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.lease() returns uuid language sql as $$
  select lease_id from public.turn_states where campaign_id = 'c5000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.seen() returns text language sql as $$
  select concat_ws(' ', phase, coalesce(gm_step, '-')) from public.turn_states
  where campaign_id = 'c5000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.take(p_name text) returns jsonb language plpgsql as $$
declare r jsonb;
begin
  r := public.claim_turn_step('c5000000-0000-0000-0000-000000000001', 150);
  insert into claims values (p_name, r) on conflict (name) do update set r = excluded.r;
  return r;
end;
$$;
create function pg_temp.claimed(p_name text) returns jsonb language sql as $$ select r from claims where name = p_name $$;
create function pg_temp.go(p_position int) returns void language plpgsql as $$
begin
  update public.combats set turn_position = p_position, turn_done = false where id = pg_temp.combat();
  perform public.combat_enter_turn(pg_temp.combat());
end;
$$;
create function pg_temp.say(p_user uuid, p_style text) returns bigint language sql as $$
  select (public.append_game_event('c5000000-0000-0000-0000-000000000001', 'person', p_user, null,
    'message', 'all', null, jsonb_build_object('style', p_style, 'text', 'Hola'), null) ->> 'seq')::bigint
$$;
create function pg_temp.narration() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('actor_kind', 'ai_gm', 'kind', 'narration', 'visibility', 'all',
    'body', jsonb_build_object('text', 'Llueve.')))
$$;
create function pg_temp.companion_speech(p_actor text) returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('actor_kind', p_actor, 'actor_seat_id', '5e500000-0000-0000-0000-000000000001',
    'kind', 'speech', 'visibility', 'all', 'body', jsonb_build_object(
      'token_id', '33333333-3333-4333-8333-333333333333', 'name', 'Brisa', 'text', 'Vamos.')))
$$;
create function pg_temp.proposal(p_id text) returns void language sql as $$
  insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls) values
    (p_id::uuid, 'c5000000-0000-0000-0000-000000000001', (select board from made), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]')
$$;
create function pg_temp.finish(p_events jsonb, p_proposal uuid default null) returns jsonb language sql as $$
  select public.finish_turn_step('c5000000-0000-0000-0000-000000000001', pg_temp.lease(), p_events, p_proposal)
$$;
create function pg_temp.fail(p_error text, p_retryable boolean default true) returns jsonb language sql as $$
  select public.fail_turn_step('c5000000-0000-0000-0000-000000000001', pg_temp.lease(), p_error, p_retryable)
$$;
create function pg_temp.mode(p_mode text) returns void language sql as $$
  update public.campaigns set gm_mode = p_mode where id = 'c5000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.events() returns bigint language sql as $$
  select count(*) from public.game_events where campaign_id = 'c5000000-0000-0000-0000-000000000001'
$$;

-- The shape of what is kept.
select is(
  (select count(*)::int from information_schema.column_privileges
    where table_schema = 'public' and table_name = 'turn_states' and grantee = 'authenticated'
      and column_name in ('step_combat_id', 'step_kind')),
  0, 'nobody reads from the browser which combat a step was claimed in');
select throws_ok(
  $$ insert into public.turn_states (campaign_id, step_kind) values ('c5000000-0000-0000-0000-000000000002', 'foe') $$,
  '23514', null, 'a step kind comes with its combat');
select throws_ok(
  $$ insert into public.turn_states (campaign_id, step_combat_id, step_kind) values ('c5000000-0000-0000-0000-000000000002', gen_random_uuid(), 'dance') $$,
  '23514', null, 'and is one of the four');
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('combat_slot_controller', 'combat_step_kind', 'turn_step_mode', 'turn_release_step',
        'turn_leave_to_players', 'turn_mark_answered', 'claim_combat_step')
      and (has_function_privilege('service_role', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')
        or has_function_privilege('anon', p.oid, 'execute'))),
  0, 'nobody runs the helpers of the steps');
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname in ('claim_turn_step', 'finish_turn_step', 'fail_turn_step')
      and has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('authenticated', p.oid, 'execute')),
  3, 'and the three functions of a step are still the server''s');

-- Outside a combat nothing changes: the claim says what it said, and the lease is of no combat.
select public.turn_open('c5000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1);
create temp table plain as select public.claim_turn_step('c5000000-0000-0000-0000-000000000002', 150) as r;
select is((select array_agg(k order by k) from plain, jsonb_object_keys(r) k),
  array['answering_upto', 'attempt', 'gm_mode', 'lease_id', 'owner_id', 'round', 'step'],
  'a claim outside a combat has no combat in it');
select is((select r ->> 'step' from plain), 'gm', 'it is a step of the game master');
select is((select step_combat_id::text || step_kind from public.turn_states where campaign_id = 'c5000000-0000-0000-0000-000000000002'),
  null, 'with no combat kept');
select is((public.finish_turn_step('c5000000-0000-0000-0000-000000000002',
  (select lease_id from public.turn_states where campaign_id = 'c5000000-0000-0000-0000-000000000002'),
  '[]', null) ->> 'phase'), 'players', 'and finishes as in F3: no companion is left, so the table is with the players');

-- Starting the combat: slot 1 is a group of the game master, 2 Aldara, 3 Dan, 4 the companion, 5 the wolf,
-- 6 the cultist with the mule (of a player), 7 the ghost.
create temp table begun on commit drop as
select public.combat_begin(
  'c5000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":20,"controller":"gm"},
    {"token_id":"44444444-4444-4444-8444-444444444444","position":1,"initiative":20,"controller":"gm"},
    {"token_id":"11111111-1111-4111-8111-111111111111","position":2,"initiative":18,"controller":"player"},
    {"token_id":"55555555-5555-4555-8555-555555555555","position":3,"initiative":16,"controller":"player"},
    {"token_id":"33333333-3333-4333-8333-333333333333","position":4,"initiative":14,"controller":"companion",
     "seat_id":"5e500000-0000-0000-0000-000000000001"},
    {"token_id":"66666666-6666-4666-8666-666666666666","position":5,"initiative":12,"controller":"gm"},
    {"token_id":"77777777-7777-4777-8777-777777777777","position":6,"initiative":10,"controller":"gm"},
    {"token_id":"88888888-8888-4888-8888-888888888888","position":6,"initiative":10,"controller":"player"},
    {"token_id":"99999999-9999-4999-8999-999999999999","position":7,"initiative":8,"controller":"gm"}]',
  '[]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'
) as id;
select is(pg_temp.seen(), 'gm ai', 'the first slot is the game master''s, and the AI plays it');

-- Who owns a slot.
select is(public.combat_slot_controller(pg_temp.combat(), 1), 'gm', 'a group of creatures is the game master''s');
select is(public.combat_slot_controller(pg_temp.combat(), 2), 'player', 'a player''s');
select is(public.combat_slot_controller(pg_temp.combat(), 4), 'companion', 'a companion''s');
select is(public.combat_slot_controller(pg_temp.combat(), 6), 'player', 'a slot of a player and a creature goes to the player, as the table does');
select is(public.combat_slot_controller(pg_temp.combat(), 8), null::text, 'and nobody owns a slot nobody is in');

-- A turn of the game master's own is a foe, a group of creatures too.
select is((pg_temp.take('foe') -> 'combat' ->> 'kind'), 'foe', 'the slot of a group of creatures is a foe');
select is((pg_temp.claimed('foe') -> 'combat') - 'combat_id',
  '{"round": 1, "position": 1, "kind": "foe"}'::jsonb, 'at its round and its position');
select is((pg_temp.claimed('foe') -> 'combat' ->> 'combat_id')::uuid, pg_temp.combat(), 'in its combat');
select is(pg_temp.claimed('foe') ->> 'step', 'gm', 'it is a step of the game master');
select is((pg_temp.claimed('foe') ->> 'answering_upto')::bigint,
  (select coalesce(max(last_seq), 0) from public.game_event_counters where campaign_id = 'c5000000-0000-0000-0000-000000000001'),
  'which reads up to what is said now');
select is((pg_temp.turn()).step_kind, 'foe', 'the lease remembers the kind');
select is((pg_temp.turn()).step_combat_id, pg_temp.combat(), 'and the combat');
select is(pg_temp.take('again'), null::jsonb, 'a second claim finds the lease held');

-- A foe finishes: the turn only waits to be passed on.
create temp table foe_seen as select (pg_temp.c()).version as v, (pg_temp.turn()).answering_upto as upto;
create temp table old_lease as select pg_temp.lease() as lease;
select is((pg_temp.finish(pg_temp.narration()) ->> 'appended')::int, 1, 'the foe''s lines go into the record');
select is((pg_temp.c()).turn_done, true, 'and its turn is done');
select ok((pg_temp.c()).version > (select v from foe_seen), 'which is a new version of the combat');
select is(pg_temp.seen(), 'gm ai', 'the table stays with the game master');
select is(pg_temp.lease(), null::uuid, 'the lease is let go');
select is((pg_temp.turn()).step_kind, null::text, 'and with it the kind');
select is((pg_temp.turn()).answered_seq, (select upto from foe_seen), 'what was said until the step began is answered');
select is((pg_temp.turn()).combat_id, pg_temp.combat(), 'and the combat goes on');
select is(public.finish_turn_step('c5000000-0000-0000-0000-000000000001', (select lease from old_lease), '[]', null), null::jsonb,
  'the same step finished twice changes nothing');

-- A turn that is done is closed, in any mode and whatever the phase.
select is((pg_temp.take('close') -> 'combat' ->> 'kind'), 'close', 'a turn that is done is a close');
select is(pg_temp.claimed('close') ->> 'step', 'gm', 'whose step is the game master''s');
select is((pg_temp.turn()).step_kind, 'close', 'the lease says so');
select throws_ok($$ select pg_temp.finish(pg_temp.narration()) $$, '22023', null, 'a close says nothing');
select pg_temp.proposal('d5000000-0000-0000-0000-000000000001');
select throws_ok($$ select pg_temp.finish('[]', 'd5000000-0000-0000-0000-000000000001') $$, '22023', null, 'and proposes nothing');
select is(pg_temp.finish('[]') ->> 'appended', '0', 'it finishes with nothing');
select is((pg_temp.c()).turn_done, true, 'the turn is still only waiting to be passed on');
select is(pg_temp.lease(), null::uuid, 'with no lease held');
select pg_temp.mode('humano');
select is((pg_temp.take('close_h') -> 'combat' ->> 'kind'), 'close', 'with a person as game master too');
select pg_temp.finish('[]');
select pg_temp.mode('copiloto');
select is((pg_temp.take('close_c') -> 'combat' ->> 'kind'), 'close', 'with the copilot');
select is(pg_temp.claimed('close_c') ->> 'gm_mode', 'copiloto', 'which the claim says');
select pg_temp.finish('[]');
select pg_temp.mode('ia');
update public.turn_states set phase = 'players', gm_step = null where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select is((pg_temp.take('close_p') -> 'combat' ->> 'kind'), 'close', 'and when the table is with the players');
select pg_temp.fail('timeout');
select is(pg_temp.lease(), null::uuid, 'a close that fails only lets go of its lease');
select is((pg_temp.turn()).attempts || ' ' || coalesce((pg_temp.turn()).last_error, '-') || ' ' || (pg_temp.c()).turn_done, '0 - true',
  'and counts no try, because there was no model');
select is(pg_temp.take('close_again') -> 'combat' ->> 'kind', 'close', 'it is claimed again');
select pg_temp.finish('[]');

-- Passing the turn takes it on: the turn is not done in the next one, and a stale step does nothing.
select is(public.combat_advance(pg_temp.combat(), 1, 1, 1, 2, '[]') ->> 'applied', 'true', 'the turn is passed on');
select is((pg_temp.c()).turn_done, false, 'which is not done');
select is(pg_temp.seen(), 'players -', 'a player''s slot is the players''');
select is(pg_temp.take('players'), null::jsonb, 'and nothing is handed out for it');

-- A player acts: the game master answers inside that turn.
select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', 'action');
select is(pg_temp.seen(), 'players -', 'what someone out of turn does opens nothing');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select is(pg_temp.seen(), 'gm ai', 'what the player in turn does opens an answer');
select is((pg_temp.take('answer') -> 'combat' ->> 'kind'), 'answer', 'which is an answer, because the slot is a player''s');
select is(pg_temp.claimed('answer') -> 'combat' ->> 'position', '2', 'in that turn');
create temp table answer_seen as select (pg_temp.turn()).answering_upto as upto;
select is(pg_temp.finish(pg_temp.narration()) ->> 'phase', 'players', 'it gives the turn back to the players');
select is((pg_temp.c()).turn_position || ' ' || (pg_temp.c()).turn_done || ' ' || (pg_temp.c()).round, '2 false 1', 'of the same turn, not done');
select is((pg_temp.turn()).step_kind, null::text, 'with no lease');
select is(pg_temp.seen() || ' ' || coalesce((pg_temp.turn()).last_error, '-'), 'players - -', 'and no error');
select is((pg_temp.turn()).answered_seq, (select upto from answer_seen), 'what was answered is');
select is(pg_temp.take('players2'), null::jsonb, 'and nothing is handed out until the player does something else');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'speech');
select is((pg_temp.take('answer2') -> 'combat' ->> 'kind'), 'answer', 'a second answer in the same turn is possible');
select pg_temp.finish('[]');

-- A step that goes to a player and does not come back: it fails.
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select pg_temp.take('answer3');
select is(pg_temp.fail('unavailable') ->> 'attempts', '1', 'an answer that fails is tried again');
select is(pg_temp.seen(), 'gm ai', 'by the game master');
select is(pg_temp.take('wait'), null::jsonb, 'after the wait');
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select is((pg_temp.take('answer4') -> 'combat' ->> 'kind'), 'answer', 'of the same kind');
select pg_temp.fail('unavailable');
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select pg_temp.take('answer5');
select is(pg_temp.fail('unavailable') ->> 'phase', 'players', 'with no tries left it goes back to the players');
select is((pg_temp.turn()).last_error, 'unavailable', 'with the error');
select is((pg_temp.c()).turn_position || ' ' || (pg_temp.c()).turn_done, '2 false', 'in the same turn, not lost');
select is((pg_temp.turn()).attempts, 0::smallint, 'and the count of tries is new');

-- The same by a lease that runs out.
select pg_temp.go(2);
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select pg_temp.take('answer6');
update public.turn_states set busy_until = now() - interval '1 second', attempts = 2 where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select is(pg_temp.take('timed_out'), null::jsonb, 'an answer that times out for the third time gives nothing more');
select is(pg_temp.seen() || ' ' || (pg_temp.turn()).last_error, 'players - timeout', 'and gives the turn back to the players');

-- A turn of a player and a creature in one slot is the player's.
select pg_temp.go(6);
select is(pg_temp.seen(), 'players -', 'a slot with a player in it is the players''');
select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', 'action');
select is((pg_temp.take('mixed') -> 'combat' ->> 'kind'), 'answer', 'so the answer is an answer, and not a foe');
select pg_temp.finish('[]');
select is(pg_temp.seen(), 'players -', 'which goes back to the players');

-- A foe turn is also a foe where the token that opened it is somebody''s.
select pg_temp.go(5);
select is((pg_temp.take('wolf') -> 'combat' ->> 'kind'), 'foe', 'a lone creature is a foe');
select is(pg_temp.fail('out_of_budget') ->> 'attempts', '0', 'a foe that cannot be tried again');
select is((pg_temp.c()).turn_done, true, 'loses the turn at once');
select is(pg_temp.seen() || ' ' || coalesce((pg_temp.turn()).last_error, '-'), 'gm ai -', 'and the table is not hung, nor does it blame the players');
select is(pg_temp.take('wolf_close') -> 'combat' ->> 'kind', 'close', 'it is passed on');
select pg_temp.finish('[]');

-- A foe that is tried again, and gives up.
select pg_temp.go(5);
select pg_temp.take('wolf2');
select is(pg_temp.fail('unavailable') ->> 'attempts', '1', 'a foe that fails is tried again');
select is((pg_temp.c()).turn_done, false, 'without losing the turn');
select is(pg_temp.take('wolf_wait'), null::jsonb, 'after the wait');
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select is(pg_temp.take('wolf3') -> 'combat' ->> 'kind', 'foe', 'as a foe');
select pg_temp.fail('timeout');
update public.turn_states set retry_at = now() - interval '1 second' where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select pg_temp.take('wolf4');
select pg_temp.fail('invalid_reply');
select is((pg_temp.c()).turn_done, true, 'three tries and the turn is lost');
select is((pg_temp.turn()).last_error, null::text, 'with nothing for the players to retry');

-- A lease that runs out in a foe turn.
select pg_temp.go(5);
select pg_temp.take('wolf5');
create temp table lost_lease as select pg_temp.lease() as lease;
update public.turn_states set busy_until = now() - interval '1 second' where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select is(pg_temp.take('lost'), null::jsonb, 'a foe step that never came back is found by the next claim');
select is((pg_temp.turn()).attempts || ' ' || (pg_temp.turn()).last_error, '1 timeout', 'it counts as a failed try');
select is(public.finish_turn_step('c5000000-0000-0000-0000-000000000001', (select lease from lost_lease), pg_temp.narration(), null),
  null::jsonb, 'and the step that comes back late changes nothing');
update public.turn_states set retry_at = now() - interval '1 second', attempts = 2 where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select pg_temp.take('wolf6');
update public.turn_states set busy_until = now() - interval '1 second' where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select is(pg_temp.take('lost2') -> 'combat' ->> 'kind', 'close', 'three that time out lose the turn, and the next claim closes it');
select is((pg_temp.c()).turn_done, true, 'which is done');
select pg_temp.finish('[]');

-- A turn that has moved is not played by the step that began it.
select pg_temp.go(1);
select pg_temp.take('moving');
create temp table moving_lease as select pg_temp.lease() as lease;
select public.combat_advance(pg_temp.combat(), 1, 1, 1, 2, '[]');
select is(public.finish_turn_step('c5000000-0000-0000-0000-000000000001', (select lease from moving_lease), pg_temp.narration(), null),
  null::jsonb, 'the step of a turn that was passed on in the meantime finishes nothing');
select is((pg_temp.c()).turn_position || ' ' || (pg_temp.c()).turn_done, '2 false', 'and the new turn is as it was');
select is(public.fail_turn_step('c5000000-0000-0000-0000-000000000001', (select lease from moving_lease), 'timeout', true), null::jsonb,
  'nor does it fail anything');

-- A companion.
select pg_temp.go(4);
select is(pg_temp.seen(), 'companions -', 'a companion''s slot is the companions''');
select is((pg_temp.take('comp') -> 'combat' ->> 'kind'), 'companion', 'and its step a companion');
select is(pg_temp.claimed('comp') ->> 'step', 'companion', 'of the kind F3 knows');
select is((pg_temp.claimed('comp') ->> 'seat_id')::uuid, '5e500000-0000-0000-0000-000000000001'::uuid, 'for the seat of the slot');
select is(pg_temp.claimed('comp') -> 'combat' ->> 'position', '4', 'at its position');
select throws_ok(format($$ select pg_temp.finish(%L) $$, pg_temp.companion_speech('ai_gm')), '22023', null,
  'a companion''s step has only its companion''s lines');
select is(pg_temp.finish(pg_temp.companion_speech('companion')) ->> 'appended', '1', 'whose lines go in');
select is((pg_temp.c()).turn_done, true, 'and its turn is done');
select is(pg_temp.seen(), 'companions -', 'with the companions');
select is((pg_temp.turn()).acting_seat_id, '5e500000-0000-0000-0000-000000000001'::uuid, 'still at its seat');
select is(pg_temp.take('comp_close') -> 'combat' ->> 'kind', 'close', 'it is passed on');
select pg_temp.finish('[]');
select pg_temp.go(4);
select pg_temp.take('comp2');
select pg_temp.fail('no_board');
select is((pg_temp.c()).turn_done, true, 'a companion that cannot play loses the turn');
select is(pg_temp.seen(), 'companions -', 'and does not hang the table');
select pg_temp.go(4);
select pg_temp.take('comp3');
select is(pg_temp.fail('unavailable') ->> 'attempts', '1', 'one that can try again does');
update public.turn_states set retry_at = now() - interval '1 second', attempts = 2 where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select pg_temp.take('comp4');
select pg_temp.fail('unavailable');
select is((pg_temp.c()).turn_done, true, 'and loses it when the tries are over');

-- A slot nobody is left in is closed, not played.
delete from public.tokens where id = '99999999-9999-4999-8999-999999999999';
select pg_temp.go(7);
select is(pg_temp.seen(), 'gm ai', 'the table is with the game master in a slot that is empty');
select is((pg_temp.take('ghost') -> 'combat' ->> 'kind'), 'close', 'which is closed: there is nobody to play');
select pg_temp.finish('[]');

-- The humano table: nobody claims a foe.
select pg_temp.mode('humano');
select pg_temp.go(1);
select is(pg_temp.seen(), 'gm person', 'a person plays the game master''s slot');
select is(pg_temp.take('human'), null::jsonb, 'and no step is claimed for it');
select pg_temp.go(5);
update public.turn_states set gm_step = 'ai' where campaign_id = 'c5000000-0000-0000-0000-000000000001';
select is(pg_temp.take('changed'), null::jsonb, 'a table that became human with the step waiting gives nothing');
select is(pg_temp.seen(), 'gm person', 'and the step is a person''s');

-- A person answers, and says so.
select pg_temp.go(2);
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select is(pg_temp.seen(), 'gm person', 'a person answers the player in turn');
select is(pg_temp.take('human2'), null::jsonb, 'no step is claimed');
create temp table round_now as select (pg_temp.turn()).round as n;
select is(public.end_gm_answer('c5000000-0000-0000-0000-000000000001', (select n from round_now) + 1), false,
  'the answer of another round is not ended');
select is(public.end_gm_answer('c5000000-0000-0000-0000-000000000001', (select n from round_now)), true, 'the game master ends their answer');
select is(pg_temp.seen(), 'players -', 'and the turn goes back to the players');
select is((pg_temp.c()).turn_position || ' ' || (pg_temp.c()).turn_done, '2 false', 'the same turn, not done');
select is((pg_temp.turn()).answered_seq, (select last_seq from public.game_event_counters where campaign_id = 'c5000000-0000-0000-0000-000000000001'),
  'having answered all that was said');
select is(public.end_gm_answer('c5000000-0000-0000-0000-000000000001', (select n from round_now)), false, 'ending it twice does nothing');
select pg_temp.go(1);
select is(public.end_gm_answer('c5000000-0000-0000-0000-000000000001', (pg_temp.turn()).round), false,
  'the turn of a slot of the game master is passed on, not answered');
select is(pg_temp.seen(), 'gm person', 'and stays as it was');
select pg_temp.go(7);
select is(public.end_gm_answer('c5000000-0000-0000-0000-000000000001', (pg_temp.turn()).round), false, 'nor one nobody is in');

-- The copilot: a proposal for the turn of a foe, or for an answer.
select pg_temp.mode('copiloto');
select pg_temp.go(1);
select is(pg_temp.seen(), 'gm ai', 'the copilot plays a foe with the AI');
select is((pg_temp.take('cop') ->> 'gm_mode'), 'copiloto', 'which the claim says');
select is(pg_temp.finish('[]', 'd5000000-0000-0000-0000-000000000001') ->> 'gm_step', 'review', 'a foe''s proposal waits for the review');
select is((pg_temp.turn()).proposal_id, 'd5000000-0000-0000-0000-000000000001'::uuid, 'which is kept');
select is((pg_temp.c()).turn_done, false, 'the turn is not done yet');
select is(pg_temp.take('review'), null::jsonb, 'and nothing is handed out meanwhile');
select is(public.approve_gm_proposal('d5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false), true,
  'the game master approves it');
select is((pg_temp.c()).turn_done, true, 'and the turn of the foe is done: the server runs the calls and passes it');
select is(pg_temp.seen() || ' ' || coalesce((pg_temp.turn()).proposal_id::text, '-'), 'gm ai -', 'with no proposal waiting');
select is(pg_temp.take('cop_close') -> 'combat' ->> 'kind', 'close', 'it is closed');
select pg_temp.finish('[]');
select is(public.approve_gm_proposal('d5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false), false,
  'a proposal is approved once');

select pg_temp.proposal('d5000000-0000-0000-0000-000000000002');
select pg_temp.go(1);
select pg_temp.take('cop2');
select pg_temp.finish('[]', 'd5000000-0000-0000-0000-000000000002');
select is(public.discard_gm_proposal('d5000000-0000-0000-0000-000000000002'), true, 'a proposal of a foe is discarded');
select is(pg_temp.seen() || ' ' || (pg_temp.c()).turn_done, 'gm person false', 'and the turn is left to the game master in person');

select pg_temp.proposal('d5000000-0000-0000-0000-000000000003');
select pg_temp.go(2);
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select is((pg_temp.take('cop3') -> 'combat' ->> 'kind'), 'answer', 'an answer too is proposed');
select is(pg_temp.finish('[]', 'd5000000-0000-0000-0000-000000000003') ->> 'gm_step', 'review', 'and waits');
select is(public.approve_gm_proposal('d5000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false), true,
  'it is approved');
select is(pg_temp.seen() || ' ' || (pg_temp.c()).turn_done || ' ' || (pg_temp.c()).turn_position, 'players - false 2',
  'and the turn goes back to the player, in the same turn');

select pg_temp.proposal('d5000000-0000-0000-0000-000000000004');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select pg_temp.take('cop4');
select pg_temp.finish('[]', 'd5000000-0000-0000-0000-000000000004');
select is(public.discard_gm_proposal('d5000000-0000-0000-0000-000000000004'), true, 'the proposal of an answer is discarded');
select is(pg_temp.seen(), 'gm person', 'and left to the person');
select is(public.end_gm_answer('c5000000-0000-0000-0000-000000000001', (pg_temp.turn()).round), true, 'who answers when they want');
select is(pg_temp.seen(), 'players -', 'and the turn is the player''s again');
select pg_temp.mode('ia');

-- A step that began before the combat enters its first turn when it finishes.
select is(public.combat_finish(pg_temp.combat(), '[]'), true, 'the first combat ends');
select is(pg_temp.seen(), 'players -', 'with the table with the players');
select public.turn_open('c5000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action'));
select is(pg_temp.take('before') -> 'combat', null::jsonb, 'a step claimed with no combat has none');
select is((pg_temp.turn()).step_kind, null::text, 'and the lease has no combat');
create temp table begun2 on commit drop as
select public.combat_begin(
  'c5000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":20,"controller":"gm"},
    {"token_id":"11111111-1111-4111-8111-111111111111","position":2,"initiative":18,"controller":"player"}]', '[]'
) as id;
select is(pg_temp.seen() || ' ' || (pg_temp.turn()).combat_id, 'gm ai ' || (select id from begun2), 'the combat waits for it');
select is(pg_temp.finish(pg_temp.narration()) ->> 'appended', '1', 'the step finishes');
select is(pg_temp.seen() || ' ' || (pg_temp.c()).turn_position || ' ' || (pg_temp.c()).turn_done, 'gm ai 1 false',
  'and the first turn begins, not done');
select is(pg_temp.lease(), null::uuid, 'with no lease');
select is(pg_temp.take('first') -> 'combat' ->> 'kind', 'foe', 'whose first step is the first slot''s');
select pg_temp.finish('[]');

select public.combat_finish(pg_temp.combat(), '[]');
select public.turn_open('c5000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action'));
select pg_temp.take('before2');
select public.combat_begin(
  'c5000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":20,"controller":"player"}]', '[]'
);
select is(pg_temp.fail('unavailable') ->> 'attempts', '0', 'a step that began before the combat is not tried again');
select is(pg_temp.seen() || ' ' || coalesce((pg_temp.turn()).last_error, '-'), 'players - -', 'the first turn begins at once, a player''s');
select is(pg_temp.lease(), null::uuid, 'with no lease');

-- A combat that ends during its step: the table is with the players.
select public.combat_finish(pg_temp.combat(), '[]');
select public.combat_begin(
  'c5000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":20,"controller":"gm"},
    {"token_id":"11111111-1111-4111-8111-111111111111","position":2,"initiative":18,"controller":"player"}]', '[]'
);
select pg_temp.take('gone');
select is((pg_temp.turn()).step_kind, 'foe', 'a foe is playing');
select public.combat_finish(pg_temp.combat(), '[]');
select is(pg_temp.seen() || ' ' || (pg_temp.turn()).step_kind, 'gm ai foe', 'the lease of its step stays, to finish the turn');
select is(pg_temp.finish(pg_temp.narration()) ->> 'phase', 'players', 'its lines go in and the table is with the players');
select is((pg_temp.turn()).combat_id, null::uuid, 'with no combat');
select is((pg_temp.turn()).step_kind, null::text, 'and no lease');

select public.combat_begin(
  'c5000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":20,"controller":"gm"}]', '[]'
);
select pg_temp.take('gone2');
select public.combat_finish(pg_temp.combat(), '[]');
select is(pg_temp.fail('unavailable') ->> 'phase', 'players', 'a step that fails after its combat ended gives the table to the players');
select is(pg_temp.lease(), null::uuid, 'and is not tried again');

-- A combat that ends and another begins during the step: the new one enters its first turn.
select public.combat_begin(
  'c5000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"22222222-2222-4222-8222-222222222222","position":1,"initiative":20,"controller":"gm"}]', '[]'
);
select pg_temp.take('swap');
select public.combat_finish(pg_temp.combat(), '[]');
create temp table swapped on commit drop as
select public.combat_begin(
  'c5000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":20,"controller":"player"},
    {"token_id":"22222222-2222-4222-8222-222222222222","position":2,"initiative":10,"controller":"gm"}]', '[]'
) as id;
select is(pg_temp.finish('[]') ->> 'phase', 'players', 'the new combat enters its first turn, a player''s');
select is((pg_temp.c()).id, (select id from swapped), 'in the combat that is on');
select is((pg_temp.c()).turn_done, false, 'and the turn of the step of the other one is not marked');

select * from finish();
rollback;
