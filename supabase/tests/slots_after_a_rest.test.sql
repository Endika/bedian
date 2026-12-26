begin;
select plan(10);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('c9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Descansos', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c9c00000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":5,"temporary":0},"spentSlots":{"1":2,"pact":1}}'),
  ('c9c00000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1,
   '{"name":"Bruno","hitPoints":{"current":5,"temporary":0},"spentSlots":{"pact":1}}');
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'c9000000-0000-0000-0000-000000000001', 'Posada', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, character_id)
select gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'party', 1, ch.data ->> 'name', 1, 1, ch.id
from public.characters ch where ch.id::text like 'c9c0%';

create function pg_temp.line(p_what text) returns jsonb language sql as $$
  select jsonb_build_object('actor_kind', 'ai_gm', 'kind', 'rest', 'visibility', 'all',
    'body', jsonb_build_object('what', p_what, 'day', 1, 'who', '[{"name":"Aldara"}]'::jsonb))
$$;
create function pg_temp.pause(p_key int, p_window jsonb) returns text language sql as $$
  select public.rest_break('c9000000-0000-0000-0000-000000000001', ('e9000000-0000-4000-8000-' || lpad(p_key::text, 12, '0'))::uuid,
    1, p_window, pg_temp.line('short')) ->> 'applied'
$$;
create function pg_temp.night(p_key int, p_day int, p_rested uuid[]) returns text language sql as $$
  select public.rest_long('c9000000-0000-0000-0000-000000000001', ('e9000000-0000-4000-8000-' || lpad(p_key::text, 12, '0'))::uuid, p_day,
    (select jsonb_agg(jsonb_build_object('id', b.id, 'version', b.version, 'tokens', '[]'::jsonb)) from public.boards b
     where b.campaign_id = 'c9000000-0000-0000-0000-000000000001'),
    (select jsonb_agg(jsonb_build_object('character_id', ch.id, 'updated_at', ch.updated_at)) from public.characters ch
     where ch.id::text like 'c9c0%'),
    '[]', pg_temp.line('long'), p_rested) ->> 'applied'
$$;
create function pg_temp.spent(p_name text) returns jsonb language sql as $$
  select data -> 'spentSlots' from public.characters where data ->> 'name' = p_name
$$;

select ok(
  not has_function_privilege('authenticated', 'public.rest_long(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb, uuid[])', 'execute')
  and not has_function_privilege('authenticated', 'public.rest_break(uuid, uuid, int, jsonb, jsonb, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.rest_long(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb, uuid[])', 'execute')
  and has_function_privilege('service_role', 'public.rest_break(uuid, uuid, int, jsonb, jsonb, jsonb)', 'execute'),
  'only the server makes a rest'
);
insert into public.character_concentration (character_id, spell_id, level)
select id, 'web', 2 from public.characters where id::text like 'c9c0%';
select is(pg_temp.pause(1, '["c9c00000-0000-0000-0000-000000000001"]'), 'true', 'a short rest is made');
select is(pg_temp.spent('Aldara'), '{"1":2}'::jsonb, 'and gives back the slots of the pact alone');
select is(pg_temp.spent('Bruno'), '{"pact":1}'::jsonb, 'to whoever rested');
select pg_temp.pause(2, '["c9c00000-0000-0000-0000-000000000002"]');
select is(pg_temp.spent('Bruno'), null, 'and nothing is said of slots once none is spent');
select is(pg_temp.night(3, 7, array['c9c00000-0000-0000-0000-000000000001'::uuid]) || (pg_temp.spent('Aldara') ->> '1'), 'false2',
  'a long rest that is not made gives back nothing');
select is(pg_temp.night(4, 1, '{}') || (pg_temp.spent('Aldara') ->> '1'), 'true2', 'nor does one give it to who did not sleep');
select is((select count(*) from public.character_concentration where character_id::text like 'c9c0%'), 2::bigint, 'and whoever has not slept keeps up its spell');
select pg_temp.night(5, 2, array['c9c00000-0000-0000-0000-000000000001'::uuid]);
select results_eq(
  $$ select character_id::text from public.character_concentration where character_id::text like 'c9c0%' $$,
  $$ values ('c9c00000-0000-0000-0000-000000000002') $$,
  'and a long rest ends the one of whoever does'
);
select is(pg_temp.spent('Aldara'), null, 'and it gives back every slot to who did');

select * from finish();
rollback;
