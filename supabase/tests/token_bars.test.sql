begin;
select plan(44);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select is(
  (select data_type || ':' || is_nullable || ':' || column_default from information_schema.columns
    where table_schema = 'public' and table_name = 'tokens' and column_name = 'bars'),
  'jsonb:NO:''[null, null, null]''::jsonb',
  'a token has three places for bars and none of them is taken at first'
);

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Cueva', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","x":1,"y":1,"size":1,"category":"medium","label":"Aldara",
     "speed_feet":30,"visible_to_party":true,"hidden":false,
     "bars":[{"name":"Fuerza","current":4,"max":10,"extra":5,"shown":true},null,{"name":"Magia","current":0,"max":3,"extra":0,"shown":false}]},
    {"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":2,"y":2,"size":1,"category":"medium","label":"Orco",
     "speed_feet":30,"visible_to_party":true,"hidden":false}]',
  'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

select is(
  (select bars from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  '[{"name":"Fuerza","current":4,"max":10,"extra":5,"shown":true},null,{"name":"Magia","current":0,"max":3,"extra":0,"shown":false}]'::jsonb,
  'a board made with a token that has bars keeps them'
);
select is(
  (select bars from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '[null,null,null]'::jsonb,
  'a token made with none has none'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":3,"size":1,"category":"medium","label":"Rata",
     "speed_feet":30,"hidden":false,"bars":[null,{"name":"Rabia","current":2,"max":2,"extra":0,"shown":true},null]},
    {"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":4,"y":4,"size":1,"category":"medium","label":"Lobo",
     "speed_feet":30,"hidden":false}]',
  'AQ==', '{}');
select is(
  (select bars from public.tokens where id = '33333333-3333-4333-8333-333333333333'),
  '[null,{"name":"Rabia","current":2,"max":2,"extra":0,"shown":true},null]'::jsonb,
  'placing keeps the bars of a token'
);
select is(
  (select bars from public.tokens where id = '44444444-4444-4444-8444-444444444444'),
  '[null,null,null]'::jsonb,
  'a token placed with none has none'
);

select is(
  public.board_apply_bars((select board_id from made), public.tmp_version(), '22222222-2222-4222-8222-222222222222',
    '[null,null,{"name":"Furia","current":3,"max":5,"extra":2,"shown":false}]'),
  public.tmp_version(),
  'setting the bars answers the new version of the board'
);
select is(
  (select bars from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  '[null,null,{"name":"Furia","current":3,"max":5,"extra":2,"shown":false}]'::jsonb,
  'and the token has them'
);
select throws_ok(
  format($$ select public.board_apply_bars(%L, %s, '22222222-2222-4222-8222-222222222222', '[null,null,null]') $$,
    (select board_id from made), public.tmp_version() - 1),
  '40001', null, 'a version the board is not at is refused'
);
select throws_ok(
  format($$ select public.board_apply_bars(%L, %s, '99999999-9999-4999-8999-999999999999', '[null,null,null]') $$,
    (select board_id from made), public.tmp_version()),
  'P0002', null, 'a token that is not on the board is refused'
);

select throws_ok(
  $$ update public.tokens set bars = '{}' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'bars that are not an array are refused'
);
select throws_ok(
  $$ update public.tokens set bars = '[null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'so are two places'
);
select throws_ok(
  $$ update public.tokens set bars = '[null,null,null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'and four'
);
select throws_ok(
  $$ update public.tokens set bars = '[null,null,3]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a place holds a bar or nothing'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":1,"max":2,"extra":0,"shown":true,"color":"red"},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a bar with a key more is refused'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":1,"max":2,"extra":0},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'and one with a key less'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"","current":1,"max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a bar has a name'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":" A","current":1,"max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'with no spaces around it'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"123456789012345678901","current":1,"max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'and at most twenty characters'
);
select lives_ok(
  $$ update public.tokens set bars = '[{"name":"12345678901234567890","current":0,"max":9999,"extra":9999,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  'twenty characters, the most of everything and none left are accepted'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":1,"max":10000,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a maximum of ten thousand is refused'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":0,"max":0,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'and one of zero'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":3,"max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'more than the maximum is refused: what goes beyond it is the extra'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":-1,"max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'a bar is never below zero'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":1,"max":2,"extra":-1,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'nor is its extra'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":1,"max":2,"extra":10000,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'an extra of ten thousand is refused'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":1.5,"max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'the numbers are whole'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":"1","max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'and numbers, not text'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":"A","current":1,"max":2,"extra":0,"shown":"yes"},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'whether the table sees a bar is a boolean'
);
select throws_ok(
  $$ update public.tokens set bars = '[{"name":5,"current":1,"max":2,"extra":0,"shown":true},null,null]' where id = '22222222-2222-4222-8222-222222222222' $$,
  '23514', null, 'and the name is text'
);
select throws_ok(
  $$ update public.tokens set bars = null where id = '22222222-2222-4222-8222-222222222222' $$,
  '23502', null, 'a token always has its places'
);

