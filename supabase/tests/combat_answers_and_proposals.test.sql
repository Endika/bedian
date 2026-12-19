begin;
select plan(29);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- Alice owns the tables and the AI acts as her. The first has a combat, the second never does.
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c6000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Combate', 'srd-5.2', 'campaign', 'ia'),
  ('c6000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin combate', 'srd-5.2', 'campaign', 'copiloto');
insert into public.campaign_members (campaign_id, user_id, role)
select c.id, p.id, 'player'
from public.campaigns c, (values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid), ('dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid)
) as p(id)
where c.id::text like 'c6000000-%';
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c6c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":12,"temporary":0}}');

create function pg_temp.tok(p_id text, p_side text, p_owner text, p_char text, p_label text, p_x int) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'side', p_side, 'owner_id', p_owner, 'character_id', p_char, 'x', p_x, 'y', 1,
    'size', 1, 'category', 'medium', 'label', p_label, 'speed_feet', 30, 'light', null, 'visible_to_party', true, 'hidden', false)
$$;

create temp table made on commit drop as
select
  (public.board_create(
    'c6000000-0000-0000-0000-000000000001', 'Posada', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    jsonb_build_array(
      pg_temp.tok('11111111-1111-4111-8111-111111111111', 'party', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'c6c00000-0000-0000-0000-000000000001', 'Aldara', 1),
      pg_temp.tok('22222222-2222-4222-8222-222222222222', 'foe', null, null, 'Orco', 2),
      pg_temp.tok('55555555-5555-4555-8555-555555555555', 'party', 'dddddddd-dddd-dddd-dddd-dddddddddddd', null, 'Dan', 5)
    ),
    'AQ=='
  )->>'id')::uuid as board;
update public.campaigns set active_board_id = (select board from made)
  where id = 'c6000000-0000-0000-0000-000000000001';
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('b6000000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000002', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

create function pg_temp.turn() returns public.turn_states language sql as $$
  select t from public.turn_states t where t.campaign_id = 'c6000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.combat() returns uuid language sql as $$
  select id from public.combats where campaign_id = 'c6000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.c() returns public.combats language sql as $$
  select c from public.combats c where c.campaign_id = 'c6000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.seen() returns text language sql as $$
  select concat_ws(' ', phase, coalesce(gm_step, '-')) from public.turn_states
  where campaign_id = 'c6000000-0000-0000-0000-000000000001'
$$;
create function pg_temp.take() returns jsonb language sql as $$
  select public.claim_turn_step('c6000000-0000-0000-0000-000000000001', 150)
$$;
create function pg_temp.go(p_position int) returns void language plpgsql as $$
begin
  update public.combats set turn_position = p_position, turn_done = false where id = pg_temp.combat();
  perform public.combat_enter_turn(pg_temp.combat());
end;
$$;
create function pg_temp.say(p_user uuid, p_style text) returns bigint language sql as $$
  select (public.append_game_event('c6000000-0000-0000-0000-000000000001', 'person', p_user, null,
    'message', 'all', null, jsonb_build_object('style', p_style, 'text', 'Hola'), null) ->> 'seq')::bigint
$$;
create function pg_temp.finish(p_proposal uuid default null) returns jsonb language sql as $$
  select public.finish_turn_step('c6000000-0000-0000-0000-000000000001',
    (select lease_id from public.turn_states where campaign_id = 'c6000000-0000-0000-0000-000000000001'),
    '[]', p_proposal)
$$;
create function pg_temp.proposal(p_id text) returns void language sql as $$
  insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls) values
    (p_id::uuid, 'c6000000-0000-0000-0000-000000000001', (select board from made), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
     '[{"kind":"narration","text":"El orco ruge."}]', '[]')
$$;
create function pg_temp.events() returns bigint language sql as $$
  select count(*) from public.game_events where campaign_id = 'c6000000-0000-0000-0000-000000000001'
$$;

