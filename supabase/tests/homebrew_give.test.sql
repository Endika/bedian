begin;
select plan(8);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'erin@example.com');

-- alice runs the table where dan plays with d1; erin runs another one. d2 is dan's and plays nowhere.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign'),
  ('e0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'Erin''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Kaela"}'),
  ('d0000000-0000-0000-0000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Bren"}');
delete from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001';
insert into public.campaign_seats (id, campaign_id, position, controller, user_id) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, 'player', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('50000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', true);

select ok(
  not has_function_privilege('authenticated', 'public.homebrew_give(uuid, uuid, uuid, jsonb, text)', 'execute')
  and not has_function_privilege('anon', 'public.homebrew_give(uuid, uuid, uuid, jsonb, text)', 'execute'),
  'only the server gives without being asked who it is'
);
select ok(has_function_privilege('service_role', 'public.homebrew_give(uuid, uuid, uuid, jsonb, text)', 'execute'), 'and it may');

set local role service_role;
select lives_ok($$ select public.homebrew_give('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', '{"id":"h1"}', 'uno') $$, 'the server gives an item');
select results_eq(
  $$ select id::text, item ->> 'id' from public.homebrew_grants $$,
  $$ values ('f0000000-0000-0000-0000-000000000001', 'h1') $$,
  'under the id it was given'
);
reset role;
select results_eq(
  $$ select item_id, content, verdict from public.homebrew_rulings $$,
  $$ values ('h1', 'uno', 'accepted') $$,
  'and it is accepted at the table'
);

delete from public.homebrew_grants;
select public.homebrew_give('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', '{"id":"h1"}', 'uno');
select is_empty($$ select 1 from public.homebrew_grants $$, 'one that was taken is not given again when the call is repeated');
select throws_ok(
  $$ select public.homebrew_give('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000002', '{"id":"h2"}', 'uno') $$,
  '22023', null, 'a character that does not play there is given nothing'
);
do $$ begin
  for n in 1..20 loop
    perform public.homebrew_give('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', gen_random_uuid(), jsonb_build_object('id', 'g' || n), 'x');
  end loop;
end $$;
select throws_ok($$ select public.homebrew_give('a0000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000003', '{"id":"h3"}', 'uno') $$, '54000', null, 'and nobody has more than twenty to take');

select * from finish();
rollback;
