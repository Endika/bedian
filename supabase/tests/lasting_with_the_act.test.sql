begin;
select plan(7);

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
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000002', 'c9000000-0000-0000-0000-000000000001', 'Bosque', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, character_id) values
  ('70000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000002', 'party', 1, 'Ilan', 1, 1,
   'c9c00000-0000-0000-0000-000000000001');
create function pg_temp.kept() returns text language sql as $$
  select string_agg(right(token_id::text, 1) || ':' || (effect ->> 'name'), ',') from public.lasting_effects
$$;

select is(pg_temp.cast(1, '{"concentration":{"spell_id":"moonbeam","level":2,"lasting":{"name":"Rayo de luna"}}}'), 'true',
  'a spell that lasts is written with the act');
select is(pg_temp.kept(), '1:Rayo de luna', 'what it does is kept on the token of its caster, on that board only');
select ok((select 'concentrating' = any (conditions) from public.tokens where id = '70000000-0000-0000-0000-000000000001'),
  'which shows that it keeps it up');
select pg_temp.cast(2, '{"concentration":{"spell_id":"cloudkill","level":5,"lasting":{"name":"Nube aniquiladora"}}}');
select is(pg_temp.kept(), '1:Nube aniquiladora', 'another one takes its place');
select pg_temp.cast(3, '{"concentration":{"spell_id":"web","level":2}}');
select is(pg_temp.kept(), null, 'and one that does nothing by itself leaves nothing');
select throws_ok($$select pg_temp.cast(4, '{"concentration":{"spell_id":"moonbeam","level":2,"lasting":[]}}')$$, '23514', null,
  'what it does is an object');
select is((select spell_id from public.character_concentration), 'web', 'and nothing of that act is written');

select * from finish();
rollback;
