begin;
select plan(61);

-- The rounds of these tests are opened by hand, one step at a time: the trigger that opens them when a line is
-- written (turn_open_on_action.test.sql) is out of the way.
alter table public.game_events disable trigger turn_open_on_action;

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

-- Alice runs every table here and Bob plays at the first. One of them has a companion to act after
-- the game master; the rest have none, so a round that reaches the companions settles at once.
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('f4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Con compañero', 'srd-5.2', 'campaign', 'copiloto'),
  ('f4000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin compañero', 'srd-5.2', 'campaign', 'copiloto'),
  ('f4000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin ronda', 'srd-5.2', 'campaign', 'copiloto'),
  ('f4000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Otra propuesta', 'srd-5.2', 'campaign', 'copiloto'),
  ('f4000000-0000-0000-0000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Descartes', 'srd-5.2', 'campaign', 'copiloto'),
  ('f4000000-0000-0000-0000-000000000006', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Habla durante la revisión', 'srd-5.2', 'campaign', 'copiloto'),
  ('f4000000-0000-0000-0000-000000000007', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Quien habla no es una ficha', 'srd-5.2', 'campaign', 'copiloto');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('f4000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('f4000000-0000-0000-0000-000000000005', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('f4000000-0000-0000-0000-000000000006', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Brisa"}'),
  ('c4000000-0000-0000-0000-000000000006', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Roble"}');
insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e400000-0000-0000-0000-000000000001', 'f4000000-0000-0000-0000-000000000001', 'ai', null, 2),
  ('5e400000-0000-0000-0000-000000000006', 'f4000000-0000-0000-0000-000000000006', 'ai', null, 2);
insert into public.seat_characters (seat_id, character_id, principal) values
  ('5e400000-0000-0000-0000-000000000001', 'c4000000-0000-0000-0000-000000000001', true),
  ('5e400000-0000-0000-0000-000000000006', 'c4000000-0000-0000-0000-000000000006', true);
insert into public.boards (id, campaign_id, map_snapshot, schema_version)
select ('b400000' || n || '-0000-0000-0000-000000000001')::uuid, ('f4000000-0000-0000-0000-00000000000' || n)::uuid,
  '{"edges":"EQ==","zones":[],"tokens":[]}', 1
from generate_series(0, 7) as n(n) where n > 0;

-- A proposal waiting at each table: the first speaks as two tokens, one of which has no name.
insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls, names) values
  ('d4000000-0000-0000-0000-000000000001', 'f4000000-0000-0000-0000-000000000001', 'b4000001-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Cae la noche."},{"kind":"narration","text":"Un párrafo que se quita."},{"kind":"speech","speakerId":"11111111-1111-4111-8111-111111111111","text":"Quién va."},{"kind":"speech","speakerId":"22222222-2222-4222-8222-222222222222","text":"Nadie."}]',
    '[]', '{"11111111-1111-4111-8111-111111111111":"Mara","99999999-9999-4999-8999-999999999999":"Quien no habla"}'),
  ('d4000000-0000-0000-0000-000000000002', 'f4000000-0000-0000-0000-000000000002', 'b4000002-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"speech","speakerId":"11111111-1111-4111-8111-111111111111","text":"Hola."}]', '[]', ('{"11111111-1111-4111-8111-111111111111":"' || repeat('ñ', 100) || '"}')::jsonb),
  ('d4000000-0000-0000-0000-000000000003', 'f4000000-0000-0000-0000-000000000003', 'b4000003-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Sin ronda."}]', '[]', '{}'),
  ('d4000000-0000-0000-0000-000000000004', 'f4000000-0000-0000-0000-000000000004', 'b4000004-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Otra."}]', '[]', '{}'),
  ('d4000000-0000-0000-0000-000000000005', 'f4000000-0000-0000-0000-000000000005', 'b4000005-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Se descarta."}]', '[]', '{}'),
  ('d4000000-0000-0000-0000-000000000009', 'f4000000-0000-0000-0000-000000000006', 'b4000006-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Responde."}]', '[]', '{}'),
  ('d4000000-0000-0000-0000-00000000000a', 'f4000000-0000-0000-0000-000000000007', 'b4000007-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Cae la noche."},{"kind":"speech","speakerId":"el herrero","text":"Quién va."}]', '[]', '{"el herrero":"Herrero"}');

-- Tables 1, 2 and 5 are waiting on their proposal in review; table 4 on another one (not this
-- proposal), and table 3 has no round at all.
insert into public.turn_states (campaign_id, round, phase, gm_step, proposal_id, opened_by, opened_seq) values
  ('f4000000-0000-0000-0000-000000000001', 3, 'gm', 'review', 'd4000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1),
  ('f4000000-0000-0000-0000-000000000002', 1, 'gm', 'review', 'd4000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 1),
  ('f4000000-0000-0000-0000-000000000005', 7, 'gm', 'review', 'd4000000-0000-0000-0000-000000000005', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1);
insert into public.turn_states (campaign_id, round, phase, gm_step, opened_by, opened_seq) values
  ('f4000000-0000-0000-0000-000000000004', 2, 'gm', 'review', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1);

create function pg_temp.turn(p_campaign uuid) returns public.turn_states language sql as $$
  select t from public.turn_states t where t.campaign_id = p_campaign;
$$;
create function pg_temp.events(p_campaign uuid, p_kind text default null) returns bigint language sql as $$
  select count(*) from public.game_events where campaign_id = p_campaign and (p_kind is null or kind = p_kind);
$$;
create function pg_temp.hold_lock(p_campaign uuid) returns boolean language sql as $$
  select exists (
    select 1 from pg_locks
    where locktype = 'advisory' and pid = pg_backend_pid()
      and ((classid::bigint << 32) | objid::bigint) = hashtextextended('game_events:campaign:' || p_campaign::text, 0)
  );
$$;

-- Someone who is not a gm approves nothing and changes nothing.
select is(
  public.approve_gm_proposal('d4000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
    '[{"kind":"narration","text":"x"}]', false),
  false, 'a player cannot approve');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000001'), 0::bigint, 'and nothing is recorded');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000001')).gm_step, 'review', 'nor does the round move');
select is(public.approve_gm_proposal(gen_random_uuid(), 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false),
  false, 'a proposal that does not exist says false');

-- The gm approves, with the second paragraph removed (so it is not among the blocks).
select is(
  public.approve_gm_proposal('d4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Cae la noche."},{"kind":"speech","speakerId":"11111111-1111-4111-8111-111111111111","text":"Quién va."},{"kind":"speech","speakerId":"22222222-2222-4222-8222-222222222222","text":"Nadie."}]', true),
  true, 'a gm approves');
select is((select count(*)::int from public.table_narrations where proposal_id = 'd4000000-0000-0000-0000-000000000001'), 1,
  'the narration is still written for the screens that read it');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000001'), 3::bigint, 'one event for each block that stays');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000001', 'narration'), 1::bigint, 'one of them a narration');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000001', 'speech'), 2::bigint, 'and two speeches');
select is(
  (select array_agg(kind order by seq) from public.game_events where campaign_id = 'f4000000-0000-0000-0000-000000000001'),
  array['narration', 'speech', 'speech'], 'in the order of the blocks');
select is(
  (select body from public.game_events where campaign_id = 'f4000000-0000-0000-0000-000000000001' and kind = 'narration'),
  '{"text":"Cae la noche."}'::jsonb, 'the narration carries only its text');
select is(
  (select body from public.game_events where campaign_id = 'f4000000-0000-0000-0000-000000000001' and kind = 'speech' order by seq limit 1),
  '{"token_id":"11111111-1111-4111-8111-111111111111","name":"Mara","text":"Quién va."}'::jsonb,
  'a speech is named as the proposal names the token');
select is(
  (select body ->> 'name' from public.game_events where campaign_id = 'f4000000-0000-0000-0000-000000000001' and kind = 'speech' order by seq desc limit 1),
  'alguien', 'a token with no name is someone');
select is(
  (select count(*)::int from public.game_events
    where campaign_id = 'f4000000-0000-0000-0000-000000000001' and (body::text like '%Quien no habla%' or body::text like '%se quita%')),
  0, 'neither a token that only moves nor a removed paragraph is recorded');
select is(
  (select count(*)::int from public.game_events
    where campaign_id = 'f4000000-0000-0000-0000-000000000001' and visibility = 'all' and actor_kind = 'person'
      and actor_user_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' and actor_seat_id is null),
  3, 'all of them for the whole table, as the gm who approved');
select is(
  (select status from public.gm_proposals where id = 'd4000000-0000-0000-0000-000000000001'), 'approved', 'the proposal is approved');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000001')).phase, 'companions', 'the round moves to the companions');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000001')).gm_step, null::text, 'with no step of the game master');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000001')).proposal_id, null::uuid, 'nor a proposal');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000001')).round, 3::bigint, 'in the same round');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000001')).answered_seq, 0::bigint,
  'answered only what the proposal covered, not the events of the approval');
