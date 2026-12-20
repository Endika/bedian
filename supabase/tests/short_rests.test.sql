begin;
select plan(51);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Descansos', 'srd-5.2', 'campaign', 'humano');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('c9000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c9c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":5,"temporary":3}}'),
  ('c9c00000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Bruno","hitPoints":{"current":0,"temporary":0}}'),
  ('c9c00000-0000-0000-0000-000000000003', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Suplente","hitPoints":{"current":1,"temporary":0}}');

create temp table made on commit drop as
select (public.board_create(
    'c9000000-0000-0000-0000-000000000001', 'Posada', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c9c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c9c00000-0000-0000-0000-000000000002","x":2,"y":2,"size":1,"category":"medium","label":"Bruno",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board;

create function pg_temp.line(p_what text, p_who jsonb, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object(
    'actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'kind', 'rest', 'visibility', 'all',
    'body', jsonb_build_object('what', p_what, 'day', 1, 'who', p_who) || p_extra)
$$;
create function pg_temp.short(p_key text, p_day int, p_window jsonb, p_line jsonb default null) returns jsonb language sql as $$
  select public.rest_short('c9000000-0000-0000-0000-000000000001', p_key::uuid, p_day, p_window,
    coalesce(p_line, pg_temp.line('short', '[{"name":"Aldara"}]')))
$$;
create function pg_temp.spend(p_key text, p_character text, p_sides int, p_limit int, p_heal int, p_max int) returns jsonb language sql as $$
  select public.rest_spend('c9000000-0000-0000-0000-000000000001', p_key::uuid, p_character::uuid, p_sides, p_limit, p_heal, p_max,
    pg_temp.line('spent', jsonb_build_array(jsonb_build_object('name', 'Aldara', 'die', p_sides))))
$$;
create function pg_temp.hp(p_character text) returns text language sql as $$
  select data #>> '{hitPoints,current}' from public.characters where id = p_character::uuid
$$;
create function pg_temp.window() returns uuid[] language sql as $$
  select short_rest from public.campaign_days where campaign_id = 'c9000000-0000-0000-0000-000000000001'
$$;

-- Nobody but the server reaches them; the export is the person's own.
select ok(not has_function_privilege('authenticated', 'public.rest_short(uuid, uuid, int, jsonb, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.rest_short(uuid, uuid, int, jsonb, jsonb)', 'execute'),
  'a person cannot open a short rest');
select ok(has_function_privilege('service_role', 'public.rest_short(uuid, uuid, int, jsonb, jsonb)', 'execute'), 'the server can');
select ok(not has_function_privilege('authenticated', 'public.rest_spend(uuid, uuid, uuid, int, int, int, int, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.rest_spend(uuid, uuid, uuid, int, int, int, int, jsonb)', 'execute'),
  'nor spend a die');
select ok(has_function_privilege('service_role', 'public.rest_spend(uuid, uuid, uuid, int, int, int, int, jsonb)', 'execute'),
  'the server can spend one');
select ok(has_function_privilege('authenticated', 'public.export_character_wear()', 'execute')
  and not has_function_privilege('anon', 'public.export_character_wear()', 'execute'), 'a person exports what they spent');

-- The lines.
select ok(public.game_event_body_ok('rest', '{"what":"short","day":4,"who":[{"name":"Aldara"}]}'), 'a short rest is a line');
select ok(public.game_event_body_ok('rest', '{"what":"short","day":4,"who":[],"interrupted":true}'), 'interrupted too');
select ok(public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"Aldara"}],"interrupted":true}'),
  'and a long one that was interrupted');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[],"interrupted":false}'), 'interrupted is a yes');
select ok(not public.game_event_body_ok('rest', '{"what":"spent","day":4,"who":[{"name":"Aldara","die":8}],"interrupted":true}'),
  'a die spent is not interrupted');
select ok(public.game_event_body_ok('rest', '{"what":"spent","day":4,"who":[{"name":"Aldara","die":8,"hp":6}]}'), 'a die spent says who and what it healed');
select ok(not public.game_event_body_ok('rest', '{"what":"spent","day":4,"who":[{"name":"Aldara"}]}'), 'and which die');
select ok(not public.game_event_body_ok('rest', '{"what":"spent","day":4,"who":[{"name":"Aldara","die":8},{"name":"Bruno","die":8}]}'),
  'for one person');
