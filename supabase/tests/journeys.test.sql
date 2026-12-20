begin;
select plan(43);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c5000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Viaje', 'srd-5.2', 'campaign', 'humano');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c5c00000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":5,"temporary":3},"equipment":[
     {"itemId":"rations","quantity":2,"equipped":false},
     {"itemId":"rope","quantity":1,"equipped":false},
     {"itemId":"rations","quantity":3,"equipped":true}]}'),
  ('c5c00000-0000-0000-0000-000000000002', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1,
   '{"name":"Bruno","hitPoints":{"current":9,"temporary":0},"equipment":[]}');

create temp table made on commit drop as
select (public.board_create(
    'c5000000-0000-0000-0000-000000000001', 'Camino', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
    '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c5c00000-0000-0000-0000-000000000001","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false},
      {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb",
       "character_id":"c5c00000-0000-0000-0000-000000000002","x":2,"y":2,"size":1,"category":"medium","label":"Bruno",
       "speed_feet":30,"light":null,"visible_to_party":true,"hidden":false}]',
    'AQ=='
  )->>'id')::uuid as board;

create function pg_temp.boards() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('id', (select board from made),
    'version', (select version from public.boards where id = (select board from made)), 'tokens', '[]'::jsonb))
$$;
create function pg_temp.stamp(p_character text) returns text language sql as $$
  select updated_at::text from public.characters where id = p_character::uuid
$$;
create function pg_temp.sheet(p_character text, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('character_id', p_character, 'updated_at', pg_temp.stamp(p_character)) || p_extra
$$;
create function pg_temp.line(p_what text, p_day int, p_extra jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object(
    'actor_kind', 'person', 'actor_user_id', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'kind', 'rest', 'visibility', 'all',
    'body', jsonb_build_object('what', p_what, 'day', p_day, 'who', jsonb_build_array(jsonb_build_object('name', 'Aldara'))) || p_extra)
$$;
create function pg_temp.rest(p_key text, p_day int, p_sheets jsonb, p_line jsonb) returns jsonb language sql as $$
  select public.rest_apply('c5000000-0000-0000-0000-000000000001', p_key::uuid, p_day, pg_temp.boards(), p_sheets, '[]', p_line)
$$;
create function pg_temp.day() returns int language sql as $$
  select coalesce((select day from public.campaign_days where campaign_id = 'c5000000-0000-0000-0000-000000000001'), 1)
$$;
create function pg_temp.lines() returns bigint language sql as $$
  select count(*) from public.game_events where campaign_id = 'c5000000-0000-0000-0000-000000000001' and kind = 'rest'
$$;
create function pg_temp.count_of(p_character text, p_item text) returns bigint language sql as $$
  select coalesce(sum((e ->> 'quantity')::int), 0) from public.characters ch,
    jsonb_array_elements(ch.data -> 'equipment') e where ch.id = p_character::uuid and e ->> 'itemId' = p_item
$$;

-- Nobody but the server calls it, and it takes the same arguments as before.
select ok(not has_function_privilege('authenticated', 'public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)', 'execute'),
  'nobody on the web rests the table');
select ok(has_function_privilege('service_role', 'public.rest_apply(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)', 'execute'),
  'the server can');

-- The line of a journey says its days, from two to thirty, and only a night that ends the day may.
select ok(public.game_event_body_ok('rest', '{"what":"long","day":4,"days":3,"who":[]}'), 'a journey of nights of rest');
select ok(public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"days":3,"who":[]}'), 'and one of nights without sleep');
select ok(public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"who":[{"name":"A"}]}'), 'a single night without sleep says no days');
select ok(public.game_event_body_ok('rest', '{"what":"long","day":4,"days":2,"who":[]}'), 'two days are a journey');
select ok(public.game_event_body_ok('rest', '{"what":"long","day":4,"days":30,"who":[]}'), 'thirty are the most');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"days":1,"who":[]}'), 'one day is not said');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"days":31,"who":[]}'), 'thirty-one are too many');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"days":"3","who":[]}'), 'the days are a number');
select ok(not public.game_event_body_ok('rest', '{"what":"short","day":4,"days":3,"who":[]}'), 'a short rest does not last days');
select ok(not public.game_event_body_ok('rest', '{"what":"spent","day":4,"days":3,"who":[{"name":"A","die":8}]}'), 'nor does a die');
select ok(not public.game_event_body_ok('rest', '{"what":"long","day":4,"days":3,"interrupted":true,"who":[]}'), 'a journey is not interrupted');
select ok(not public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"interrupted":true,"who":[]}'), 'neither is a night without sleep');
select ok(public.game_event_body_ok('rest', '{"what":"sleepless","day":4,"who":[],"needs":{"rations":1}}'), 'a night without sleep still eats');
select ok(not public.game_event_body_ok('rest', '{"what":"short","day":4,"who":[],"needs":{"rations":1}}'), 'a short rest does not');
select ok(public.game_event_body_ok('rest', '{"what":"long","day":4,"who":[{"name":"A","hp":3}]}'), 'what was there before still stands');
select ok(not public.game_event_body_ok('rest', '{"what":"nap","day":4,"who":[]}'), 'and the kinds are still the same');

-- The clock moves by the days the line says.
select is(pg_temp.rest('e5000000-0000-4000-8000-000000000001', 1, '[]', pg_temp.line('long', 1)),
  '{"applied": true, "day": 2}'::jsonb, 'a night closes one day');
