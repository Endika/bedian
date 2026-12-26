begin;
select plan(12);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Kaela"}');
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Posada', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, character_id, conditions) values
  ('70000000-0000-0000-0000-000000000001', 'b0000000-0000-0000-0000-000000000001', 'party', 1, 'Kaela', 1, 1,
   'd0000000-0000-0000-0000-000000000001', '{prone}'),
  ('70000000-0000-0000-0000-000000000002', 'b0000000-0000-0000-0000-000000000001', 'foe', 1, 'Ogro', 2, 2, null, '{prone,concentrating}');

create function pg_temp.shown(p int) returns text language sql as $$
  select array_to_string(conditions, ',') from public.tokens where id = ('70000000-0000-0000-0000-00000000000' || p)::uuid;
$$;
create function pg_temp.held() returns text language sql as $$
  select coalesce((select spell_id || level from public.character_concentration where character_id = 'd0000000-0000-0000-0000-000000000001'), 'none');
$$;
create function pg_temp.hold(p_spell text) returns void language sql as $$
  insert into public.character_concentration (character_id, spell_id, level)
  values ('d0000000-0000-0000-0000-000000000001', p_spell, 2)
  on conflict (character_id) do update set spell_id = excluded.spell_id;
$$;
create function pg_temp.saved(p_key int, p_token int, p_kept boolean) returns void language sql as $$
  select public.concentration_saved(
    'a0000000-0000-0000-0000-000000000001', ('e0000000-0000-0000-0000-' || lpad(p_key::text, 12, '0'))::uuid,
    ('70000000-0000-0000-0000-00000000000' || p_token)::uuid, p_kept,
    '[{"actor_kind":"ai_gm","actor_user_id":null,"actor_seat_id":null,"kind":"award","visibility":"all",
       "body":{"who":["Kaela"],"of":"coins","what":"po","amount":1}}]'
  );
$$;
create function pg_temp.lines() returns bigint language sql as $$
  select count(*) from public.game_events where campaign_id = 'a0000000-0000-0000-0000-000000000001' and body ->> 'of' = 'coins';
$$;

select ok(
  not has_function_privilege('authenticated', 'public.concentration_saved(uuid, uuid, uuid, boolean, jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.concentration_drop(uuid)', 'execute')
  and not has_function_privilege('anon', 'public.concentration_drop(uuid)', 'execute')
  and has_function_privilege('service_role', 'public.concentration_saved(uuid, uuid, uuid, boolean, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.concentration_drop(uuid)', 'execute'),
  'only the server saves and drops a concentration'
);
select pg_temp.hold('web');
select is(pg_temp.shown(1), 'prone,concentrating', 'a spell that is kept up marks the token of its caster');
select pg_temp.hold('fly');
select is(pg_temp.shown(1), 'prone,concentrating', 'and another in its place marks it no more than once');
delete from public.character_concentration;
select is(pg_temp.shown(1) || '/' || pg_temp.shown(2), 'prone/prone,concentrating', 'the mark goes with the spell, from nobody else');
select pg_temp.hold('web');
update public.tokens set conditions = '{concentrating}' where id = '70000000-0000-0000-0000-000000000001';
select is(pg_temp.held(), 'web2', 'another condition that ends leaves the spell');
update public.tokens set conditions = '{}' where id = '70000000-0000-0000-0000-000000000001';
select is(pg_temp.held(), 'none', 'and the spell goes when the mark is taken off');
select pg_temp.hold('web');
select pg_temp.saved(1, 1, true);
select is(pg_temp.held() || pg_temp.lines(), 'web21', 'a save that keeps it writes its lines');
select pg_temp.saved(1, 1, false);
select is(pg_temp.held() || pg_temp.lines(), 'web21', 'and is not made again under the same key');
select pg_temp.saved(2, 1, false);
select is(pg_temp.held() || pg_temp.lines() || pg_temp.shown(1), 'none2', 'one that fails ends the spell and the mark');
select pg_temp.saved(3, 2, false);
select is(pg_temp.shown(2), 'prone', 'and the mark of a creature with no sheet');
select throws_ok($$ select pg_temp.saved(4, 1, null) $$, '22023', null, 'a save says how it came out');
select ok(
  public.token_conditions_valid(array(select 'c' || n from generate_series(1, 16) n))
  and not public.token_conditions_valid(array(select 'c' || n from generate_series(1, 17) n)),
  'a token carries sixteen conditions at most'
);
select * from finish();
rollback;
