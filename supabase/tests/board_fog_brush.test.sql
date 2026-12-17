begin;
select plan(15);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');

-- A 3 by 3 board: one byte of memory per two bytes of base64.
create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Sala', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[]', 'AQ=='
)->>'id')::uuid as board_id;

create function public.tmp_version() returns int language sql as $$
  select version from public.boards where id = (select board_id from made)
$$;
create function public.tmp_fog() returns text language sql as $$
  select explored from public.fog where board_id = (select board_id from made) and group_key = 'party'
$$;

select is(public.tmp_fog(), 'AQ==', 'the board starts with the memory it was made with');

create temp table before_stroke on commit drop as select public.tmp_version() as version;
create temp table stroke_answer on commit drop as
select public.board_apply_fog((select board_id from made), (select version from before_stroke), 'Ag==') as version;

select is(
  (select version from stroke_answer),
  (select version + 1 from before_stroke),
  'a stroke answers the old version plus one'
);
select is(public.tmp_version(), (select version + 1 from before_stroke), 'and the board is at that version');
select is(public.tmp_fog(), 'Ag==', 'and replaces the memory instead of adding to it, so cells can be forgotten');

select is(
  (select count(*)::int from public.fog where board_id = (select board_id from made)),
  1,
  'with the one row of the party'
);

select lives_ok(
  format($$ select public.board_apply_fog(%L, %s, 'Aw==') $$, (select board_id from made), public.tmp_version()),
  'a memory may grow again'
);
select is(public.tmp_fog(), 'Aw==', 'and is kept as written');

select throws_ok(
  format($$ select public.board_apply_fog(%L, %s, 'AA==') $$, (select board_id from made), public.tmp_version() - 1),
  '40001',
  null,
  'a version other than the board''s is refused'
);
select throws_ok(
  $$ select public.board_apply_fog('99999999-9999-4999-8999-999999999999', 1, 'AA==') $$,
  'P0002',
  null,
  'a board that is not there is refused'
);
select is(public.tmp_fog(), 'Aw==', 'and a refused stroke changes nothing');

select ok(
  (select prosecdef from pg_proc where oid = 'public.board_apply_fog(uuid, int, text)'::regprocedure),
  'it runs as its owner'
);
select ok(
  (select 'search_path=""' = any(proconfig) from pg_proc where oid = 'public.board_apply_fog(uuid, int, text)'::regprocedure),
  'with an empty search path'
);
select ok(
  not has_function_privilege('anon', 'public.board_apply_fog(uuid, int, text)', 'execute'),
  'the anonymous role cannot run it'
);
select ok(
  not has_function_privilege('authenticated', 'public.board_apply_fog(uuid, int, text)', 'execute'),
  'nor can a signed-in person'
);
select ok(
  has_function_privilege('service_role', 'public.board_apply_fog(uuid, int, text)', 'execute'),
  'only the service role can'
);

select * from finish();
rollback;
