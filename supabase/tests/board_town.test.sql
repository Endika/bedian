begin;
select plan(8);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'eve@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');
insert into public.boards (id, campaign_id, name, schema_version, map_snapshot) values
  ('b0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'Mercado', 1, '{"edges":"EQ==","zones":[],"tokens":[]}');
-- a is in sight, b is not and c is hidden; d lives in the place and is not on the board.
insert into public.tokens (id, board_id, side, size, label, x, y, ambient_script, visible_to_party, hidden) values
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'ambient', 1, 'A', 1, 1, 'vecino-a', true, false),
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'ambient', 1, 'B', 2, 1, 'vecino-b', false, false),
  (gen_random_uuid(), 'b0000000-0000-0000-0000-000000000001', 'ambient', 1, 'C', 3, 1, 'vecino-c', true, true);
insert into public.place_townsfolk (campaign_id, place_id, data) values
  ('a0000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '{
    "people": [
      {"id": "vecino-a", "name": "A", "portrait": "gente-nina", "profile": "secreto", "lines": ["Hola"]},
      {"id": "vecino-b", "name": "B", "portrait": null, "profile": "secreto", "lines": []},
      {"id": "vecino-c", "name": "C", "portrait": null, "profile": "secreto", "lines": []},
      {"id": "vecino-d", "name": "D", "portrait": null, "profile": "secreto", "lines": []}
    ],
    "talks": [
      [{"who": "vecino-a", "text": "uno"}, {"who": "vecino-b", "text": "dos"}],
      [{"who": "vecino-a", "text": "tres"}, {"who": "vecino-c", "text": "cuatro"}],
      [{"who": "vecino-a", "text": "cinco"}, {"text": "nadie"}],
      [{"who": "vecino-a", "text": "seis"}, {"who": "vecino-a", "text": "siete"}]
    ]}');

create function pg_temp.play_as(p_user uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.heard() returns jsonb language sql as $$
  select public.board_town('b0000000-0000-0000-0000-000000000001');
$$;

select pg_temp.play_as('dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(pg_temp.heard() -> 'people', '[{"id": "vecino-a", "portrait": "gente-nina", "lines": ["Hola"]}]'::jsonb, 'a player is told the face and the lines of who they see, and no profile');
select is(jsonb_path_query_array(pg_temp.heard(), '$.talks[*][*].text'), '["seis", "siete"]'::jsonb, 'and only the talks where they see everybody');

select pg_temp.play_as('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
select is(jsonb_path_query_array(pg_temp.heard(), '$.people[*].id'), '["vecino-a", "vecino-b"]'::jsonb, 'the gm is told of all but who is hidden');
select is(jsonb_path_query_array(pg_temp.heard(), '$.talks[*][*].text'), '["uno", "dos", "seis", "siete"]'::jsonb, 'and hears them talk');

select pg_temp.play_as('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee');
select throws_ok($$ select pg_temp.heard() $$, '42501', null, 'a stranger is told nothing');
select throws_ok($$ select public.board_town(gen_random_uuid()) $$, '42501', null, 'nor is anybody of a board that is not there');
select throws_ok($$ select public.board_town(null) $$, '42501', null, 'or of none');

reset role;
delete from public.tokens;
delete from public.place_townsfolk;
select pg_temp.play_as('dddddddd-dddd-dddd-dddd-dddddddddddd');
select is(pg_temp.heard(), '{"people": [], "talks": []}'::jsonb, 'a board with nobody is quiet');

select * from finish();
rollback;