select is(pg_temp.hold_lock('f4000000-0000-0000-0000-000000000001'), true, 'with the lock of the record taken');
select is(public.approve_gm_proposal('d4000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false),
  false, 'a second approval says false');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000001'), 3::bigint, 'and records nothing');

-- With no companion to act, the round settles back with the players. A long name is cut to 80.
select is(
  public.approve_gm_proposal('d4000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"speech","speakerId":"11111111-1111-4111-8111-111111111111","text":"Hola."}]', false),
  true, 'a table without companions approves');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000002')).phase, 'players', 'and its round goes back to the players');
select is(
  (select char_length(body ->> 'name') from public.game_events where campaign_id = 'f4000000-0000-0000-0000-000000000002'),
  80, 'a name of the record is at most 80 characters');

-- A proposal that only moves has no blocks: nothing to record, but the round goes on.
update public.turn_states set phase = 'gm', gm_step = 'review', proposal_id = 'd4000000-0000-0000-0000-000000000005'
  where campaign_id = 'f4000000-0000-0000-0000-000000000005';
select is(public.approve_gm_proposal('d4000000-0000-0000-0000-000000000005', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false),
  true, 'a proposal with no blocks left is approved');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000005'), 0::bigint, 'and records nothing');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000005')).phase, 'players', 'yet the round moves on');

