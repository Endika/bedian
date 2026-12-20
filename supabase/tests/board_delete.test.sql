begin;
select plan(27);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'cris@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('d7000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Con combate', 'srd-5.2', 'campaign', 'ia'),
  ('d7000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin combate', 'srd-5.2', 'campaign', 'ia');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('d7000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('d7000000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d7c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Aldara"}');

create function pg_temp.tok(p_id text, p_side text, p_owner text, p_char text, p_label text, p_x int) returns jsonb language sql as $$
  select jsonb_build_object('id', p_id, 'side', p_side, 'owner_id', p_owner, 'character_id', p_char, 'x', p_x, 'y', 1,
    'size', 1, 'category', 'medium', 'label', p_label, 'speed_feet', 30, 'light', null, 'visible_to_party', true, 'hidden', false)
$$;
create function pg_temp.make(p_campaign text, p_name text, p_source text) returns uuid language sql as $$
  select (public.board_create(
    p_campaign::uuid, p_name, 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    jsonb_build_array(
      pg_temp.tok(gen_random_uuid()::text, 'party', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'd7c00000-0000-0000-0000-000000000001', 'Aldara', 1),
      pg_temp.tok(gen_random_uuid()::text, 'foe', null, null, 'Orco', 2)),
    'AQ==', p_source::uuid)->>'id')::uuid
$$;

create temp table made on commit drop as
select
  pg_temp.make('d7000000-0000-0000-0000-000000000001', 'Posada', 'd7a00000-0000-0000-0000-000000000001') as posada,
  pg_temp.make('d7000000-0000-0000-0000-000000000001', 'Sótano', null) as sotano,
  pg_temp.make('d7000000-0000-0000-0000-000000000002', 'Calle', null) as calle;
update public.campaigns set active_board_id = (select posada from made) where id = 'd7000000-0000-0000-0000-000000000001';
update public.campaigns set active_board_id = (select calle from made) where id = 'd7000000-0000-0000-0000-000000000002';

insert into public.game_events (campaign_id, seq, actor_kind, actor_user_id, kind, visibility, body) values
  ('d7000000-0000-0000-0000-000000000001', 1, 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"ooc","text":"hola"}');
insert into public.gm_proposals (campaign_id, board_id, requested_by, blocks, calls)
  select 'd7000000-0000-0000-0000-000000000001', posada, 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '[]', '[]' from made;

-- A combat is on at the first table, and a step of the AI holds the lease on it.
select public.combat_begin('d7000000-0000-0000-0000-000000000001', (select posada from made),
  (select jsonb_agg(jsonb_build_object('token_id', t.id, 'position', t.rn, 'initiative', 10 - t.rn,
     'controller', case when t.side = 'party' then 'player' else 'gm' end))
   from (select id, side, row_number() over (order by label) as rn from public.tokens where board_id = (select posada from made)) t),
  '[]', null);
update public.turn_states set lease_id = gen_random_uuid(), busy_until = now() + interval '1 minute',
  phase = 'gm', gm_step = 'ai', step_combat_id = (select id from public.combats where campaign_id = 'd7000000-0000-0000-0000-000000000001'),
  step_kind = 'foe'
  where campaign_id = 'd7000000-0000-0000-0000-000000000001';
grant select on made to authenticated;
create temp table before_ as
  select count(*)::int as notices from public.table_notices where campaign_id = 'd7000000-0000-0000-0000-000000000001' and kind = 'boards';

select ok(has_function_privilege('authenticated', 'public.board_delete(uuid)', 'execute'), 'a signed in person can ask');
select ok(not has_function_privilege('anon', 'public.board_delete(uuid)', 'execute'), 'anon cannot');

-- Whoever does not run the table is told there is no such board, and nothing goes.
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select throws_ok($$ select public.board_delete((select posada from made)) $$, 'P0002', 'no such board', 'a player cannot');
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select throws_ok($$ select public.board_delete((select posada from made)) $$, 'P0002', 'no such board', 'nor someone who is not at the table');
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select public.board_delete(gen_random_uuid()) $$, 'P0002', 'no such board', 'nor a board that is not there');
reset role;
select is((select count(*)::int from public.boards where campaign_id::text like 'd7000000-%'), 3, 'and all three boards are still there');