select ok(not public.game_event_body_ok('rest', '{"what":"short","day":4,"who":[{"name":"Aldara","die":8}]}'), 'only a die spent has a die');
select ok(not public.game_event_body_ok('rest', '{"what":"spent","day":4,"who":[{"name":"Aldara","die":1}]}'), 'a die has two sides at least');
select ok(not public.game_event_body_ok('rest', '{"what":"spent","day":4,"who":[{"name":"Aldara","die":101}]}'), 'and a hundred at most');

-- A short rest opens the window and does not move the day.
select is(pg_temp.short('e9000000-0000-4000-8000-000000000001', 1, '["c9c00000-0000-0000-0000-000000000001"]'),
  '{"applied": true, "day": 1}'::jsonb, 'the short rest is made');
select is(pg_temp.window(), array['c9c00000-0000-0000-0000-000000000001'::uuid], 'and Aldara may spend');
select is((select day from public.campaign_days where campaign_id = 'c9000000-0000-0000-0000-000000000001'), 1, 'the day stays');
select is(pg_temp.short('e9000000-0000-4000-8000-000000000001', 1, '[]'), '{"applied": false, "reason": "replayed"}'::jsonb,
  'the same key is the same rest');
select is(pg_temp.window(), array['c9c00000-0000-0000-0000-000000000001'::uuid], 'which did not close the window');
select is(pg_temp.short('e9000000-0000-4000-8000-000000000002', 2, '[]'), '{"applied": false, "reason": "day_moved"}'::jsonb,
  'a day the caller did not see is refused');
select throws_ok($$ select pg_temp.short('e9000000-0000-4000-8000-000000000003', 1, '["c9c00000-0000-0000-0000-000000000003"]') $$,
  'P0002', 'no such character at this table', 'only a character with a token spends');
select throws_ok($$ select pg_temp.short('e9000000-0000-4000-8000-000000000004', 1, '{}') $$,
  '22023', 'a short rest has a key, a day, a window and its line', 'the window is a list');
select throws_ok($$ select pg_temp.short('e9000000-0000-4000-8000-000000000004', 1, '[]', '{"kind":"narration"}') $$,
  '22023', 'a short rest has a key, a day, a window and its line', 'and the line is a rest');

-- Spending: the die, the hit points, the record, once.
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000010', 'c9c00000-0000-0000-0000-000000000001', 8, 2, 6, 20),
  '{"spent": true, "healed": 6}'::jsonb, 'a die is spent');
select is(pg_temp.hp('c9c00000-0000-0000-0000-000000000001'), '11', 'and heals');
select is((select spent_hit_dice from public.character_wear where character_id = 'c9c00000-0000-0000-0000-000000000001'),
  '{"8": 1}'::jsonb, 'and is counted by its size');
select is((select body -> 'who' -> 0 ->> 'hp' from public.game_events where request_key = 'e9000000-0000-4000-8000-000000000010'),
  '6', 'the line says what was healed');
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000010', 'c9c00000-0000-0000-0000-000000000001', 8, 2, 6, 20),
  '{"spent": false, "reason": "replayed"}'::jsonb, 'the same key spends once');
select is(pg_temp.hp('c9c00000-0000-0000-0000-000000000001'), '11', 'and heals once');
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000011', 'c9c00000-0000-0000-0000-000000000001', 8, 2, 12, 20),
  '{"spent": true, "healed": 9}'::jsonb, 'the next heals up to the maximum and says so');
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000012', 'c9c00000-0000-0000-0000-000000000001', 8, 2, 3, 20),
  '{"spent": false, "reason": "unfit"}'::jsonb, 'never more dice than it has');
select is((select spent_hit_dice from public.character_wear where character_id = 'c9c00000-0000-0000-0000-000000000001'),
  '{"8": 2}'::jsonb, 'so two are spent');
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000013', 'c9c00000-0000-0000-0000-000000000001', 10, 2, 3, 20),
  '{"spent": true, "healed": 0}'::jsonb, 'a die of another size is another count');
select is((select spent_hit_dice from public.character_wear where character_id = 'c9c00000-0000-0000-0000-000000000001'),
  '{"8": 2, "10": 1}'::jsonb, 'kept apart');