-- No round of its own: the turns are not touched, not even made.
select is(
  public.approve_gm_proposal('d4000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Sin ronda."}]', false),
  true, 'a table with no round approves');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000003', 'narration'), 1::bigint, 'and the record has it');
select is((select count(*)::int from public.turn_states where campaign_id = 'f4000000-0000-0000-0000-000000000003'), 0,
  'with no row of turns made for it');

-- A round that waits for another proposal is left alone.
select is(
  public.approve_gm_proposal('d4000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
    '[{"kind":"narration","text":"Otra."}]', false),
  true, 'a proposal the round does not wait for is approved');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000004')).phase, 'gm', 'and the round stays in the step of the game master');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000004')).gm_step, 'review', 'in review');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000004')).round, 2::bigint, 'of its round');

-- A round that has the proposal but is not in review (the AI still makes it) is left alone too.
insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls) values
  ('d4000000-0000-0000-0000-000000000006', 'f4000000-0000-0000-0000-000000000004', 'b4000004-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]');
update public.turn_states set gm_step = 'ai' where campaign_id = 'f4000000-0000-0000-0000-000000000004';
select public.approve_gm_proposal('d4000000-0000-0000-0000-000000000006', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', false);
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000004')).gm_step, 'ai', 'a round whose step is the AI''s does not move');

-- Discarding, as the gm who asks.
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls) values
  ('d4000000-0000-0000-0000-000000000007', 'f4000000-0000-0000-0000-000000000005', 'b4000005-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]');
update public.turn_states set phase = 'gm', gm_step = 'review', proposal_id = 'd4000000-0000-0000-0000-000000000007'
  where campaign_id = 'f4000000-0000-0000-0000-000000000005';
