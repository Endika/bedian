begin;
select plan(6);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'gm@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Table', 'srd-5.2', 'campaign'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Other', 'srd-5.2', 'campaign');

create function pg_temp.go(p_campaign text, p_map text) returns jsonb language sql as $$
  select public.board_create_once(p_campaign::uuid, 'Cripta', 3, '{"edges":"EQ==","zones":[],"tokens":[]}',
    '{"edges":"EQ==","zones":[],"tokens":[]}', null, '[]', 'AQ==', p_map::uuid);
$$;
create temp table went as
  select pg_temp.go('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-0000000000a1') as reply;

select ok(not (select reply ? 'reused' from went), 'the first time makes the board');
select is(
  pg_temp.go('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-0000000000a1'),
  (select jsonb_build_object('id', b.id, 'version', b.version, 'reused', true)
     from public.boards b, went where b.id = (went.reply ->> 'id')::uuid),
  'the second time gets the same one, and is told'
);
select ok(
  not pg_temp.go('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-0000000000a2') ? 'reused',
  'another map has a board of its own'
);
select ok(
  not pg_temp.go('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-0000000000a1') ? 'reused',
  'and so has the same map in another campaign'
);
select is((select count(*)::int from public.boards), 3, 'three boards in all');
select ok(
  not has_function_privilege('authenticated', 'public.board_create_once(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and not has_function_privilege('anon', 'public.board_create_once(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute')
    and has_function_privilege('service_role', 'public.board_create_once(uuid, text, int, jsonb, jsonb, uuid, jsonb, text, uuid)', 'execute'),
  'only the service role calls it'
);

select * from finish();
rollback;
