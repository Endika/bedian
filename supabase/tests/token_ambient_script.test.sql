begin;
select plan(9);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Plaza', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[]', 'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;

select is(
  (select is_nullable from information_schema.columns
    where table_schema = 'public' and table_name = 'tokens' and column_name = 'ambient_script'),
  'YES',
  'a token may have no script'
);

select public.board_apply_place_many((select board_id from made), public.tmp_version(),
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"ambient","x":1,"y":1,"size":1,"category":"medium",
     "label":"Guardia del puente","speed_feet":30,"visible_to_party":false,"hidden":false,"ambient_script":"guardia-de-ronda"},
    {"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":2,"y":2,"size":1,"category":"medium",
     "label":"Orco","speed_feet":30,"visible_to_party":false,"hidden":false}]',
  'AQ==', '{}');

select is(
  (select ambient_script from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'guardia-de-ronda',
  'placing keeps the script of a background character'
);
select is(
  (select ambient_script from public.tokens where id = '22222222-2222-4222-8222-222222222222'),
  null,
  'a token placed with no script has none'
);

select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":3,
    "size":1,"category":"medium","label":"Rata","speed_feet":30,"visible_to_party":false,"hidden":false,
    "ambient_script":"guardia-de-ronda"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'only a token of the ambient side may carry a script'
);
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"44444444-4444-4444-8444-444444444444","side":"ambient","x":4,"y":4,
    "size":1,"category":"medium","label":"Eco","speed_feet":30,"visible_to_party":false,"hidden":false,
    "ambient_script":"Guardia de ronda"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version()),
  '23514',
  null,
  'a script is a slug, not free text'
);
select throws_ok(
  format($$ select public.board_apply_place_many(%L, %s, '[{"id":"55555555-5555-4555-8555-555555555555","side":"ambient","x":5,"y":5,
    "size":1,"category":"medium","label":"Eco","speed_feet":30,"visible_to_party":false,"hidden":false,
    "ambient_script":"%s"}]', 'AQ==', '{}') $$,
    (select board_id from made), public.tmp_version(), repeat('a', 61)),
  '23514',
  null,
  'a script of sixty-one characters is refused'
);

select public.board_apply_patch((select board_id from made), '11111111-1111-4111-8111-111111111111',
  'ambient', true, 'Guardia del puente norte', null, public.tmp_version(), 'AQ==', '{}', null, null, '{}', 0);
select is(
  (select ambient_script || '/' || label from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'guardia-de-ronda/Guardia del puente norte',
  'a patch that keeps the ambient side keeps the script'
);

select public.board_apply_patch((select board_id from made), '11111111-1111-4111-8111-111111111111',
  'neutral', true, 'Guardia del puente norte', null, public.tmp_version(), 'AQ==', '{}', null, null, '{}', 0);
select is(
  (select side || '/' || coalesce(ambient_script, 'none') from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'neutral/none',
  'a token that leaves the ambient side leaves its script behind'
);

select ok(
  (select bool_and(prosecdef and proconfig = array['search_path=""'])
     from pg_proc where oid in (
       'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])'::regprocedure,
       'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)'::regprocedure))
  and has_function_privilege('service_role', 'public.board_apply_patch(uuid, uuid, text, boolean, text, uuid, int, text, uuid[], int, int, text[], int)', 'execute')
  and not has_function_privilege('authenticated', 'public.board_apply_place_many(uuid, int, jsonb, text, uuid[])', 'execute'),
  'the rewritten functions keep their empty search path and their grants'
);

select * from finish();
rollback;
