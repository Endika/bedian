begin;
select plan(2);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign');

create temp table made on commit drop as
select (public.board_create(
  'a0000000-0000-0000-0000-000000000001', 'Cueva', 2,
  '{"edges":"EQ==","zones":[],"tokens":[]}', '{"edges":"EQ==","zones":[],"tokens":[],"lights":[]}', null, '[]', 'AQ=='
)->>'id')::uuid as board_id;

select public.board_apply_place_many(
  (select board_id from made), (select version from public.boards where id = (select board_id from made)),
  '[{"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":3,"y":3,"size":1,"category":"medium",
     "label":"Lobo","speed_feet":30,"visible_to_party":false,"hidden":true,"notice_dc":14},
    {"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":4,"y":4,"size":1,"category":"medium",
     "label":"Rata","speed_feet":30,"visible_to_party":false,"hidden":true}]',
  'AQ==', '{}');

select is(
  (select notice_dc from public.tokens where id = '33333333-3333-4333-8333-333333333333'), 14,
  'a token that is placed with how hard it is to notice keeps it'
);
select is(
  (select notice_dc from public.tokens where id = '44444444-4444-4444-8444-444444444444'), null,
  'and one placed with none has none'
);

select * from finish();
rollback;
