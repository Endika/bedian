begin;
select plan(42);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La mesa', 'srd-5.2', 'campaign');

create function pg_temp.roll(p_extra jsonb) returns jsonb language sql as $$
  select '{"roll_id":"a9000000-0000-0000-0000-0000000000f1","what":"attack","who":null,"spec":"1d20+5","total":9,"target":null,"outcome":"miss","range":"ranged"}'::jsonb || p_extra
$$;
create function pg_temp.area(p_extra jsonb) returns jsonb language sql as $$
  select '{"who":{"token_id":"11111111-1111-4111-8111-111111111111","name":"Aldara"},"shape":"sphere","cells":[3,4,5]}'::jsonb || p_extra
$$;

-- The type of the damage of an attack, which a miss tells too.
select ok(public.game_event_body_ok('combat_roll', pg_temp.roll('{"damage_type_id":"fire"}')), 'an attack that missed may tell the type of its damage');
select ok(public.game_event_body_ok('combat_roll', pg_temp.roll('{"outcome":"hit","damage_type_id":"fire","damage":{"roll_id":"a9000000-0000-0000-0000-0000000000f2","spec":"1d6","total":4,"damage_type_id":"fire"}}')),
  'and one that hit may tell it besides the damage');
select ok(public.game_event_body_ok('combat_roll', pg_temp.roll('{}')), 'the key is optional');
select ok(not public.game_event_body_ok('combat_roll', pg_temp.roll('{"damage_type_id":"Fire!"}')), 'it is a slug');
select ok(not public.game_event_body_ok('combat_roll', pg_temp.roll('{"damage_type_id":3}')), 'and text');
select ok(not public.game_event_body_ok('combat_roll', pg_temp.roll('{"damage_type":"fire"}')), 'no other key is allowed in its place');

-- The line of an area.
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{}')), 'an area says who cast it, its shape and its cells');
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{"damage_type_id":"fire"}')), 'and may say the type of its damage');
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{"twin":"a9000000-0000-0000-0000-0000000000a1"}')), 'and may be one of two twins');
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{"who":null}')), 'who cast it may be nobody the group sees');
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{"shape":"cone"}')), 'a cone is a shape');
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{"shape":"line"}')), 'a line is a shape');
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{"shape":"cube"}')), 'a cube is a shape');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"shape":"cylinder"}')), 'nothing else is');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"shape":1}')), 'a shape is text');
select ok(not public.game_event_body_ok('combat_area', '{"shape":"sphere","cells":[1]}'), 'an area says who cast it, even when it is nobody');
select ok(not public.game_event_body_ok('combat_area', '{"who":null,"cells":[1]}'), 'and its shape');
select ok(not public.game_event_body_ok('combat_area', '{"who":null,"shape":"sphere"}'), 'and its cells');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"who":{"token_id":"x","name":"Aldara"}}')), 'who cast it is a token or nobody');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"damage_type_id":"Fire!"}')), 'the type of its damage is a slug');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"twin":"nope"}')), 'its twin is a uuid');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"by":"x"}')), 'and it carries nothing else');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":[]}')), 'an area has cells: with none to tell, no line is written');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":3}')), 'its cells are a list');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":{"a":1}}')), 'not an object');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":[1,"2"]}')), 'of numbers');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":[1,2.5]}')), 'whole');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":[1,null]}')), 'and never null');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":[-1]}')), 'and not below zero');
select ok(public.game_event_body_ok('combat_area', pg_temp.area('{"cells":[0,99999999]}')), 'up to a hundred million');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area('{"cells":[100000000]}')), 'and no more');
select ok(public.game_event_body_ok('combat_area', pg_temp.area(jsonb_build_object('cells', (select jsonb_agg(n) from generate_series(1, 1024) n)))),
  'it may cover 1024 cells');
select ok(not public.game_event_body_ok('combat_area', pg_temp.area(jsonb_build_object('cells', (select jsonb_agg(n) from generate_series(1, 1025) n)))),
  'and no more');

-- What was there still is.
select ok(public.game_event_body_ok('combat_effect', '{"what":"damage","who":null,"amount":3,"damage_type_id":"fire"}'), 'the lines of effects still stand');
select ok(public.game_event_body_ok('gm_mode', '{"mode":"ia"}'), 'and the line of the mode');
select ok(not public.game_event_body_ok('invented', pg_temp.area('{}')), 'a kind nobody knows is still refused');

-- The record keeps it.
select lives_ok(
  $$select public.append_game_event('a9000000-0000-0000-0000-000000000001', 'ai_gm', null, null, 'combat_area', 'gm', null,
    '{"who":null,"shape":"cube","cells":[7,8]}', null)$$,
  'the record takes a line of an area'
);
select throws_ok(
  $$select public.append_game_event('a9000000-0000-0000-0000-000000000001', 'ai_gm', null, null, 'combat_area', 'all', null,
    '{"who":null,"shape":"cube","cells":[]}', null)$$,
  '23514', null, 'and refuses one with no cells'
);
select lives_ok(
  $$select public.append_game_event('a9000000-0000-0000-0000-000000000001', 'ai_gm', null, null, 'combat_roll', 'all', null,
    '{"roll_id":"a9000000-0000-0000-0000-0000000000f1","what":"attack","who":null,"spec":"1d20","total":9,"damage_type_id":"cold"}', null)$$,
  'and an attack that tells the type of its damage'
);
select is(
  public.combat_append_events('a9000000-0000-0000-0000-000000000001',
    '[{"actor_kind":"ai_gm","kind":"combat_area","visibility":"gm","body":{"who":null,"shape":"line","cells":[1,2]}}]', null),
  1, 'the combat writes lines of an area through its own function'
);
select throws_ok(
  $$select public.combat_append_events('a9000000-0000-0000-0000-000000000001',
    '[{"actor_kind":"ai_gm","kind":"narration","visibility":"all","body":{"text":"Hola"}}]', null)$$,
  '22023', null, 'and still refuses a line that is not about a combat'
);
select is(
  (select count(*)::int from public.game_events where campaign_id = 'a9000000-0000-0000-0000-000000000001' and kind = 'combat_area'),
  2, 'two lines of areas are in the record'
);

select * from finish();
rollback;
