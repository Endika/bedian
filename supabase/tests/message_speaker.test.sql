begin;
select plan(10);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'eve@example.com');

insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa uno', 'srd-5.2', 'campaign'),
  ('a0000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa dos', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player'),
  ('a0000000-0000-0000-0000-000000000001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'player'),
  ('a0000000-0000-0000-0000-000000000002', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'player');

select public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Sala', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd",
     "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Pipo Uno","speed_feet":30,"light":null,
     "visible_to_party":false,"hidden":false},
    {"id":"22222222-2222-4222-8222-222222222222","side":"party","owner_id":"eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee",
     "character_id":null,"x":2,"y":1,"size":1,"category":"medium","label":"Pipo Dos","speed_feet":30,"light":null,
     "visible_to_party":false,"hidden":false},
    {"id":"44444444-4444-4444-8444-444444444444","side":"foe","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd",
     "character_id":null,"x":3,"y":1,"size":1,"category":"medium","label":"Lobo","speed_feet":30,"light":null,
     "visible_to_party":false,"hidden":false}]',
  'AQ=='
);
select public.board_create(
  'a0000000-0000-0000-0000-000000000002', 'Otra', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"party","owner_id":"dddddddd-dddd-dddd-dddd-dddddddddddd",
     "character_id":null,"x":1,"y":1,"size":1,"category":"medium","label":"Pipo Otro","speed_feet":30,"light":null,
     "visible_to_party":false,"hidden":false}]',
  'AQ=='
);

create function pg_temp.say(p_user uuid, p_body jsonb) returns jsonb language sql as $$
  select public.append_game_event('a0000000-0000-0000-0000-000000000001', 'person', p_user, null, 'message', 'all', null, p_body, null);
$$;

select lives_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"Hola"}') $$,
  'a message without a token still goes in');
select lives_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"Hola","token_id":"11111111-1111-4111-8111-111111111111"}') $$,
  'a message with a token the person owns goes in');
select is((select body ->> 'token_id' from public.game_events where body ->> 'text' = 'Hola' and body ? 'token_id'),
  '11111111-1111-4111-8111-111111111111', 'and keeps the token');
select throws_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"x","token_id":"22222222-2222-4222-8222-222222222222"}') $$,
  '42501', null, 'a token of another player is refused');
select throws_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"x","token_id":"33333333-3333-4333-8333-333333333333"}') $$,
  '42501', null, 'a token of another campaign is refused, even if it is theirs');
select throws_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"x","token_id":"44444444-4444-4444-8444-444444444444"}') $$,
  '42501', null, 'a token that is not of the party is refused');
select throws_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"x","token_id":"nope"}') $$,
  '23514', null, 'a token id that is not a UUID is refused');
select throws_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"x","extra":1}') $$,
  '23514', null, 'an unknown key is still refused');
select throws_ok($$ select pg_temp.say('dddddddd-dddd-dddd-dddd-dddddddddddd', '{"style":"speech","text":"x","token_id":7}') $$,
  '23514', null, 'a token id that is not a string is refused');
select lives_ok($$ select pg_temp.say('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '{"style":"speech","text":"Bu","token_id":"22222222-2222-4222-8222-222222222222"}') $$,
  'the game master may name any party token of the table');

select * from finish();
rollback;