-- The game master deletes the board the group plays on, in the middle of a combat. The notices of this
-- transaction are told once, so the mark of the list of boards is lifted to see it told again.
select set_config('bedian.noticed.boards_d7000000000000000000000000000001', '', true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select lives_ok($$ select public.board_delete((select posada from made)) $$, 'the game master deletes a board');
reset role;
select is((select count(*)::int from public.boards where id = (select posada from made)), 0, 'it is gone');
select is((select count(*)::int from public.tokens where board_id = (select posada from made)), 0, 'with its tokens');
select is((select count(*)::int from public.board_secrets where board_id = (select posada from made)), 0, 'its secrets');
select is((select count(*)::int from public.fog where board_id = (select posada from made)), 0, 'its fog');
select is((select count(*)::int from public.gm_proposals where board_id = (select posada from made)), 0, 'its proposals');
select is((select count(*)::int from public.combats where campaign_id = 'd7000000-0000-0000-0000-000000000001'), 0, 'and the combat on it');
select is((select count(*)::int from public.combatants where token_id in (select id from public.tokens where board_id = (select posada from made))), 0, 'with its order');
select is((select active_board_id from public.campaigns where id = 'd7000000-0000-0000-0000-000000000001'), null,
  'the campaign has no active board now');
select is((select combat_id from public.turn_states where campaign_id = 'd7000000-0000-0000-0000-000000000001'), null,
  'and the turn state does not point at a combat');
select ok((select lease_id is not null and step_kind = 'foe' and step_combat_id is not null from public.turn_states
  where campaign_id = 'd7000000-0000-0000-0000-000000000001'),
  'but the step that holds the lease keeps it: its own finish gives the table back');

-- What is not the board stays.
select is((select count(*)::int from public.boards where id = (select sotano from made)), 1, 'the other board of the table stays');
select is((select count(*)::int from public.tokens where board_id = (select sotano from made)), 2, 'with its tokens');
select is((select count(*)::int from public.game_events where campaign_id = 'd7000000-0000-0000-0000-000000000001' and kind = 'message'), 1,
  'the chat stays');
select is((select count(*)::int from public.characters where id = 'd7c00000-0000-0000-0000-000000000001'), 1, 'and the characters');
select is((select active_board_id from public.campaigns where id = 'd7000000-0000-0000-0000-000000000002'), (select calle from made),
  'another table keeps its board');

-- Every screen hears of it.
select is((select count(*)::int from public.table_notices where campaign_id = 'd7000000-0000-0000-0000-000000000001'
  and kind = 'board' and subject = (select posada from made)), 0, 'the board takes its own notice with it');
select cmp_ok((select version from public.table_notices where campaign_id = 'd7000000-0000-0000-0000-000000000001' and kind = 'boards'),
  '>', (select notices from before_)::bigint, 'and the list of boards changes for everyone');
select ok(exists (select 1 from public.table_notices where campaign_id = 'd7000000-0000-0000-0000-000000000001' and kind = 'combat'),
  'as does the combat');

-- A board that is deleted between the server reading it and writing effects is stale, so it reads again and finds none.
select is(
  public.board_apply_effects('d7000000-0000-0000-0000-000000000001', (select posada from made), 1, gen_random_uuid(), '[]', '[]',
    '[{"actor_kind":"ai_gm","kind":"combat_effect","visibility":"all","body":{}}]'),
  '{"applied": false, "reason": "stale"}'::jsonb, 'effects on a board that is gone are stale, not an error');
select throws_ok(
  $$ select public.board_apply_effects('d7000000-0000-0000-0000-000000000001', (select calle from made), 1, gen_random_uuid(), '[]', '[]',
       '[{"actor_kind":"ai_gm","kind":"combat_effect","visibility":"all","body":{}}]') $$,
  '22023', 'that is not a board of this campaign', 'a board of another table is still an error');

select * from finish();
rollback;
