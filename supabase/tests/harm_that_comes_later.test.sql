begin;
select plan(5);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('ca000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Conjuros', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('cac00000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1,
   '{"name":"Ilan","hitPoints":{"current":5,"temporary":0},"spentSlots":{"1":1}}');
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000001', 'Mina', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, character_id) values
  ('70000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'party', 1, 'Ilan', 1, 1,
   'cac00000-0000-0000-0000-000000000001');
update public.campaigns set active_board_id = 'b0000000-0000-0000-0000-000000000001'
  where id = 'ca000000-0000-0000-0000-000000000001';
insert into public.combats (id, campaign_id, board_id, round, turn_position) values
  ('d0000000-0000-0000-0000-000000000001', 'ca000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 1);
insert into public.combatants (combat_id, token_id, position, initiative, controller) values
  ('d0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 1, 10, 'gm');

create function pg_temp.spend(p_key int, p_more jsonb) returns text language sql as $$
  select public.combat_apply('d0000000-0000-0000-0000-000000000001', 1, 1,
    ('ea000000-0000-4000-8000-' || lpad(p_key::text, 12, '0'))::uuid, 'b0000000-0000-0000-0000-000000000001',
    (select version from public.boards where id = 'b0000000-0000-0000-0000-000000000001'), '[]', '[]',
    jsonb_build_array('{"token_id":"70000000-0000-0000-0000-000000000001"}'::jsonb || p_more),
    '[{"actor_kind":"ai_gm","kind":"award","visibility":"all","body":{"of":"spell","who":["Ilan"],"what":"Flecha ácida","amount":2}}]') ->> 'applied'
$$;
create function pg_temp.left_() returns jsonb language sql as $$
  select aftermath from public.combatants where token_id = '70000000-0000-0000-0000-000000000001'
$$;

select is(pg_temp.left_(), '[]'::jsonb, 'nothing comes later for who enters a combat');
select pg_temp.spend(1, '{"aftermath":[{"name":"Flecha ácida"}]}');
select is(pg_temp.left_(), '[{"name": "Flecha ácida"}]'::jsonb, 'what comes later is written with the act');
select pg_temp.spend(2, '{"bonus_used":true}');
select is(pg_temp.left_(), '[{"name": "Flecha ácida"}]'::jsonb, 'and stays while nothing is said of it');
select pg_temp.spend(3, '{"aftermath":[]}');
select is(pg_temp.left_(), '[]'::jsonb, 'until an act leaves another list');
select throws_ok($$select pg_temp.spend(4, '{"aftermath":{}}')$$, '23514', null, 'which is a list');

select * from finish();
rollback;
