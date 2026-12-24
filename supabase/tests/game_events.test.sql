begin;
select plan(52);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- Alice owns and runs the table; Bob and Dan play; Carol is outside.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa de Alice', 'srd-5.2', 'campaign'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Otra de Alice', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

create function pg_temp.append(p_actor_user uuid, p_kind text, p_visibility text, p_body jsonb,
  p_audience uuid default null, p_key uuid default null, p_campaign uuid default 'a0000000-0000-0000-0000-000000000001')
returns jsonb language sql as $$
  select public.append_game_event(p_campaign, case when p_actor_user is null then 'ai_gm' else 'person' end,
    p_actor_user, null, p_kind, p_visibility, p_audience, p_body, p_key);
$$;

select ok(not has_table_privilege('authenticated', 'public.game_events', 'insert'), 'a signed-in person cannot insert');
select ok(not has_table_privilege('authenticated', 'public.game_events', 'update'), 'nor update');
select ok(not has_table_privilege('authenticated', 'public.game_events', 'delete'), 'nor delete');
select ok(not has_table_privilege('anon', 'public.game_events', 'select'), 'anon reads nothing');
select ok(not has_function_privilege('authenticated', 'public.append_game_event(uuid,text,uuid,uuid,text,text,uuid,jsonb,uuid)', 'execute'), 'the append function is not for people');
select ok(has_function_privilege('service_role', 'public.append_game_event(uuid,text,uuid,uuid,text,text,uuid,jsonb,uuid)', 'execute'), 'only for the service role');
select ok(not has_table_privilege('authenticated', 'public.game_event_counters', 'select'), 'the counters are private');

set local role service_role;
create temp table made (n int, r jsonb);
grant all on made to public;
insert into made select 1, pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"speech","text":"Hola"}', null, '11111111-1111-4111-8111-111111111111');
insert into made select 2, pg_temp.append(null, 'narration', 'gm', '{"text":"Solo para el máster"}');
insert into made select 3, pg_temp.append(null, 'narration', 'person', '{"text":"Solo para Dan"}', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into made select 4, pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"ooc","text":"Vuelvo en un minuto"}');
insert into made select 5, pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"speech","text":"Hola"}', null, '11111111-1111-4111-8111-111111111111');
insert into made select 6, pg_temp.append(null, 'message', 'all', '{"style":"action","text":"Otra mesa"}', null, null, 'a0000000-0000-0000-0000-000000000002');

select is((select (r ->> 'seq')::int from made where n = 1), 1, 'the first event of a table is number 1');
select is((select (r ->> 'seq')::int from made where n = 4), 4, 'they grow by one');
select is((select (r ->> 'seq')::int from made where n = 5), 1, 'repeating a request key gives back the first event');
select is((select (r ->> 'seq')::int from made where n = 6), 1, 'another table counts on its own');
select is((select count(*)::int from public.game_events where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 4, 'and writes nothing new');
select is((select last_seq::int from public.game_event_counters where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 4, 'the repeat did not use a number');

select throws_ok($$ select pg_temp.append('cccccccc-cccc-cccc-cccc-cccccccccccc', 'message', 'all', '{"style":"speech","text":"Hola"}') $$,
  '42501', null, 'a person outside the table cannot write');
select throws_ok($$ select pg_temp.append(null, 'narration', 'person', '{"text":"x"}', 'cccccccc-cccc-cccc-cccc-cccccccccccc') $$,
  '42501', null, 'nor can it be addressed to one');
select throws_ok($$ select public.append_game_event('a0000000-0000-0000-0000-000000000001', 'companion', null, gen_random_uuid(), 'message', 'all', null, '{"style":"speech","text":"x"}', null) $$,
  '42501', null, 'a companion must sit at the table');
select throws_ok($$ select pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"shout","text":"x"}') $$,
  '23514', null, 'a message style is one of three');
select throws_ok($$ select pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"ooc","text":""}') $$,
  '23514', null, 'an empty message is refused');
select throws_ok($$ select pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"ooc","text":"x","extra":1}') $$,
  '23514', null, 'a body carries only what its kind has');
select throws_ok($$ select pg_temp.append('dddddddd-dddd-dddd-dddd-dddddddddddd', 'message', 'all', '{"style":"ooc","text":"mine"}', null, '11111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'a key that is another person''s gives back nothing of theirs');
select throws_ok($$ select pg_temp.append(null, 'narration', 'all', '{"text":"x"}', null, '11111111-1111-4111-8111-111111111111') $$,
  '42501', null, 'nor does it serve another actor or another kind');
select throws_ok($$ select pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'move', 'all', '{}') $$,
  '23514', null, 'an unknown kind is refused');
select throws_ok($$ select pg_temp.append(null, 'narration', 'person', '{"text":"x"}') $$,
  '23514', null, 'a private event needs its addressee');
select throws_ok($$ select pg_temp.append(null, 'roll', 'all',
  '{"roll_id":"22222222-2222-4222-8222-222222222222","spec":"1d20","purpose":"","sealed":true,"hidden":"gm","total":3}') $$,
  '23514', null, 'a sealed roll never carries its result');
select throws_ok($$ select pg_temp.append(null, 'roll', 'all',
  '{"roll_id":"22222222-2222-4222-8222-222222222222","spec":"1d20","purpose":"","sealed":true}') $$,
  '23514', null, 'a sealed roll says who may read it');
select lives_ok($$ select pg_temp.append(null, 'roll', 'all',
  '{"roll_id":"33333333-3333-4333-8333-333333333333","spec":"1d20","purpose":"","sealed":true,"hidden":"self"}') $$,
  'and then it is stored');
select throws_ok($$ select pg_temp.append(null, 'roll', 'all',
  '{"roll_id":"22222222-2222-4222-8222-222222222222","spec":"1d20","purpose":"","sealed":false,"total":1.5,"success":null}') $$,
  '23514', null, 'a total is a whole number');
select throws_ok($$ select pg_temp.append(null, 'roll', 'all',
  '{"roll_id":"22222222-2222-4222-8222-222222222222","spec":"1d20","purpose":"","sealed":false,"total":3}') $$,
  '23514', null, 'an open roll says whether it succeeded, even if only null');
select lives_ok($$ select pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'roll', 'all',
  '{"roll_id":"22222222-2222-4222-8222-222222222222","spec":"1d20","purpose":"","sealed":false,"total":3,"success":null}') $$,
  'an open roll carries it');