select is(pg_temp.rest('e5000000-0000-4000-8000-000000000002', 2, '[]', pg_temp.line('long', 2, '{"days":3}')),
  '{"applied": true, "day": 5}'::jsonb, 'a journey of three closes three');
select is(pg_temp.day(), 5, 'the day of the table moved by them');
select is(pg_temp.rest('e5000000-0000-4000-8000-000000000003', 5, '[]', pg_temp.line('sleepless', 5, '{"days":2}')),
  '{"applied": true, "day": 7}'::jsonb, 'and so do nights without sleep');
select is(pg_temp.rest('e5000000-0000-4000-8000-000000000004', 7, '[]', pg_temp.line('sleepless', 7)),
  '{"applied": true, "day": 8}'::jsonb, 'one of them closes one');
select is(pg_temp.rest('e5000000-0000-4000-8000-000000000005', 8, '[]', pg_temp.line('long', 8, '{"days":30}')),
  '{"applied": true, "day": 38}'::jsonb, 'thirty days close thirty');
select is(pg_temp.lines(), 5::bigint, 'each is one line of the record');
select is((select body ->> 'days' from public.game_events
  where campaign_id = 'c5000000-0000-0000-0000-000000000001' and request_key = 'e5000000-0000-4000-8000-000000000002'), '3',
  'which says how many it closed');

-- The same key again changes nothing, and neither does another day than the one seen.
select is(pg_temp.rest('e5000000-0000-4000-8000-000000000005', 8, '[]', pg_temp.line('long', 8, '{"days":30}')),
  '{"applied": false, "reason": "replayed"}'::jsonb, 'the same key is the same journey');
select is(pg_temp.rest('e5000000-0000-4000-8000-000000000006', 8, '[]', pg_temp.line('long', 8, '{"days":3}')),
  '{"applied": false, "reason": "day_moved"}'::jsonb, 'a journey from a day that has passed is not made');
select is(pg_temp.day(), 38, 'the day did not move');
select is(pg_temp.lines(), 5::bigint, 'and no line was written');

-- A line that closes days it cannot is not written, and the clock does not run on its own word.
select throws_ok($$ select pg_temp.rest('e5000000-0000-4000-8000-000000000007', 38, '[]', pg_temp.line('long', 38, '{"days":1}')) $$,
  '22023', 'a journey closes from 2 to 30 days', 'one is not a journey');
select throws_ok($$ select pg_temp.rest('e5000000-0000-4000-8000-000000000007', 38, '[]', pg_temp.line('long', 38, '{"days":31}')) $$,
  '22023', 'a journey closes from 2 to 30 days', 'nor is thirty-one');
select throws_ok($$ select pg_temp.rest('e5000000-0000-4000-8000-000000000007', 38, '[]', pg_temp.line('long', 38, '{"days":"3"}')) $$,
  '22023', 'a journey closes from 2 to 30 days', 'nor a word');
select is(pg_temp.day(), 38, 'the day did not move');

-- All or nothing: a sheet that changed meanwhile stops the whole journey, and the rations leave all at once.
select public.rest_needs('c5000000-0000-0000-0000-000000000001', 'count');
select is(
  pg_temp.rest('e5000000-0000-4000-8000-000000000008', 38,
    jsonb_build_array(pg_temp.sheet('c5c00000-0000-0000-0000-000000000001', '{"take":{"rations":4},"current":20}')),
    pg_temp.line('long', 38, '{"days":4}')),
  '{"applied": true, "day": 42}'::jsonb, 'a journey takes the rations of all its days at once');
select is(pg_temp.count_of('c5c00000-0000-0000-0000-000000000001', 'rations'), 1::bigint, 'from the stacks in their order');
select is((select data #>> '{hitPoints,current}' from public.characters where id = 'c5c00000-0000-0000-0000-000000000001'), '20',
  'and the sheet is left as the last day left it');
create temp table seen as select pg_temp.sheet('c5c00000-0000-0000-0000-000000000001', '{"take":{"rations":1}}') as one;
update public.characters set data = jsonb_set(data, '{hitPoints,current}', '1') where id = 'c5c00000-0000-0000-0000-000000000002';
select is(
  pg_temp.rest('e5000000-0000-4000-8000-000000000009', 42,
    jsonb_build_array((select one from seen), pg_temp.sheet('c5c00000-0000-0000-0000-000000000002')), pg_temp.line('long', 42, '{"days":5}')),
  '{"applied": true, "day": 47}'::jsonb, 'a sheet read now is not stale');
select is(
  pg_temp.rest('e5000000-0000-4000-8000-00000000000a', 47,
    jsonb_build_array((select one from seen)), pg_temp.line('long', 47, '{"days":5}')),
  '{"applied": false, "reason": "stale"}'::jsonb, 'but the one that was read before another change makes the whole journey stale');
select is(pg_temp.day(), 47, 'the day did not move');
select is(pg_temp.count_of('c5c00000-0000-0000-0000-000000000001', 'rations'), 0::bigint, 'and the rations of that one went with the one before');
select throws_ok(
  $$ select pg_temp.rest('e5000000-0000-4000-8000-00000000000b', 47,
       jsonb_build_array(pg_temp.sheet('c5c00000-0000-0000-0000-000000000002', '{"take":{"rations":1}}')),
       pg_temp.line('long', 47, '{"days":5}')) $$,
  '22023', 'that sheet does not carry what the rest takes', 'nobody gives what it has not got, however many days');
select is(pg_temp.day(), 47, 'and the day stays');

select * from finish();
rollback;
