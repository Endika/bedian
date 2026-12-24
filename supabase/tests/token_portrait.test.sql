begin;
select plan(6);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign');

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Taberna', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null,
  '[{"id":"11111111-1111-4111-8111-111111111111","side":"neutral","x":1,"y":1,"size":1,"category":"medium",
     "label":"Odila","speed_feet":30,"visible_to_party":true,"hidden":false,"portrait":"gente-tabernera"}]',
  'AQ=='
)->>'id')::uuid as board_id;

select is(
  (select portrait from public.tokens where id = '11111111-1111-4111-8111-111111111111'),
  'gente-tabernera',
  'a board made with somebody with a face keeps it'
);

select lives_ok(
  $$select public.board_apply_place_many(
      (select board_id from made),
      (select version from public.boards where id = (select board_id from made)),
      '[{"id":"22222222-2222-4222-8222-222222222222","side":"neutral","x":2,"y":2,"size":1,"category":"medium",
         "label":"Pip","speed_feet":30,"hidden":false,"portrait":"gente-nino"},
        {"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":3,"size":1,"category":"medium",
         "label":"Orco","speed_feet":30,"hidden":false}]',
      'AQ==', '{}')$$,
  'tokens with and without a face are placed together'
);
select results_eq(
  $$select label, portrait from public.tokens
     where board_id = (select board_id from made) order by label$$,
  $$values ('Odila', 'gente-tabernera'), ('Orco', null), ('Pip', 'gente-nino')$$,
  'each keeps the face it was given'
);

select throws_ok(
  $$update public.tokens set portrait = '../secret' where label = 'Pip'$$,
  '23514', null,
  'a portrait is the name of a file and nothing more'
);

select ok(
  not has_column_privilege('authenticated', 'public.tokens', 'portrait', 'select'),
  'nobody at the table reads the face under a disguise from the table'
);
select ok(
  not has_column_privilege('anon', 'public.tokens', 'portrait', 'select'),
  'nor does anybody from outside'
);

select * from finish();
rollback;
