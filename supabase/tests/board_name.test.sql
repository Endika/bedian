begin;
select plan(30);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';

select has_column('public', 'boards', 'name', 'a board has a name');
select col_not_null('public', 'boards', 'name', 'the name is required');
select is(
  (select name from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  'Tablero',
  'a board made without a name is called Tablero'
);

-- Written as the owner of the table, which no grant limits: the checks are what refuse the name.
select lives_ok(
  $$ update public.boards set name = 'x' where id = '0a000000-0000-0000-0000-000000000001' $$,
  'one character is a name'
);
select lives_ok(
  $$ update public.boards set name = E'\u00a0Sala' where id = '0a000000-0000-0000-0000-000000000001' $$,
  'other whitespace is kept, as btrim keeps it'
);
select lives_ok(
  $$ update public.boards set name = repeat('ñ', 60) where id = '0a000000-0000-0000-0000-000000000001' $$,
  'sixty characters are a name, counted as characters and not bytes'
);
select throws_ok(
  $$ update public.boards set name = repeat('x', 61) where id = '0a000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'sixty-one characters are too many'
);
select throws_ok(
  $$ update public.boards set name = '' where id = '0a000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'an empty name is refused'
);
select throws_ok(
  $$ update public.boards set name = '   ' where id = '0a000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'a name of spaces is refused'
);
select throws_ok(
  $$ update public.boards set name = ' Sala' where id = '0a000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'a name with spaces around it is refused: it is stored trimmed'
);
select throws_ok(
  $$ update public.boards set name = E'Sala\ndel trono' where id = '0a000000-0000-0000-0000-000000000001' $$,
  '23514',
  null,
  'a control character is refused'
);
select throws_ok(
  $$ update public.boards set name = null where id = '0a000000-0000-0000-0000-000000000001' $$,
  '23502',
  null,
  'a board cannot lose its name'
);

select ok(
  not has_column_privilege('authenticated', 'public.boards', 'name', 'insert')
    and not has_column_privilege('authenticated', 'public.boards', 'name', 'update'),
  'authenticated cannot write the name'
);
select ok(has_column_privilege('authenticated', 'public.boards', 'name', 'select'), 'authenticated reads the name');
select ok(not has_column_privilege('anon', 'public.boards', 'name', 'select'), 'anon does not read it');

create function public.tmp_affected(q text) returns int
language plpgsql as $$
declare n int;
begin
  execute q;
  get diagnostics n = row_count;
  return n;
end;
$$;
grant execute on function public.tmp_affected(text) to authenticated;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}', true);
select throws_ok(
  $$ select public.tmp_affected($q$ update public.boards set name = 'Mío' $q$) $$,
  '42501',
  null,
  'a player cannot change the name'
);
select is(
  (select name from public.boards where id = '0a000000-0000-0000-0000-000000000001'),
  repeat('ñ', 60),
  'a player reads the name of a board of their campaign'
);
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}', true);
select throws_ok(
  $$ select public.tmp_affected($q$ update public.boards set name = 'Mío' $q$) $$,
  '42501',
  null,
  'the game master cannot change it from the browser either'
);
select throws_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-000000000001', 'x', 2, '{}', '{}', null, '[]', '') $$,
  '42501',
  null,
  'a signed-in person cannot call the function that makes boards'
);
reset role;

select ok(
  (select prosecdef and proconfig = array['search_path=""']
     from pg_proc where oid = 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)'::regprocedure),
  'board_create runs as its owner with an empty search path'
);
select ok(
  has_function_privilege('service_role', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and not has_function_privilege('authenticated', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.board_create(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute'),
  'only the service role makes boards'
);

select is(
  (select public.board_create(
    'a0000000-0000-0000-0000-000000000001', 'Sala del trono', 2,
    '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"YA==","zones":[{"id":"z"}],"tokens":[]}',
    '99999999-9999-4999-8999-999999999999', '[]', '')->>'version'),
  '1',
  'a new board is at version 1'
);
select is(
  (select name || '/' || schema_version || '/' || background_asset_id
     from public.boards where name = 'Sala del trono'),
  'Sala del trono/2/99999999-9999-4999-8999-999999999999',
  'it keeps the name, the schema version and the background'
);
select is(
  (select s.data->'zones'->0->>'id' from public.board_secrets s
     join public.boards b on b.id = s.board_id where b.name = 'Sala del trono'),
  'z',
  'the whole map is kept for the game master'
);
select throws_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-000000000001', 'x', 2,
       '{"edges":"YA==","zones":[],"tokens":[]}', '{}', null, '[]', '') $$,
  '23514',
  null,
  'a snapshot with a secret door is refused'
);
select is(
  (select count(*)::int from public.boards where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  2,
  'a refused board leaves nothing behind'
);

select throws_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-0000000000ff', 'x', 2,
       '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', null, '[]', '') $$,
  '23503',
  null,
  'a campaign that is not there is refused'
);
select lives_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-000000000001', 'T' || n, 2,
       '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', null, '[]', '') from generate_series(3, 20) n $$,
  'a campaign takes up to twenty boards'
);
select throws_ok(
  $$ select public.board_create('a0000000-0000-0000-0000-000000000001', 'Sobra', 2,
       '{"edges":"EQ==","zones":[],"tokens":[]}', '{}', null, '[]', '') $$,
  '54000',
  null,
  'the twenty-first board is refused with the code the server reads as a limit'
);
select is(
  (select count(*)::int from public.board_secrets s join public.boards b on b.id = s.board_id
     where b.campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  19,
  'every board made by the function has its secrets'
);

select * from finish();
rollback;
