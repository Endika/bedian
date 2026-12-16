begin;
select plan(13);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player'),
  ('a0000000-0000-0000-0000-000000000001', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'player');

create function public.tmp_paint(target uuid) returns int
language plpgsql as $$
declare changed int;
begin
  update public.profiles set die_color = 'teal' where id = target;
  get diagnostics changed = row_count;
  return changed;
end;
$$;
grant execute on function public.tmp_paint(uuid) to authenticated;

select is(
  (select die_color from public.profiles where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'),
  null,
  'a new profile has the default dice'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select lives_ok(
  $$ update public.profiles set die_color = 'crimson' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  'A chooses a colour for their own dice'
);
select throws_ok(
  $$ update public.profiles set die_color = 'chartreuse' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$,
  '23514',
  null,
  'a colour outside the palette is refused'
);
select is(public.tmp_paint('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'), 0, 'A cannot change the colour of B');

reset role;
update public.profiles set die_color = 'azure' where id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
update public.profiles set die_color = 'onyx' where id = 'dddddddd-dddd-dddd-dddd-dddddddddddd';

set local role authenticated;
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select jsonb_object_agg(user_id, die_color) from public.table_die_colors('a0000000-0000-0000-0000-000000000001')),
  '{"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa": "crimson", "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb": "azure"}'::jsonb,
  'the gm, who may have no seat, reads the colours of the table, the gm own one included'
);

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';

select is(
  (select count(*)::int from public.table_die_colors('a0000000-0000-0000-0000-000000000001')),
  2,
  'a player reads the same colours'
);
select is(
  (select count(*)::int from public.table_die_colors('a0000000-0000-0000-0000-000000000001')
    where user_id = 'cccccccc-cccc-cccc-cccc-cccccccccccc'),
  0,
  'a member who chose none is not listed'
);

set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';

select is(
  (select count(*)::int from public.table_die_colors('a0000000-0000-0000-0000-000000000001')),
  0,
  'an outsider gets nothing, though their own colour is set'
);
select is(
  (select count(*)::int from public.table_die_colors(gen_random_uuid())),
  0,
  'a table that does not exist gives nothing'
);

reset role;
set local role anon;

select throws_ok(
  $$ select * from public.table_die_colors('a0000000-0000-0000-0000-000000000001') $$,
  '42501',
  null,
  'anon cannot call it'
);

reset role;

select ok(
  has_function_privilege('authenticated', 'public.table_die_colors(uuid)', 'execute'),
  'authenticated may call it'
);
select ok(
  not has_function_privilege('public', 'public.table_die_colors(uuid)', 'execute'),
  'public may not'
);
select is(
  (select count(*)::int from information_schema.columns
    where table_schema = 'public' and table_name = 'rolls' and column_name = 'die_color'),
  0,
  'the rolls table gains no column: the clients read its rows strictly'
);

select * from finish();
rollback;
