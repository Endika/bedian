begin;
select plan(14);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- dan plays with d1 at alice's table; d2 is dan's and plays nowhere.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1,
    '{"name":"Kaela","xp":7,"coins":{},"equipment":[],"keepsakes":[{"name":"Llave","quantity":1}]}'),
  ('d0000000-0000-0000-0000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Otro"}');
delete from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001';
insert into public.campaign_seats (id, campaign_id, position, controller, user_id) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, 'player', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('50000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', true);

create function pg_temp.award(p_key int, p_gold int, p_keepsakes jsonb default '[]', p_extra jsonb default '{}', p_character int default 1)
returns text language sql as $$
  select public.character_award(
    'a0000000-0000-0000-0000-000000000001', ('f0000000-0000-0000-0000-' || lpad(p_key::text, 12, '0'))::uuid,
    jsonb_build_object(
      'character_id', ch.id, 'updated_at', ch.updated_at, 'coins', jsonb_build_object('gp', p_gold),
      'equipment', '[]'::jsonb, 'keepsakes', p_keepsakes, 'spent_slots', '{}'::jsonb
    ) || p_extra,
    '{"who":["Kaela"],"of":"coins","what":"po","amount":5}'
  ) from public.characters ch where ch.id = ('d0000000-0000-0000-0000-00000000000' || p_character)::uuid;
$$;
create function pg_temp.sheet() returns jsonb language sql as $$
  select data from public.characters where id = 'd0000000-0000-0000-0000-000000000001';
$$;

select ok(
  not has_function_privilege('authenticated', 'public.character_award(uuid, uuid, jsonb, jsonb, uuid)', 'execute')
  and not has_function_privilege('anon', 'public.character_award(uuid, uuid, jsonb, jsonb, uuid)', 'execute')
  and has_function_privilege('service_role', 'public.character_award(uuid, uuid, jsonb, jsonb, uuid)', 'execute'),
  'only the server gives awards'
);
select is(pg_temp.award(1, 5), 'written', 'an award is written');
select is(
  pg_temp.sheet(), '{"name":"Kaela","xp":7,"coins":{"gp":5},"equipment":[]}'::jsonb,
  'on the sheet, with no list when there are no things of the story, and nothing else touched'
);
select results_eq(
  $$ select kind, visibility, actor_kind, body ->> 'amount' from public.game_events where kind = 'award' $$,
  $$ values ('award', 'all', 'ai_gm', '5') $$,
  'and one line tells it to everybody'
);
select is(pg_temp.award(1, 99) || (pg_temp.sheet() #>> '{coins,gp}'), 'written5', 'the same award again changes nothing');
select is(
  pg_temp.award(2, 99, '[]', '{"updated_at":"2020-01-01"}') || (pg_temp.sheet() #>> '{coins,gp}'), 'stale5',
  'nor does one over a sheet that changed meanwhile'
);
select is(
  pg_temp.award(3, 6, '[{"name":"Carta","quantity":2}]') || (pg_temp.sheet() #>> '{keepsakes,0,name}'), 'writtenCarta',
  'the things of the story are kept'
);
select is(
  pg_temp.award(6, 6, '[]', '{"spent_slots":{"1":2}}') || (pg_temp.sheet() #>> '{spentSlots,1}'), 'written2',
  'and so are the spell slots spent'
);
select throws_ok($$ select pg_temp.award(4, 9, '[]', '{}', 2) $$, '22023', null, 'a character that does not play there gets nothing');
select throws_ok($$ select pg_temp.award(5, 9, '[]', '{"name":"Otra"}') $$, '22023', null, 'nothing else of a sheet can be sent');

select ok(
  public.game_event_body_ok('award', '{"who":["A"],"of":"item","what":"Llave","amount":-1}')
  and public.game_event_body_ok('award', '{"who":["A"],"of":"spell","what":"Escudo","amount":1}')
  and public.game_event_body_ok('award', '{"who":["A"],"of":"free-spell","what":"Escudo","amount":1}')
  and public.game_event_body_ok('award', '{"who":["A"],"of":"slots","what":"Recuperación arcana","amount":2}')
  and public.game_event_body_ok('award', '{"who":["A"],"of":"sorcery","what":"Conjuro sutil","amount":-1}'),
  'a thing given up is a line, and so is what is done with magic'
);
select ok(
  not public.game_event_body_ok('award', '{"who":["A"],"of":"item","what":"","amount":1}')
  and not public.game_event_body_ok('award', '{"who":["A"],"of":"item","what":"Llave","amount":0}')
  and not public.game_event_body_ok('award', '{"who":[],"of":"item","what":"Llave","amount":1}')
  and not public.game_event_body_ok('award', '{"who":[""],"of":"item","what":"Llave","amount":1}')
  and not public.game_event_body_ok('award', '{"who":"A","of":"item","what":"Llave","amount":1}')
  and not public.game_event_body_ok('award', '{"who":["A"],"of":"luck","what":"Llave","amount":1}')
  and not public.game_event_body_ok('award', '{"who":["A"],"of":"item","what":"Llave","amount":1,"extra":1}'),
  'but not one of nothing, of nobody or of another kind'
);
select ok(public.game_event_body_ok('session', '{"step":"start","number":1}'), 'and the other lines are read as before');

select public.character_award(
  'a0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000099',
  jsonb_build_object(
    'character_id', ch.id, 'updated_at', ch.updated_at, 'coins', '{}'::jsonb, 'equipment', '[]'::jsonb,
    'keepsakes', '[]'::jsonb, 'spent_slots', '{}'::jsonb
  ),
  '{"who":["Kaela"],"of":"spell","what":"Telaraña","amount":2}', 'dddddddd-dddd-dddd-dddd-dddddddddddd'
) from public.characters ch where ch.id = 'd0000000-0000-0000-0000-000000000001';
select results_eq(
  $$ select actor_kind, actor_user_id from public.game_events where request_key = 'f0000000-0000-0000-0000-000000000099' $$,
  $$ values ('person', 'dddddddd-dddd-dddd-dddd-dddddddddddd'::uuid) $$,
  'a spell cast from the sheet is a line of the person who casts it'
);

select * from finish();
rollback;
