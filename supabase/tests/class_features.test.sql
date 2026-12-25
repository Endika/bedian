begin;
select plan(20);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('c9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Rasgos', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c9c00000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1,
   '{"name":"Aldara","hitPoints":{"current":5,"temporary":0}}');
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'c9000000-0000-0000-0000-000000000001', 'Posada', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, character_id) values
  ('70000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'party', 1, 'Aldara', 1, 1,
   'c9c00000-0000-0000-0000-000000000001');
update public.campaigns set active_board_id = 'b0000000-0000-0000-0000-000000000001'
  where id = 'c9000000-0000-0000-0000-000000000001';

create function pg_temp.key(p int) returns uuid language sql as $$
  select ('e9000000-0000-4000-8000-' || lpad(p::text, 12, '0'))::uuid
$$;
create function pg_temp.line(p_what text) returns jsonb language sql as $$
  select jsonb_build_object('actor_kind', 'ai_gm', 'kind', 'rest', 'visibility', 'all',
    'body', jsonb_build_object('what', p_what, 'day', 1, 'who', '[{"name":"Aldara"}]'::jsonb))
$$;
create function pg_temp.use(p_feature text, p_max int) returns void language sql as $$
  select public.combat_write_sheets('b0000000-0000-0000-0000-000000000001', jsonb_build_array(jsonb_build_object(
    'character_id', 'c9c00000-0000-0000-0000-000000000001', 'use', jsonb_build_object('feature', p_feature, 'max', p_max))))
$$;
create function pg_temp.spent() returns jsonb language sql as $$
  select spent_features from public.character_wear where character_id = 'c9c00000-0000-0000-0000-000000000001'
$$;
create function pg_temp.night(p_key int, p_day int, p_rested uuid[]) returns text language sql as $$
  select public.rest_long('c9000000-0000-0000-0000-000000000001', pg_temp.key(p_key), p_day,
    (select jsonb_agg(jsonb_build_object('id', b.id, 'version', b.version, 'tokens', '[]'::jsonb)) from public.boards b
     where b.campaign_id = 'c9000000-0000-0000-0000-000000000001'),
    (select jsonb_agg(jsonb_build_object('character_id', ch.id, 'updated_at', ch.updated_at)) from public.characters ch
     where ch.id = 'c9c00000-0000-0000-0000-000000000001'),
    '[]', pg_temp.line('long'), p_rested) ->> 'applied'
$$;

select ok(
  not has_function_privilege('authenticated', 'public.character_use_feature(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.character_use_feature(uuid, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.combat_write_sheets(uuid, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.combat_apply(uuid, int, int, uuid, uuid, int, jsonb, jsonb, jsonb, jsonb)', 'execute')
  and not has_table_privilege('authenticated', 'public.character_wear', 'update'),
  'only the server counts a use'
);
select pg_temp.use('second-wind', 2);
select pg_temp.use('second-wind', 2);
select is(pg_temp.spent(), '{"second-wind":2}'::jsonb, 'each use is counted');
select throws_ok($$select pg_temp.use('second-wind', 2)$$, '22023', 'no uses left of that feature', 'and none past the last');
select throws_ok($$select pg_temp.use('Wish!', 2)$$, '22023', 'a use is {feature, max, uses}', 'only of what may be a feature');
select pg_temp.use('action-surge', 1);
select public.rest_break('c9000000-0000-0000-0000-000000000001', pg_temp.key(1), 1, '[]', pg_temp.line('short'), '{"c9c00000-0000-0000-0000-000000000001":{"second-wind":1,"action-surge":2,"rage":1}}');
select is(pg_temp.spent(), '{"second-wind":2,"action-surge":1}'::jsonb, 'a short rest gives nothing to who is not in it');
select public.rest_break('c9000000-0000-0000-0000-000000000001', pg_temp.key(2), 1, '["c9c00000-0000-0000-0000-000000000001"]', pg_temp.line('short'), '{"c9c00000-0000-0000-0000-000000000001":{"second-wind":1,"action-surge":2,"rage":1}}');
select is(pg_temp.spent(), '{"second-wind":1}'::jsonb, 'it gives back the surge and one Second Wind');
select public.rest_break('c9000000-0000-0000-0000-000000000001', pg_temp.key(3), 1, '["c9c00000-0000-0000-0000-000000000001"]', pg_temp.line('short'), '{"c9c00000-0000-0000-0000-000000000001":{"second-wind":1,"action-surge":2,"rage":1}}');
select is(pg_temp.spent(), '{}'::jsonb, 'and the last one in another');
select pg_temp.use('bardic-inspiration', 2);
select public.rest_break('c9000000-0000-0000-0000-000000000001', pg_temp.key(7), 1, '["c9c00000-0000-0000-0000-000000000001"]', pg_temp.line('short'));
select is(pg_temp.spent(), '{"bardic-inspiration":1}'::jsonb, 'a short rest gives back only what it is told');
select pg_temp.night(8, 1, array['c9c00000-0000-0000-0000-000000000001'::uuid]);
select pg_temp.use('second-wind', 2);
select is(pg_temp.night(4, 2, '{}') || pg_temp.spent()::text, 'true{"second-wind": 1}', 'a night without sleep gives nothing back');
select is(pg_temp.night(5, 3, array['c9c00000-0000-0000-0000-000000000001'::uuid]) || pg_temp.spent()::text, 'true{}', 'a long rest, every use');

