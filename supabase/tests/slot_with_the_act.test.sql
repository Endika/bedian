begin;
select plan(10);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('c9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conjuros', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c9c00000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1,
   '{"name":"Ilan","hitPoints":{"current":5,"temporary":0},"spentSlots":{"1":1}}');
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'c9000000-0000-0000-0000-000000000001', 'Mina', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, character_id) values
  ('70000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'party', 1, 'Ilan', 1, 1,
   'c9c00000-0000-0000-0000-000000000001');
update public.campaigns set active_board_id = 'b0000000-0000-0000-0000-000000000001'
  where id = 'c9000000-0000-0000-0000-000000000001';
insert into public.combats (id, campaign_id, board_id, round, turn_position) values
  ('d0000000-0000-0000-0000-000000000001', 'c9000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 1);
insert into public.combatants (combat_id, token_id, position, initiative, controller) values
  ('d0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 1, 10, 'gm');

create function pg_temp.cast(p_key int, p_more jsonb) returns text language sql as $$
  select public.combat_apply('d0000000-0000-0000-0000-000000000001', 1, 1,
    ('e9000000-0000-4000-8000-' || lpad(p_key::text, 12, '0'))::uuid, 'b0000000-0000-0000-0000-000000000001',
    (select version from public.boards where id = 'b0000000-0000-0000-0000-000000000001'), '[]',
    jsonb_build_array('{"character_id":"c9c00000-0000-0000-0000-000000000001"}'::jsonb || p_more), '[]',
    '[{"actor_kind":"ai_gm","kind":"award","visibility":"all","body":{"of":"spell","who":["Ilan"],"what":"Bola de fuego","amount":3}}]') ->> 'applied'
$$;
create function pg_temp.slots() returns jsonb language sql as $$
  select data -> 'spentSlots' from public.characters where id = 'c9c00000-0000-0000-0000-000000000001'
$$;

select ok(not has_function_privilege('authenticated', 'public.character_spend_slot(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.character_spend_slot(uuid, jsonb)', 'execute'), 'only the server spends a slot');
select is(pg_temp.cast(1, '{"slot":{"key":"3","was":0},"concentration":{"spell_id":"web","level":3}}'), 'true',
  'a spell is written with the act');
select is(pg_temp.slots(), '{"1":1,"3":1}'::jsonb, 'its slot is spent and the others stay');
select is((select spell_id || level from public.character_concentration), 'web3', 'and its caster keeps it up');
select is((select body ->> 'what' from public.game_events where kind = 'award'), 'Bola de fuego', 'with its line');
select throws_ok($$select pg_temp.cast(2, '{"current":1,"slot":{"key":"3","was":0}}')$$, 'BD003', 'the slots have changed',
  'a slot spent meanwhile is not spent again');
select is((select data #>> '{hitPoints,current}' from public.characters), '5', 'and nothing else of that act is written');
select throws_ok($$select pg_temp.cast(3, '{"slot":{"key":"arcane-recovery","was":0}}')$$, '22023', 'a slot is {key, was}',
  'only what may be a slot');
select pg_temp.cast(4, '{"slot":{"key":"free-divine-smite","was":0}}');
select is(pg_temp.slots() -> 'free-divine-smite', '1'::jsonb, 'or a spell that is cast some times without one');

update public.characters set data = data #- '{spentSlots}' where id = 'c9c00000-0000-0000-0000-000000000001';
select public.combat_write_sheets('b0000000-0000-0000-0000-000000000001', '[
  {"character_id":"c9c00000-0000-0000-0000-000000000001","slot":{"key":"3","was":0}},
  {"character_id":"c9c00000-0000-0000-0000-000000000001","slot":{"key":"sorcery-points","was":0}},
  {"character_id":"c9c00000-0000-0000-0000-000000000001","slot":{"key":"sorcery-points","was":1}}]');
select is(pg_temp.slots(), '{"3":1,"sorcery-points":2}'::jsonb, 'its metamagic is paid point by point with the slot');

select * from finish();
rollback;