select is((select count(*)::int from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.proname = 'combat_reopen_if_asked'
    and (has_function_privilege('service_role', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'nobody runs the helper that reopens a turn');
select is((select count(*)::int from information_schema.role_table_grants
  where table_schema = 'public' and table_name = 'gm_combat_proposals' and grantee in ('anon', 'authenticated')),
  0, 'nobody reads from the browser which proposals belong to a turn');

-- Slot 1 is Aldara's (bob), slot 2 the orc's, slot 3 Dan's.
select public.combat_begin(
  'c6000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":20,"controller":"player"},
    {"token_id":"22222222-2222-4222-8222-222222222222","position":2,"initiative":15,"controller":"gm"},
    {"token_id":"55555555-5555-4555-8555-555555555555","position":3,"initiative":10,"controller":"player"}]',
  '[]', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(pg_temp.seen(), 'players -', 'the first turn is the player''s');

-- An answer that nobody spoke over gives the turn back and waits for the player.
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select is(pg_temp.take() -> 'combat' ->> 'kind', 'answer', 'the player acts and the game master answers');
select is(pg_temp.finish() ->> 'phase', 'players', 'with nothing said after it, the turn goes back to the player');

-- The player says something else while the AI answers: the turn is not left unanswered.
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select pg_temp.take();
create temp table first_answer as select (pg_temp.turn()).answering_upto as upto;
create temp table said_later as select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'speech') as seq;
select is(pg_temp.seen(), 'gm ai', 'what is said in the turn while its answer runs opens nothing yet');
select is(pg_temp.finish() ->> 'phase', 'gm', 'when the answer is over the turn is reopened');
select is(pg_temp.seen(), 'gm ai', 'for the game master to answer again');
select is((pg_temp.turn()).opened_seq, (select seq from said_later), 'from what was said after the first answer');
select is((pg_temp.turn()).opened_by, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'by the player of the turn');
select is(pg_temp.take() -> 'combat' ->> 'kind', 'answer', 'and the next claim is an answer');
select is((pg_temp.turn()).answered_seq, (select upto from first_answer), 'with only what the first answer covered marked as answered');
select is(pg_temp.finish() ->> 'phase', 'players', 'which ends when nothing more was said');

-- What does not ask for an answer does not reopen it.
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select pg_temp.take();
select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', 'action');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ooc');
select is(pg_temp.finish() ->> 'phase', 'players', 'what a player out of turn does, or out of character, is not an action of the turn');

-- A step that is not an answer never reopens the turn.
select pg_temp.go(2);
select is(pg_temp.take() -> 'combat' ->> 'kind', 'foe', 'the orc plays');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select is(pg_temp.finish() ->> 'phase', 'gm', 'a foe that finishes only waits to be passed on');
select is((pg_temp.c()).turn_done, true, 'whatever was said meanwhile');

-- The proposal of a step of a combat belongs to its turn.
select pg_temp.go(2);
select pg_temp.proposal('d6000000-0000-0000-0000-000000000001');
select pg_temp.take();
select pg_temp.finish('d6000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.gm_combat_proposals where proposal_id = 'd6000000-0000-0000-0000-000000000001'), 1,
  'it is kept apart as one of a turn');
create temp table before_approval as select pg_temp.events() as n;
select is(public.approve_gm_proposal('d6000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '[{"kind":"narration","text":"El orco ruge."}]', false), true, 'approved while its turn is the one that waits for it');
select pg_temp.go(2);
select pg_temp.proposal('d6000000-0000-0000-0000-000000000002');
select pg_temp.take();
select pg_temp.finish('d6000000-0000-0000-0000-000000000002');
select public.combat_advance(pg_temp.combat(), (pg_temp.c()).round, 2, (pg_temp.c()).round, 3, '[]');
create temp table before_stale as select pg_temp.events() as n;
select is(public.approve_gm_proposal('d6000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '[{"kind":"narration","text":"El orco ruge."}]', false), false, 'after the turn passed it is refused');
select is(pg_temp.events(), (select n from before_stale), 'and publishes nothing');
select is((select status from public.gm_proposals where id = 'd6000000-0000-0000-0000-000000000002'), 'discarded', 'it is discarded');

-- The same for an answer that waited in review: what the player said meanwhile is answered too.
select pg_temp.go(1);
select pg_temp.proposal('d6000000-0000-0000-0000-000000000004');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select pg_temp.take();
select is(pg_temp.finish('d6000000-0000-0000-0000-000000000004') ->> 'gm_step', 'review', 'an answer is proposed');
create temp table said_in_review as select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'speech') as seq;
select is(public.approve_gm_proposal('d6000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false), true,
  'and approved');
select is(pg_temp.seen(), 'gm ai', 'the turn is reopened for what was said while it waited');
select is((pg_temp.turn()).opened_seq, (select seq from said_in_review), 'from that line');
select pg_temp.take();
select pg_temp.finish();
select pg_temp.proposal('d6000000-0000-0000-0000-000000000005');
select pg_temp.say('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select pg_temp.take();
select pg_temp.finish('d6000000-0000-0000-0000-000000000005');
select public.approve_gm_proposal('d6000000-0000-0000-0000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false);
select is(pg_temp.seen(), 'players -', 'with nothing said meanwhile the turn goes back to the player');

-- A proposal of a table with no combat is as it was in F3.
select public.turn_open('c6000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1);
select public.claim_turn_step('c6000000-0000-0000-0000-000000000002', 150);
insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls) values
  ('d6000000-0000-0000-0000-000000000003', 'c6000000-0000-0000-0000-000000000002', 'b6000000-0000-0000-0000-000000000001',
   'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]');
select public.finish_turn_step('c6000000-0000-0000-0000-000000000002',
  (select lease_id from public.turn_states where campaign_id = 'c6000000-0000-0000-0000-000000000002'),
  '[]', 'd6000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.gm_combat_proposals where proposal_id = 'd6000000-0000-0000-0000-000000000003'), 0,
  'it is not kept as one of a turn');
select is(public.approve_gm_proposal('d6000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false), true,
  'and is approved');

select * from finish();
rollback;
