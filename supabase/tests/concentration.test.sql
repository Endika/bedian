begin;
select plan(12);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'srd-5.2', 1, '{"name":"Kaela"}');
delete from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001';
insert into public.campaign_seats (id, campaign_id, position, controller, user_id) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, 'player', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('50000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', true);

create function pg_temp.cast_(p_key int, p_extra jsonb) returns text language sql as $$
  select public.character_award(
    'a0000000-0000-0000-0000-000000000001', ('f0000000-0000-0000-0000-' || lpad(p_key::text, 12, '0'))::uuid,
    jsonb_build_object(
      'character_id', ch.id, 'updated_at', ch.updated_at, 'coins', '{}'::jsonb,
      'equipment', '[]'::jsonb, 'keepsakes', '[]'::jsonb, 'spent_slots', '{}'::jsonb
    ) || p_extra,
    '{"who":["Kaela"],"of":"spell","what":"Telaraña","amount":2}'
  ) from public.characters ch where ch.id = 'd0000000-0000-0000-0000-000000000001';
$$;
create function pg_temp.tested(p_key int, p_kept boolean) returns void language sql as $$
  select public.concentration_tested(
    'a0000000-0000-0000-0000-000000000001', ('e0000000-0000-0000-0000-' || lpad(p_key::text, 12, '0'))::uuid,
    'd0000000-0000-0000-0000-000000000001', p_kept,
    '[{"actor_kind":"ai_gm","actor_user_id":null,"actor_seat_id":null,"kind":"award","visibility":"all",
       "body":{"who":["Kaela"],"of":"coins","what":"po","amount":1}},
      {"actor_kind":"ai_gm","actor_user_id":null,"actor_seat_id":null,"kind":"award","visibility":"all",
       "body":{"who":["Kaela"],"of":"coins","what":"po","amount":2}}]'
  );
$$;
create function pg_temp.held() returns text language sql as $$
  select coalesce((select spell_id || level from public.character_concentration where character_id = 'd0000000-0000-0000-0000-000000000001'), 'none');
$$;
create function pg_temp.lines() returns bigint language sql as $$
  select count(*) from public.game_events where campaign_id = 'a0000000-0000-0000-0000-000000000001' and body ->> 'of' = 'coins';
$$;

select ok(
  not has_table_privilege('authenticated', 'public.character_concentration', 'select')
  and not has_table_privilege('anon', 'public.character_concentration', 'select')
  and has_table_privilege('service_role', 'public.character_concentration', 'select, delete'),
  'only the server sees what a character concentrates on'
);
select ok(
  not has_function_privilege('authenticated', 'public.concentration_tested(uuid, uuid, uuid, boolean, jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.concentration_tested(uuid, uuid, uuid, boolean, jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.concentration_tested(uuid, uuid, uuid, boolean, jsonb)', 'execute'),
  'and only the server puts it to the test'
);
select is(pg_temp.cast_(1, '{"concentration":{"spell_id":"web","level":2}}') || pg_temp.held(), 'writtenweb2', 'a spell is kept up with its level');
select is(pg_temp.cast_(2, '{}') || pg_temp.held(), 'writtenweb2', 'another that needs no concentration leaves it');
select is(
  pg_temp.cast_(3, '{"concentration":{"spell_id":"wall-of-fire","level":5}}') || pg_temp.held(), 'writtenwall-of-fire5',
  'and one that does takes its place'
);
select pg_temp.tested(1, true);
select is(pg_temp.held() || pg_temp.lines(), 'wall-of-fire52', 'a save that keeps it writes its lines');
select pg_temp.tested(1, false);
select is(pg_temp.held() || pg_temp.lines(), 'wall-of-fire52', 'and is not made again under the same key');
select pg_temp.tested(2, false);
select is(pg_temp.held() || pg_temp.lines(), 'none4', 'one that fails ends the spell');
select throws_ok($$ select pg_temp.tested(3, null) $$, '22023', null, 'a test says how it came out');
select throws_ok(
  $$ select pg_temp.cast_(4, '{"concentration":{"spell_id":"Web!","level":2}}') $$, '23514', null, 'a spell is a plain word'
);
select is(
  pg_temp.cast_(5, '{"concentration":{"spell_id":"guidance","level":0}}') || pg_temp.held(), 'writtenguidance0', 'a cantrip is kept up too'
);
select throws_ok(
  $$ select pg_temp.cast_(6, '{"concentration":{"spell_id":"web","level":10}}') $$, '23514', null, 'and no spell goes over level 9'
);
select * from finish();
rollback;