select is(public.discard_gm_proposal('d4000000-0000-0000-0000-000000000007'), false, 'a player cannot discard');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000005')).gm_step, 'review', 'and the round waits as it did');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(public.discard_gm_proposal('d4000000-0000-0000-0000-000000000007'), true, 'a gm discards');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000005')).phase, 'gm', 'the round stays with the game master');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000005')).gm_step, 'person', 'who answers in person');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000005')).proposal_id, null::uuid, 'with no proposal');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000005')).round, 7::bigint, 'in the same round');
select is(pg_temp.hold_lock('f4000000-0000-0000-0000-000000000005'), true, 'having taken the lock of the record');
select is(public.discard_gm_proposal('d4000000-0000-0000-0000-000000000007'), false, 'and cannot discard it twice');

-- Discarding what no round waits for changes no turn.
insert into public.gm_proposals (id, campaign_id, board_id, requested_by, blocks, calls) values
  ('d4000000-0000-0000-0000-000000000008', 'f4000000-0000-0000-0000-000000000003', 'b4000003-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]');
select is(public.discard_gm_proposal('d4000000-0000-0000-0000-000000000008'), true, 'a gm discards where there is no round');
select is((select count(*)::int from public.turn_states where campaign_id = 'f4000000-0000-0000-0000-000000000003'), 0,
  'and no row of turns is made');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000004')).gm_step, 'ai', 'a round on another proposal is not touched either');
select is(public.discard_gm_proposal('d4000000-0000-0000-0000-000000000006'), false, 'an approved proposal is not discarded');

-- Someone speaks while the gm reviews the proposal: the proposal did not cover it, so after the
-- companions it opens the next round.
select public.append_game_event('f4000000-0000-0000-0000-000000000006', 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null,
  'message', 'all', null, '{"style":"action","text":"Abro la puerta"}', null);
insert into public.turn_states (campaign_id, round, phase, gm_step, proposal_id, opened_by, opened_seq, answering_upto) values
  ('f4000000-0000-0000-0000-000000000006', 1, 'gm', 'review', 'd4000000-0000-0000-0000-000000000009', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1, 1);
select public.append_game_event('f4000000-0000-0000-0000-000000000006', 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null,
  'message', 'all', null, '{"style":"speech","text":"¿Hay alguien?"}', null);
select is(public.approve_gm_proposal('d4000000-0000-0000-0000-000000000009', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '[{"kind":"narration","text":"Responde."}]', false), true, 'the gm approves while someone has spoken since');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000006')).phase, 'companions', 'the companions go first');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000006')).answered_seq, 1::bigint,
  'the answer covers what the proposal saw and not what was said after');
select is(public.claim_turn_step('f4000000-0000-0000-0000-000000000006', 150) ->> 'step', 'companion', 'a companion has its step');
select public.fail_turn_step('f4000000-0000-0000-0000-000000000006', (pg_temp.turn('f4000000-0000-0000-0000-000000000006')).lease_id, 'no_board', false);
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000006')).round, 2::bigint, 'and when they are done the next round opens');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000006')).phase, 'gm', 'with the game master');
select is((pg_temp.turn('f4000000-0000-0000-0000-000000000006')).opened_seq, 2::bigint, 'on what was said during the review');

-- A speaker that is not a token id does not stop the approval: it stays out of the record only.
select is(public.approve_gm_proposal('d4000000-0000-0000-0000-00000000000a', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',
  '[{"kind":"narration","text":"Cae la noche."},{"kind":"speech","speakerId":"el herrero","text":"Quién va."}]', false),
  true, 'a speech that no token says is still approved');
select is(pg_temp.events('f4000000-0000-0000-0000-000000000007'), 1::bigint, 'the record keeps the narration and not that speech');
select is((select jsonb_array_length(blocks) from public.table_narrations where proposal_id = 'd4000000-0000-0000-0000-00000000000a'), 2,
  'the narration of the table keeps both');

select * from finish();
rollback;