insert into public.combats (id, campaign_id, board_id, round, turn_position) values
  ('d0000000-0000-0000-0000-000000000001', 'c9000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 1, 1);
insert into public.combatants (combat_id, token_id, position, initiative, controller, action_used, attacks_made, bonus_used) values
  ('d0000000-0000-0000-0000-000000000001', '70000000-0000-0000-0000-000000000001', 1, 10, 'gm', true, 2, true);
select is(
  public.combat_apply('d0000000-0000-0000-0000-000000000001', 1, 1, pg_temp.key(6), 'b0000000-0000-0000-0000-000000000001',
    (select version from public.boards where id = 'b0000000-0000-0000-0000-000000000001'), '[]',
    '[{"character_id":"c9c00000-0000-0000-0000-000000000001","use":{"feature":"action-surge","max":1}}]',
    '[{"token_id":"70000000-0000-0000-0000-000000000001","surged":true}]',
    '[{"actor_kind":"ai_gm","kind":"combat_effect","visibility":"all","body":{"what":"action","action_id":"action-surge","who":{"token_id":"70000000-0000-0000-0000-000000000001","name":"Aldara"}}}]') ->> 'applied',
  'true', 'a surge is written in one step');
select is((select row(action_used, attacks_made, bonus_used, surged)::text from public.combatants), '(f,0,t,t)',
  'and gives back the action with its attacks, not the bonus action');
select is(pg_temp.spent(), '{"action-surge":1}'::jsonb, 'counted on the character');
select is(
  public.combat_apply('d0000000-0000-0000-0000-000000000001', 1, 1, pg_temp.key(9), 'b0000000-0000-0000-0000-000000000001',
    (select version from public.boards where id = 'b0000000-0000-0000-0000-000000000001'), '[]', '[]',
    '[{"token_id":"70000000-0000-0000-0000-000000000001","marks":["sneak-attack"]}]',
    '[{"actor_kind":"ai_gm","kind":"combat_effect","visibility":"all","body":{"what":"action","who":{"token_id":"70000000-0000-0000-0000-000000000001","name":"Aldara"}}}]') ->> 'applied',
  'true', 'a mark is written with the action that leaves it');
select is((select marks::text from public.combatants), '{sneak-attack}', 'and remembered until the next turn');
select throws_ok($$
  select public.combat_apply('d0000000-0000-0000-0000-000000000001', 1, 1, pg_temp.key(10), 'b0000000-0000-0000-0000-000000000001',
    (select version from public.boards where id = 'b0000000-0000-0000-0000-000000000001'), '[]', '[]',
    '[{"token_id":"70000000-0000-0000-0000-000000000001","marks":["Wish!"]}]',
    '[{"actor_kind":"ai_gm","kind":"combat_effect","visibility":"all","body":{"what":"action","who":{"token_id":"70000000-0000-0000-0000-000000000001","name":"Aldara"}}}]')
$$, '22023', 'what is spent is {token_id, moved_feet, dashes, ...}', 'and only a name that may be one');
select public.combat_advance('d0000000-0000-0000-0000-000000000001', 1, 1, 2, 1, '[]');
select is((select row(surged, marks)::text from public.combatants), '(f,{})', 'the next turn may do it all again');

select public.combat_write_sheets('b0000000-0000-0000-0000-000000000001',
  '[{"character_id":"c9c00000-0000-0000-0000-000000000001","use":{"feature":"lay-on-hands","max":100,"uses":60}}]');
select is(pg_temp.spent() -> 'lay-on-hands', '60'::jsonb, 'a pool is spent by as many as are asked for');
select throws_ok($$select public.combat_write_sheets('b0000000-0000-0000-0000-000000000001',
  '[{"character_id":"c9c00000-0000-0000-0000-000000000001","use":{"feature":"lay-on-hands","max":100,"uses":41}}]')$$,
  '22023', 'no uses left of that feature', 'and never past what it holds');
select throws_ok($$select public.combat_write_sheets('b0000000-0000-0000-0000-000000000001',
  '[{"character_id":"c9c00000-0000-0000-0000-000000000001","use":{"feature":"lay-on-hands","max":100,"uses":0}}]')$$,
  '22023', 'a use is {feature, max, uses}', 'nor by none');

select * from finish();
rollback;