select ok(
  (select bool_and(prosecdef and proconfig = array['search_path=""']) from pg_proc where oid in (
     'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)'::regprocedure,
     'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])'::regprocedure,
     'public.board_apply_bars(uuid, int, uuid, jsonb)'::regprocedure))
  and has_function_privilege('service_role', 'public.board_apply_bars(uuid, int, uuid, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.board_apply_bars(uuid, int, uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.board_apply_bars(uuid, int, uuid, jsonb)', 'execute'),
  'only the server sets bars: the functions keep their empty search path and their grants'
);
select ok(
  not has_column_privilege('authenticated', 'public.tokens', 'bars', 'select')
  and not has_column_privilege('authenticated', 'public.tokens', 'bars', 'update')
  and not has_column_privilege('anon', 'public.tokens', 'bars', 'select')
  and has_column_privilege('authenticated', 'public.tokens', 'label', 'select'),
  'nobody who is not the server reads or writes the bars by the table'
);

select set_config('tmp.board', (select board_id::text from made), true);
set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select bars from public.tokens $$,
  '42501', null, 'a player asking for the bars of the tokens is refused: a bar nobody shows never reaches them'
);
select throws_ok(
  $$ update public.tokens set bars = '[null,null,null]' $$,
  '42501', null, 'a player cannot set bars, not even those of their own token'
);
select throws_ok(
  format($$ select public.board_apply_bars(%L, 1, '11111111-1111-4111-8111-111111111111', '[null,null,null]') $$,
    current_setting('tmp.board')),
  '42501', null, 'nor through the function of the server'
);
reset role;

select is(
  (select bar_colors from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001'),
  array['#c93c3c', '#3f9d57', '#3b78d4'],
  'a table has a red, a green and a blue bar at first'
);
select throws_ok(
  $$ update public.campaigns set bar_colors = array['#c93c3c', '#3f9d57'] where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'a table has three colours'
);
select throws_ok(
  $$ update public.campaigns set bar_colors = array['#c93c3c', '#3f9d57', 'blue'] where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'each one a lowercase hex colour'
);
select throws_ok(
  $$ update public.campaigns set bar_colors = array['#c93c3c', '#3f9d57', null] where id = 'a0000000-0000-0000-0000-000000000001' $$,
  '23514', null, 'none of them empty'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, null, null, array['#111111', '#222222', '#333333']) $$,
  '42501', null, 'a player cannot change the colours'
);
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, null, null, array['#111111', '#222222', '#333333']) -> 'bar_colors',
  '["#111111","#222222","#333333"]'::jsonb,
  'a gm changes the colours and gets the stored ones back'
);
select is(
  public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, 'ft', 'normal') -> 'bar_colors',
  '["#111111","#222222","#333333"]'::jsonb,
  'a call from before the colours keeps them'
);
select throws_ok(
  $$ select public.set_campaign_settings('a0000000-0000-0000-0000-000000000001', 'normal', 'ia', '{}', '{}', false, null, null, array['#111111', '#222222', 'red']) $$,
  '23514', null, 'the setter refuses a colour that is not hex'
);
select is(
  (select bar_colors from public.export_campaigns() where title = 'Alice''s table'),
  array['#111111', '#222222', '#333333'],
  'the export carries the colours'
);
reset role;

select * from finish();
rollback;
