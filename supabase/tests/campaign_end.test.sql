begin;
select plan(15);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');

-- alice runs the table where dan plays with d1 and d2; d3 is dan's and plays nowhere.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('d0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Kaela","xp":300,"classes":[{"level":1},{"level":2}]}'),
  ('d0000000-0000-0000-0000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Bren","xp":0,"classes":[{"level":1}]}'),
  ('d0000000-0000-0000-0000-000000000003', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'srd-5.2', 1, '{"name":"Otro","xp":5,"classes":[{"level":1}]}');
delete from public.campaign_seats where campaign_id = 'a0000000-0000-0000-0000-000000000001';
insert into public.campaign_seats (id, campaign_id, position, controller, user_id) values
  ('50000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1, 'player', 'dddddddd-dddd-dddd-dddd-dddddddddddd');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('50000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000001', true),
  ('50000000-0000-0000-0000-000000000001', 'd0000000-0000-0000-0000-000000000002', false);
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Cripta', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
insert into public.tokens (id, board_id, side, size, label, x, y, monster_id, hp_current, hp_max) values
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'foe', 1, 'Lobo', 1, 1, 'wolf', 0, 11),
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'foe', 1, 'Goblin', 2, 1, 'goblin', 3, 7),
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'foe', 1, 'Sombra', 3, 1, null, 0, 7);

create function pg_temp.play_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;

select pg_temp.play_as('dddddddd-dddd-dddd-dddd-dddddddddddd');
select throws_ok($$ select public.campaign_ending('a0000000-0000-0000-0000-000000000001') $$, '42501', null, 'a player is not shown how it would end');
select throws_ok($$ select public.campaign_end('a0000000-0000-0000-0000-000000000001', 100) $$, '42501', null, 'nor may end it');

select pg_temp.play_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(
  public.campaign_ending('a0000000-0000-0000-0000-000000000001'),
  '{"ended":false,"beaten":["wolf"],"party":[{"name":"Bren","level":1},{"name":"Kaela","level":3}]}'::jsonb,
  'the game master is shown the creatures beaten and who gets the experience'
);
reset role;
insert into public.tokens (id, board_id, side, size, label, x, y, monster_id, hp_current, hp_max, conditions) values
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'neutral', 1, 'Gorrak', 4, 1, 'bandit', 9, 11, '{surrendered}'),
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'neutral', 1, 'Mirka', 5, 1, 'commoner', 0, 4, '{}');
select pg_temp.play_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(
  public.campaign_ending('a0000000-0000-0000-0000-000000000001') -> 'beaten',
  '["bandit","wolf"]'::jsonb, 'a foe that surrendered counts once, whatever its side is now, and a fallen neighbour does not'
);
select throws_ok($$ select public.campaign_end('a0000000-0000-0000-0000-000000000001', -1) $$, '22023', null, 'no experience is taken away');
select public.session_start('a0000000-0000-0000-0000-000000000001');
select is(
  public.campaign_end('a0000000-0000-0000-0000-000000000001', 250),
  '{"changed":true,"reason":null,"session":1}'::jsonb, 'it ends with the session that was open'
);
reset role;
select results_eq(
  $$ select data ->> 'name', data ->> 'xp' from public.characters where id::text like 'd0%' order by id $$,
  $$ values ('Kaela', '550'), ('Bren', '250'), ('Otro', '5') $$,
  'and everybody who plays there gets the same'
);
select results_eq(
  $$ select kind, body - 'number' from public.game_events order by seq desc limit 2 $$,
  $$ values ('session', '{"step":"end"}'::jsonb), ('award', '{"who":["Bren","Kaela"],"of":"xp","what":"","amount":250}'::jsonb) $$,
  'which is told before the session closes'
);
select pg_temp.play_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(
  public.campaign_end('a0000000-0000-0000-0000-000000000001', 250),
  '{"changed":false,"reason":"already_ended","session":null}'::jsonb, 'it ends only once'
);
select is(public.campaign_ending('a0000000-0000-0000-0000-000000000001') -> 'ended', 'true'::jsonb, 'and says so');

select public.session_start('a0000000-0000-0000-0000-000000000001');
select is(public.campaign_ending('a0000000-0000-0000-0000-000000000001') -> 'ended', 'false'::jsonb, 'another session opens it again');
select public.session_end('a0000000-0000-0000-0000-000000000001');
select is(
  public.campaign_end('a0000000-0000-0000-0000-000000000001', 0),
  '{"changed":true,"reason":null,"session":null}'::jsonb, 'it may end with no experience and no session'
);
select is((select ended from public.list_my_campaigns()), true, 'and the list of campaigns tells it');
reset role;
select is((select count(*) from public.game_events where kind = 'award'), 1::bigint, 'and then nobody is told of any');
select ok(
  not has_function_privilege('anon', 'public.campaign_end(uuid, int)', 'execute')
  and not has_function_privilege('anon', 'public.campaign_ending(uuid)', 'execute'),
  'nobody ends it without an account'
);

select * from finish();
rollback;
