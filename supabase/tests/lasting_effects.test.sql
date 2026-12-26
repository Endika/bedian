begin;
select plan(9);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Kaela"}');
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Posada', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, character_id, conditions) values
  ('70000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'party', 1, 'Kaela', 1, 1,
   'd0000000-0000-0000-0000-000000000001', '{}'),
  ('70000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'foe', 1, 'Ogro', 2, 2, null, '{prone,concentrating}');

create function pg_temp.keep(p int, p_name text) returns boolean language sql as $$
  select public.lasting_effect_keep(('70000000-0000-0000-0000-00000000000' || p)::uuid, jsonb_build_object('name', p_name));
$$;
create function pg_temp.kept() returns text language sql as $$
  select coalesce(string_agg(effect ->> 'name', ',' order by token_id), 'none') from public.lasting_effects;
$$;
create function pg_temp.hold(p_spell text) returns void language sql as $$
  insert into public.character_concentration (character_id, spell_id, level)
  values ('d0000000-0000-0000-0000-000000000001', p_spell, 2)
  on conflict (character_id) do update set spell_id = excluded.spell_id;
$$;

select ok(
  not has_table_privilege('authenticated', 'public.lasting_effects', 'select')
  and not has_table_privilege('anon', 'public.lasting_effects', 'select')
  and has_table_privilege('service_role', 'public.lasting_effects', 'select')
  and not has_function_privilege('authenticated', 'public.lasting_effect_keep(uuid, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.lasting_effect_keep(uuid, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.lasting_effect_keep(uuid, jsonb)', 'execute'),
  'only the server reads and writes what a spell goes on doing'
);
select is(pg_temp.keep(1, 'Red')::text || pg_temp.kept(), 'falsenone', 'nothing is kept for whoever concentrates on nothing');
select pg_temp.hold('web');
select is(pg_temp.keep(1, 'Red')::text || pg_temp.keep(2, 'Nube') || pg_temp.kept(), 'truetrueRed,Nube', 'one is kept for each caster');
select pg_temp.keep(1, 'Red movida');
select is(pg_temp.kept(), 'Red movida,Nube', 'and another takes the place of the one before');
update public.tokens set conditions = conditions || '{poisoned}';
update public.tokens set conditions = array_remove(conditions, 'prone'), x = x + 1;
select is(pg_temp.kept(), 'Red movida,Nube', 'other conditions and a walk leave it');
select pg_temp.hold('web');
select is(pg_temp.kept(), 'Nube', 'casting another in its place ends it, even the same spell again');
select pg_temp.keep(1, 'Red');
delete from public.character_concentration;
select is(pg_temp.kept(), 'Nube', 'it ends with the concentration of a character');
update public.tokens set conditions = '{}' where id = '70000000-0000-0000-0000-000000000002';
select is(pg_temp.kept(), 'none', 'and with the mark of a creature');
select pg_temp.hold('web');
select pg_temp.keep(1, 'Red');
delete from public.tokens;
select is(pg_temp.kept(), 'none', 'and with its token');

select * from finish();
rollback;