create temp table revealed (seq int);
grant all on revealed to public;
insert into revealed select (pg_temp.append('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'roll_revealed', 'all',
  '{"roll_id":"33333333-3333-4333-8333-333333333333","total":9,"success":null}') ->> 'seq')::int;
insert into revealed select (pg_temp.append('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'roll_revealed', 'all',
  '{"roll_id":"33333333-3333-4333-8333-333333333333","total":9,"success":null}') ->> 'seq')::int;
select is((select count(distinct seq)::int from revealed), 1, 'a roll is revealed once, however often it is asked');
select throws_ok($$ update public.game_events set kind = kind $$, '42501', null, 'not even the service role rewrites an event');
select throws_ok($$ delete from public.game_events $$, '42501', null, 'nor deletes one');
select throws_ok($$ truncate public.game_events $$, '42501', null, 'nor truncates the table');

select is((select count(*)::int from (
  select pg_temp.append('dddddddd-dddd-dddd-dddd-dddddddddddd', 'message', 'all', '{"style":"ooc","text":"x"}') from generate_series(1, 30)
) s), 30, 'thirty messages in a minute are fine');
select throws_ok($$ select pg_temp.append('dddddddd-dddd-dddd-dddd-dddddddddddd', 'message', 'all', '{"style":"ooc","text":"x"}') $$,
  '53400', null, 'the thirty-first is too many');
insert into public.game_events (campaign_id, seq, actor_kind, actor_user_id, kind, visibility, body, created_at)
select 'a0000000-0000-0000-0000-000000000001', 100000 + g, 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'message', 'all', '{"style":"ooc","text":"antes"}', now() - interval '2 hours'
from generate_series(1, 1000) g;
select throws_ok($$ select pg_temp.append('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'message', 'all', '{"style":"ooc","text":"otro"}') $$,
  'BD002', null, 'a thousand messages in a day is the most');
insert into public.game_events (campaign_id, seq, actor_kind, actor_user_id, kind, visibility, body)
values ('a0000000-0000-0000-0000-000000000001', 200000, 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb',
  'message', 'gm', '{"style":"ooc","text":"la verdad del golpe"}');
reset role;

select ok(not has_function_privilege('anon', 'public.export_game_events()', 'execute'), 'anon cannot export the record');
select ok(not has_function_privilege('anon', 'public.game_events_append_only()', 'execute'), 'nor run the guard');
select ok((select bool_and(p.proconfig @> array['search_path=""'])
  from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('game_event_body_ok', 'game_event_integer', 'game_events_append_only', 'append_game_event', 'export_game_events')),
  'every function of the record has an empty search path');

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select throws_ok($$ select request_key from public.game_events $$, '42501', null, 'a key is never readable by a person');
select is((select count(*)::int from public.game_events where campaign_id = 'a0000000-0000-0000-0000-000000000001' and visibility = 'gm'), 2, 'the gm reads what is for the gms, whoever is its author');
select is((select count(*)::int from public.game_events where visibility = 'person'), 0, 'but not what is addressed to a player');
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*)::int from public.game_events where visibility = 'gm'), 0, 'a player does not read what is for the gms, not even written in their name');
select ok((select count(*) from public.game_events where actor_user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb') >= 3, 'and reads their own');
select is((select count(*)::int from public.export_game_events() e, jsonb_array_elements(e) x where x ->> 'visibility' = 'gm'), 0, 'nor takes it away with their data');
select ok((select count(*) from public.export_game_events() e, jsonb_array_elements(e) x) >= 3, 'which hold the rest');
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.game_events where visibility = 'person'), 1, 'the addressee reads what is for them');
select is((select count(*)::int from public.export_game_events() e, jsonb_array_elements(e) x where x ->> 'visibility' = 'person'), 1, 'and exports it');
set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';
select is((select count(*)::int from public.game_events), 0, 'someone outside reads nothing');
reset role;

delete from auth.users where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
select is((select count(*)::int from public.game_events where actor_user_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 0, 'erasing an account takes what it wrote');
delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.game_events where campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'deleting a campaign takes its record');

delete from auth.users where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
select is((select count(*)::int from public.game_events where campaign_id = 'a0000000-0000-0000-0000-000000000002'), 0, 'erasing the owner takes the record of their other table');

select * from finish();
rollback;
