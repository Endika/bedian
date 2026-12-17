begin;
select plan(32);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- Alice owns and runs every table; Bob and Dan play at all of them. The tables differ in who runs them.
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('f6000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La IA', 'srd-5.2', 'campaign', 'ia'),
  ('f6000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Con copiloto', 'srd-5.2', 'campaign', 'copiloto'),
  ('f6000000-0000-0000-0000-000000000003', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Una persona', 'srd-5.2', 'campaign', 'humano'),
  ('f6000000-0000-0000-0000-000000000004', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Solo fuera de personaje', 'srd-5.2', 'campaign', 'ia');
insert into public.campaign_members (campaign_id, user_id, role)
select c.id, p.id, 'player'
from public.campaigns c, (values
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid), ('dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid)
) as p(id)
where c.id::text like 'f6000000-%';

-- A companion at the first table, whose lines are not a person's.
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c6000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Brisa"}');
insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e600000-0000-0000-0000-000000000001', 'f6000000-0000-0000-0000-000000000001', 'ai', null, 2);
insert into public.seat_characters (seat_id, character_id, principal) values
  ('5e600000-0000-0000-0000-000000000001', 'c6000000-0000-0000-0000-000000000001', true);

create function pg_temp.say(p_campaign int, p_user uuid, p_style text) returns bigint language sql as $$
  select (public.append_game_event(('f6000000-0000-0000-0000-00000000000' || p_campaign)::uuid, 'person', p_user, null,
    'message', 'all', null, jsonb_build_object('style', p_style, 'text', 'Hola'), null) ->> 'seq')::bigint;
$$;
create function pg_temp.turn(p_campaign int) returns public.turn_states language sql as $$
  select t from public.turn_states t where t.campaign_id = ('f6000000-0000-0000-0000-00000000000' || p_campaign)::uuid;
$$;
create function pg_temp.rows(p_campaign int) returns bigint language sql as $$
  select count(*) from public.turn_states where campaign_id = ('f6000000-0000-0000-0000-00000000000' || p_campaign)::uuid;
$$;

select has_trigger('public', 'game_events', 'turn_open_on_action', 'a line of the record has a trigger that opens the round');
select is(has_function_privilege('authenticated', 'public.turn_open_on_action()', 'execute'), false, 'which nobody runs by hand');
select is(has_function_privilege('service_role', 'public.turn_open_on_action()', 'execute'), false, 'not even the server');
select is(pg_temp.rows(1), 0::bigint, 'a table starts with no round');

-- The AI runs the table: what anyone does or says in character opens the round.
create temp table first_say as select pg_temp.say(1, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action') as seq;
select is((pg_temp.turn(1)).round, 1::bigint, 'an action opens the first round');
select is((pg_temp.turn(1)).phase, 'gm', 'with the game master');
select is((pg_temp.turn(1)).gm_step, 'ai', 'which is the AI');
select is((pg_temp.turn(1)).opened_by, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'opened by whoever acted');
select is((pg_temp.turn(1)).opened_seq, (select seq from first_say), 'at its line');
select pg_temp.say(1, 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'speech');
select is((pg_temp.turn(1)).round, 1::bigint, 'a second line joins the round that began');
select is((pg_temp.turn(1)).opened_by, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid, 'and does not take it');
select pg_temp.say(1, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ooc');
select is((pg_temp.turn(1)).round, 1::bigint, 'out of character does not move it');
select public.append_game_event('f6000000-0000-0000-0000-000000000001', 'companion', null, '5e600000-0000-0000-0000-000000000001',
  'message', 'all', null, '{"style":"action","text":"Se aparta."}', null);
select is((pg_temp.turn(1)).round, 1::bigint, 'nor does a companion');

-- The round has been answered: the table is with the players, and the next line opens the next round.
select public.claim_turn_step('f6000000-0000-0000-0000-000000000001', 150);
select public.finish_turn_step('f6000000-0000-0000-0000-000000000001',
  (select lease_id from public.turn_states where campaign_id = 'f6000000-0000-0000-0000-000000000001'), '[]', null);
select is((pg_temp.turn(1)).phase, 'companions', 'the answer gives the turn to the companions');
select public.claim_turn_step('f6000000-0000-0000-0000-000000000001', 150);
select public.finish_turn_step('f6000000-0000-0000-0000-000000000001',
  (select lease_id from public.turn_states where campaign_id = 'f6000000-0000-0000-0000-000000000001'), '[]', null);
select is((pg_temp.turn(1)).phase, 'players', 'and then the table goes back to the players');
create temp table second_say as select pg_temp.say(1, 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'action') as seq;
select is((pg_temp.turn(1)).round, 2::bigint, 'the next line opens the next round');
select is((pg_temp.turn(1)).opened_by, 'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid, 'for whoever said it');
select is((pg_temp.turn(1)).opened_seq, (select seq from second_say), 'at its line');

-- With the AI running the table the game master is a player too: Alice's action counts.
select pg_temp.say(4, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'ooc');
select is(pg_temp.rows(4), 0::bigint, 'a table where only out of character was said has no round');
select pg_temp.say(4, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'speech');
select is((pg_temp.turn(4)).round, 1::bigint, 'with the AI as game master the game master''s own speech opens one');
select is((pg_temp.turn(4)).opened_by, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid, 'under their name');

-- A copilot: the game master answers, so what they say opens nothing, and the AI is the one who proposes.
select pg_temp.say(2, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'action');
select is(pg_temp.rows(2), 0::bigint, 'the game master''s action at a table with a copilot opens no round');
select pg_temp.say(2, 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'action');
select is((pg_temp.turn(2)).round, 1::bigint, 'a player''s does');
select is((pg_temp.turn(2)).gm_step, 'ai', 'and the AI proposes first');

-- A table run by a person: the game master answers, and the round waits for them.
select pg_temp.say(3, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'speech');
select is(pg_temp.rows(3), 0::bigint, 'the game master''s speech at a table run by a person opens no round');
select pg_temp.say(3, 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'speech');
select is((pg_temp.turn(3)).round, 1::bigint, 'a player''s does');
select is((pg_temp.turn(3)).gm_step, 'person', 'and it waits for the game master');
select is((pg_temp.turn(3)).opened_by, 'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid, 'opened by the player');

-- The line that opens a round is in the record whatever happens to the round.
select is((select count(*) from public.game_events where campaign_id = 'f6000000-0000-0000-0000-000000000003'), 2::bigint,
  'both lines are in the record');
select is((select count(*) from public.game_events where campaign_id = 'f6000000-0000-0000-0000-000000000004'), 2::bigint,
  'and at the other table too');

-- A line of the record that is not a message opens nothing: a narration of the AI.
select public.append_game_event('f6000000-0000-0000-0000-000000000004', 'ai_gm', null, null,
  'narration', 'all', null, '{"text":"Cae la noche."}', null);
select is((pg_temp.turn(4)).round, 1::bigint, 'a narration opens no round');
select is((select count(*) from public.game_events where campaign_id = 'f6000000-0000-0000-0000-000000000004'), 3::bigint,
  'though it is in the record');

select * from finish();
rollback;
