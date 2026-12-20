begin;
select plan(33);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c8000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Vigilia', 'srd-5.2', 'campaign', 'humano');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c8c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":5,"temporary":3},"equipment":[]}'),
  ('c8c00000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Suplente","hitPoints":{"current":1,"temporary":0},"equipment":[]}');
insert into public.character_wear (character_id, spent_hit_dice, sleepless_nights) values
  ('c8c00000-0000-0000-0000-000000000002', '{"8":1}', 4);

create temp table made on commit drop as
select (public.board_create(
    'c8000000-0000-0000-0000-000000000001', 'Camino', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c8c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board;

create function pg_temp.boards() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', (select board from made),
    'version', (select version from public.boards where id = (select board from made)), 'tokens', '[]'::jsonb))
$$;
create function pg_temp.line(p_day int, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object(
    'actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'kind', 'rest', 'visibility', 'all',
    'body', jsonb_build_object('what', 'sleepless', 'day', p_day, 'who', jsonb_build_array(jsonb_build_object('name', 'Aldara'))) || p_extra)
$$;
create function pg_temp.rest(p_key text, p_day int, p_wear jsonb) returns jsonb language sql as $$
  select public.rest_apply('c8000000-0000-0000-0000-000000000001', p_key::uuid, p_day, pg_temp.boards(), '[]', p_wear, pg_temp.line(p_day))
$$;
create function pg_temp.nights(p_character text) returns int language sql as $$
  select sleepless_nights from public.character_wear where character_id = p_character::uuid
$$;
create function pg_temp.option() returns boolean language sql as $$
  select sleep_saves from public.campaign_days where campaign_id = 'c8000000-0000-0000-0000-000000000001'
$$;

-- Nobody but the server reaches it.
select ok(not has_function_privilege('authenticated', 'public.rest_sleep(uuid, boolean)', 'execute')
  and not has_function_privilege('anon', 'public.rest_sleep(uuid, boolean)', 'execute'), 'a person cannot ask the save of a table');
select ok(has_function_privilege('service_role', 'public.rest_sleep(uuid, boolean)', 'execute'), 'the server can');

-- The line says the roll of the save.
select ok(public.game_event_body_ok('rest',
  '{"what":"sleepless","day":4,"who":[{"name":"Aldara","sleep_save":{"total":12,"dc":15}},{"name":"Bruno","sleep_save":{"total":-3,"dc":10},"dies":true}]}'),
  'a night without sleep tells what each rolled');
select ok(not public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"who":[{"name":"A","sleep_save":{"total":12}}]}'), 'a save says its number and its difficulty');
select ok(not public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"who":[{"name":"A","sleep_save":{"total":12,"dc":10,"x":1}}]}'), 'and nothing more');
select ok(not public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"who":[{"name":"A","sleep_save":{"total":"12","dc":10}}]}'), 'the number is a number');
select ok(not public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"who":[{"name":"A","sleep_save":[]}]}'), 'and it is an object');

-- A table asks nothing until it is told to.
select is((select count(*)::int from public.campaign_days where campaign_id = 'c8000000-0000-0000-0000-000000000001'), 0,
  'a table starts with no row');
select throws_ok($$ select public.rest_sleep('c8000000-0000-0000-0000-000000000001', null) $$,
  '22023', 'the save of a night without sleep is asked or it is not', 'it is on or it is off');
select throws_ok($$ select public.rest_sleep('c8000000-0000-0000-0000-000000000009', true) $$,
  'P0002', 'no such campaign', 'the campaign must exist');

-- The count of a table that does not ask is stale.
select is(pg_temp.rest('e8000000-0000-4000-8000-000000000001', 1,
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","sleepless_nights":1}]'),
  '{"applied": false, "reason": "stale"}'::jsonb, 'a count read before the game master turned it off is stale');
select is((select count(*)::int from public.character_wear where character_id = 'c8c00000-0000-0000-0000-000000000001'), 0, 'and writes nothing');
select is(pg_temp.rest('e8000000-0000-4000-8000-000000000002', 1,
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","spent_hit_dice":{"8":1}}]'),
  '{"applied": true, "day": 2}'::jsonb, 'a rest that does not count nights is made as it always was');
select is(pg_temp.nights('c8c00000-0000-0000-0000-000000000001'), 0, 'with the count at 0');
select is(pg_temp.option(), false, 'and the table still asks nothing');

-- Asking starts every count at 0, and only of those at the table.
select is(public.rest_sleep('c8000000-0000-0000-0000-000000000001', true), '{"on":true}'::jsonb, 'the game master turns it on');
select is(pg_temp.nights('c8c00000-0000-0000-0000-000000000002'), 4, 'somebody who is not at the table is left as they are');
update public.character_wear set sleepless_nights = 2 where character_id = 'c8c00000-0000-0000-0000-000000000001';
select public.rest_sleep('c8000000-0000-0000-0000-000000000001', true);
select is(pg_temp.nights('c8c00000-0000-0000-0000-000000000001'), 2, 'turning it on when it is on starts nothing over');
select is(pg_temp.option(), true, 'it is on');
select is((select needs from public.campaign_days where campaign_id = 'c8000000-0000-0000-0000-000000000001'), 'off',
  'and food and water are not counted for it');
select ok((select count(*) from public.table_notices where campaign_id = 'c8000000-0000-0000-0000-000000000001' and kind = 'days') > 0,
  'the table is told');

-- A rest of a table that asks writes the count.
select is(pg_temp.rest('e8000000-0000-4000-8000-000000000003', 2,
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","sleepless_nights":3}]'),
  '{"applied": true, "day": 3}'::jsonb, 'a night without sleep is closed');
select is(pg_temp.nights('c8c00000-0000-0000-0000-000000000001'), 3, 'the count is written');
select is((select spent_hit_dice from public.character_wear where character_id = 'c8c00000-0000-0000-0000-000000000001'), '{"8": 1}'::jsonb,
  'and what was spent is not touched');
select is(pg_temp.rest('e8000000-0000-4000-8000-000000000004', 3,
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","sleepless_nights":0}]'),
  '{"applied": true, "day": 4}'::jsonb, 'a long rest sets it back');
select is(pg_temp.nights('c8c00000-0000-0000-0000-000000000001'), 0, 'to 0');
select is(pg_temp.rest('e8000000-0000-4000-8000-000000000005', 4,
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","spent_hit_dice":{"8":2}}]'),
  '{"applied": true, "day": 5}'::jsonb, 'a wear that says no count leaves it');
select throws_ok($$ select pg_temp.rest('e8000000-0000-4000-8000-000000000006', 5,
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","gold":1}]') $$,
  '22023', 'the wear of a rest is {character_id, spent_hit_dice, and the counters of food, water and sleep}', 'the wear says nothing else');
select throws_ok($$ select pg_temp.rest('e8000000-0000-4000-8000-000000000007', 5,
    '[{"character_id":"c8c00000-0000-0000-0000-000000000001","sleepless_nights":-1}]') $$,
  '23514', null, 'a count is never negative');

-- The export carries the count.
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}', true);
select is((select e -> 'sleepless_nights' from jsonb_array_elements(public.export_character_wear()) e
  where e ->> 'character_id' = 'c8c00000-0000-0000-0000-000000000002'), '4'::jsonb, 'a person takes their count with their data');

-- Turning it off clears the count of those at the table.
update public.character_wear set sleepless_nights = 5 where character_id = 'c8c00000-0000-0000-0000-000000000001';
select public.rest_sleep('c8000000-0000-0000-0000-000000000001', false);
select is(pg_temp.option(), false, 'off, the table asks nothing');
select is(pg_temp.nights('c8c00000-0000-0000-0000-000000000001'), 0, 'and counts no night');
select is(pg_temp.nights('c8c00000-0000-0000-0000-000000000002'), 4, 'and somebody who is not at the table is left as they are');

select * from finish();
rollback;