select is((select count(*)::int from public.game_events where kind = 'rest' and body ->> 'what' = 'spent'
  and not (body -> 'who' -> 0) ? 'hp'), 1, 'a die that healed nothing says no hit points');

-- Who is in the window and who can still stand.
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000014', 'c9c00000-0000-0000-0000-000000000002', 8, 2, 3, 20),
  '{"spent": false, "reason": "closed"}'::jsonb, 'someone who is not in the window cannot spend');
select pg_temp.short('e9000000-0000-4000-8000-000000000005', 1,
  '["c9c00000-0000-0000-0000-000000000001","c9c00000-0000-0000-0000-000000000002"]');
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000015', 'c9c00000-0000-0000-0000-000000000002', 8, 2, 3, 20),
  '{"spent": false, "reason": "unfit"}'::jsonb, 'nor can someone at 0 hit points');
select is((select count(*)::int from public.character_wear where character_id = 'c9c00000-0000-0000-0000-000000000002'), 1,
  'and spends nothing');

-- An interrupted rest closes it, and the end of the day too.
select is(pg_temp.short('e9000000-0000-4000-8000-000000000006', 1, '[]', pg_temp.line('short', '[]', '{"interrupted":true}')),
  '{"applied": true, "day": 1}'::jsonb, 'a short rest that is interrupted');
select is(pg_temp.window(), '{}'::uuid[], 'leaves nobody able to spend');
select is(pg_temp.spend('e9000000-0000-4000-8000-000000000016', 'c9c00000-0000-0000-0000-000000000001', 8, 3, 3, 20),
  '{"spent": false, "reason": "closed"}'::jsonb, 'so a die cannot be spent');
select pg_temp.short('e9000000-0000-4000-8000-000000000007', 1, '["c9c00000-0000-0000-0000-000000000001"]');
select is(public.rest_apply('c9000000-0000-0000-0000-000000000001', 'e9000000-0000-4000-8000-000000000008', 1,
    jsonb_build_array(jsonb_build_object('id', (select board from made), 'version', (select version from public.boards where id = (select board from made)), 'tokens', '[]'::jsonb)),
    '[]', '[]', pg_temp.line('long', '[]')),
  '{"applied": true, "day": 2}'::jsonb, 'the day ends');
select is(pg_temp.window(), '{}'::uuid[], 'and closes the window');

-- Starting a combat closes it, and a short rest is not made during one.
select pg_temp.short('e9000000-0000-4000-8000-000000000009', 2, '["c9c00000-0000-0000-0000-000000000001"]',
  pg_temp.line('short', '[{"name":"Aldara"}]'));
select is(pg_temp.window(), array['c9c00000-0000-0000-0000-000000000001'::uuid], 'the window is open again');
update public.campaigns set active_board_id = (select board from made) where id = 'c9000000-0000-0000-0000-000000000001';
select public.combat_begin('c9000000-0000-0000-0000-000000000001', (select board from made),
  '[{"token_id":"11111111-1111-4111-8111-111111111111","position":1,"initiative":10,"controller":"player"}]', '[]', null);
select is(pg_temp.window(), '{}'::uuid[], 'a combat that starts closes it');
select is(pg_temp.short('e9000000-0000-4000-8000-000000000020', 2, '[]'), '{"applied": false, "reason": "combat_running"}'::jsonb,
  'and a short rest is not made during it');

-- What is spent is exported to its owner and goes with the account.
select is((select jsonb_array_length(public.export_character_wear())), 0, 'a stranger exports nothing');
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is((select jsonb_agg(w) from jsonb_array_elements(public.export_character_wear()) w where w ->> 'character_id' = 'c9c00000-0000-0000-0000-000000000001'),
  '[{"character_id": "c9c00000-0000-0000-0000-000000000001", "spent_hit_dice": {"8": 2, "10": 1},
    "hunger_levels": 0, "thirst_levels": 0, "empty_waterskins": 0, "days_without_food": 0, "sleepless_nights": 0}]'::jsonb,
  'the owner exports what their character spent');
select public.delete_account_of('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
select is((select count(*)::int from public.character_wear where character_id in (
  'c9c00000-0000-0000-0000-000000000001', 'c9c00000-0000-0000-0000-000000000002')), 0, 'deleting the account takes it away');

select * from finish();
rollback;
