begin;
select plan(50);

-- What is counted here are the notices of the lines written below; the round that a line may open has its own
-- notice, and its own test (turn_open_on_action.test.sql).
alter table public.game_events disable trigger turn_open_on_action;

-- Realtime sends the whole row of a published table to whoever may read it, so only a slim table of
-- notices is published: no map, no text, no secret ever travels through it.

-- The notice of a board waits for the end of the transaction, so it goes out once with the final version.
select ok(
  (select tgdeferrable and tginitdeferred from pg_trigger
    where tgname = 'table_notice_board' and tgrelid = 'public.boards'::regclass),
  'the notice of a board is written at commit'
);

-- Here every notice is asked for at once.
set constraints all immediate;

select is(
  (select array_agg(tablename::text order by tablename) from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'),
  array['table_notices'],
  'the only table published is the one of notices'
);
select is(
  (select array_agg(column_name::text order by ordinal_position) from information_schema.columns
    where table_schema = 'public' and table_name = 'table_notices'),
  array['id', 'campaign_id', 'kind', 'subject', 'version'],
  'a notice says where, what kind and which version, and has an opaque key'
);
select col_is_pk('public', 'table_notices', 'id', 'the key says nothing: a delete is broadcast with only that');
select col_is_unique('public', 'table_notices', array['campaign_id', 'kind', 'subject'], 'and a thing has one notice');
select ok((select relrowsecurity from pg_class where oid = 'public.table_notices'::regclass), 'it has row level security on');
select is(
  (select array_agg(privilege_type::text order by privilege_type) from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'table_notices' and grantee = 'authenticated'),
  array['SELECT'],
  'authenticated can only select'
);
select is(
  (select count(*)::int from information_schema.role_table_grants
    where table_schema = 'public' and table_name = 'table_notices' and grantee in ('anon', 'public')),
  0,
  'anon holds no grant'
);
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'table\_notice%'),
  13,
  'a function writes the notices and twelve triggers call it'
);
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'table\_notice%'
      and p.prosecdef and p.proconfig = array['search_path=""']),
  13,
  'all of them run as the owner with an empty search path'
);
select is(
  (select count(*)::int from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'table\_notice%'
      and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute'))),
  0,
  'nobody but the triggers can run any of them'
);
select is(
  (select count(*)::int from pg_trigger where tgname like 'table\_notice%' and not tgisinternal),
  12,
  'twelve triggers keep the notices'
);
select is(
  (select count(*)::int from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public'
      and tablename in ('boards', 'campaigns', 'rolls', 'campaign_seats', 'seat_characters', 'table_narrations',
        'board_secrets', 'token_secrets', 'roll_secrets', 'tokens', 'fog', 'gm_proposals', 'characters', 'game_sessions')),
  0,
  'no table of the game, and no secret one, is published'
);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'dan@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Alice''s table', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player')
  on conflict do nothing;

create function pg_temp.notice(p_kind text, p_subject uuid default 'a0000000-0000-0000-0000-000000000001')
returns bigint language sql as $$
  select version from public.table_notices
   where campaign_id = 'a0000000-0000-0000-0000-000000000001' and kind = p_kind and subject = p_subject
$$;
-- What a new transaction would start with: nothing told yet.
create function pg_temp.next_transaction() returns void language sql as $$
  select set_config('bedian.noticed.' || key, '', true) from (values
    ('board_0a000000000000000000000000000001'), ('board_0a000000000000000000000000000002'),
    ('boards_a0000000000000000000000000000001'), ('rolls_a0000000000000000000000000000001'),
    ('seats_a0000000000000000000000000000001'), ('narrations_a0000000000000000000000000000001'),
    ('events_a0000000000000000000000000000001')
  ) as keys (key)
$$;
create function pg_temp.board_version(p_board uuid) returns bigint language sql as $$
  select version::bigint from public.boards where id = p_board
$$;

insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1),
  ('0a000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
select is(pg_temp.notice('board', '0a000000-0000-0000-0000-000000000001'), 1::bigint, 'a new board says it is at version 1');
select is(pg_temp.notice('boards'), null, 'and says nothing of the list of boards');

select pg_temp.next_transaction();
insert into public.tokens (id, board_id, side, x, y, size) values
  ('11111111-1111-4111-8111-111111111111', '0a000000-0000-0000-0000-000000000001', 'party', 1, 1, 1);
select is(
  pg_temp.notice('board', '0a000000-0000-0000-0000-000000000001'),
  pg_temp.board_version('0a000000-0000-0000-0000-000000000001'),
  'a token that is placed moves the version of its board, and the notice follows it'
);
select pg_temp.next_transaction();
update public.tokens set x = 2 where id = '11111111-1111-4111-8111-111111111111';
select is(
  pg_temp.notice('board', '0a000000-0000-0000-0000-000000000001'),
  pg_temp.board_version('0a000000-0000-0000-0000-000000000001'),
  'a token that moves does too'
);
select pg_temp.next_transaction();
update public.boards set map_snapshot = '{"edges":"AQ==","zones":[],"tokens":[]}' where id = '0a000000-0000-0000-0000-000000000001';
select is(
  pg_temp.notice('board', '0a000000-0000-0000-0000-000000000001'),
  pg_temp.board_version('0a000000-0000-0000-0000-000000000001'),
  'a change of the map does too'
);

select pg_temp.next_transaction();
create temp table placed as
  select public.board_apply_place_many('0a000000-0000-0000-0000-000000000002', version,
    '[{"id":"22222222-2222-4222-8222-222222222222","side":"foe","x":1,"y":1,"size":1,"category":"medium","label":"A","speed_feet":30,"hidden":false},
      {"id":"33333333-3333-4333-8333-333333333333","side":"foe","x":2,"y":1,"size":1,"category":"medium","label":"B","speed_feet":30,"hidden":false},
      {"id":"44444444-4444-4444-8444-444444444444","side":"foe","x":3,"y":1,"size":1,"category":"medium","label":"C","speed_feet":30,"hidden":false}]',
    'AQ==', '{}') as answered
  from public.boards where id = '0a000000-0000-0000-0000-000000000002';
select is(
  pg_temp.notice('board', '0a000000-0000-0000-0000-000000000002'),
  (select answered::bigint from placed),
  'three tokens placed at once leave the notice at the version the function answers'
);
select is(
  pg_temp.notice('board', '0a000000-0000-0000-0000-000000000002'),
  pg_temp.board_version('0a000000-0000-0000-0000-000000000002'),
  'which is the version stored'
);

-- A notice is told once for each transaction, and a later one cannot take the version back.
select pg_temp.next_transaction();
update public.boards set map_snapshot = '{"edges":"Ag==","zones":[],"tokens":[]}' where id = '0a000000-0000-0000-0000-000000000001';
update public.boards set map_snapshot = '{"edges":"Aw==","zones":[],"tokens":[]}' where id = '0a000000-0000-0000-0000-000000000001';
select is(
  pg_temp.notice('board', '0a000000-0000-0000-0000-000000000001'),
  pg_temp.board_version('0a000000-0000-0000-0000-000000000001') - 1,
  'a board changed twice in one transaction is told once'
);

update public.campaigns set active_board_id = '0a000000-0000-0000-0000-000000000001' where id = 'a0000000-0000-0000-0000-000000000001';
select is(pg_temp.notice('boards'), 1::bigint, 'the gm making a board the active one changes the list');
select pg_temp.next_transaction();
update public.campaigns set title = 'Other' where id = 'a0000000-0000-0000-0000-000000000001';
select is(pg_temp.notice('boards'), 1::bigint, 'a campaign that changes in any other way says nothing');

insert into public.campaign_seats (id, campaign_id, controller, user_id, position) values
  ('5e000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'player', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 1),
  ('5e000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 'ai', null, 2);
select is(pg_temp.notice('seats'), 1::bigint, 'seats that are taken are a notice, told once');
select pg_temp.next_transaction();
insert into public.characters (id, owner_id, profile_id, schema_version, data) values
  ('c1000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'srd-5.2', 1, '{"name":"Bran"}');
insert into public.seat_characters (seat_id, character_id, principal) values
  ('5e000000-0000-0000-0000-000000000001', 'c1000000-0000-0000-0000-000000000001', true);
select is(pg_temp.notice('seats'), 2::bigint, 'a character cast in the seat is one too, found through its seat');
select pg_temp.next_transaction();
delete from public.seat_characters where seat_id = '5e000000-0000-0000-0000-000000000001';
select is(pg_temp.notice('seats'), 3::bigint, 'and so is one taken away');
select pg_temp.next_transaction();
delete from public.campaign_seats where id = '5e000000-0000-0000-0000-000000000002';
select is(pg_temp.notice('seats'), 4::bigint, 'and a seat that is deleted');

select pg_temp.next_transaction();
insert into public.rolls (campaign_id, actor_id, spec, outcome, total, anim_seed, request_key) values
  ('a0000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '1d20',
   '{"dice":[],"total":7,"success":null,"hit":null}', 7, 123, gen_random_uuid());
select is(pg_temp.notice('rolls'), 1::bigint, 'a roll is a notice');
select pg_temp.next_transaction();
insert into public.rolls (id, campaign_id, actor_id, spec, visibility, commitment, anim_seed, request_key) values
  ('70000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '1d20',
   'gm', public.roll_commitment('70000000-0000-0000-0000-000000000001', '1d20', '{"total":9,"success":null}', repeat('b', 64)), 124, gen_random_uuid());
select is(pg_temp.notice('rolls'), 2::bigint, 'a sealed roll is one');
insert into public.roll_secrets (roll_id, outcome, outcome_text, total, success, salt) values
  ('70000000-0000-0000-0000-000000000001', '{"total":9,"success":null}', '{"total":9,"success":null}', 9, null, repeat('b', 64));
select pg_temp.next_transaction();
update public.rolls set outcome = '{"total":9,"success":null}', total = 9, success = null, salt = repeat('b', 64)
  where id = '70000000-0000-0000-0000-000000000001';
select is(pg_temp.notice('rolls'), 3::bigint, 'and so is its reveal, which is an update');

select pg_temp.next_transaction();
insert into public.table_narrations (campaign_id, blocks, edited) values
  ('a0000000-0000-0000-0000-000000000001', '[{"kind":"narration","text":"Llueve."}]', false);
select is(pg_temp.notice('narrations'), 1::bigint, 'a narration is a notice');

select pg_temp.next_transaction();
select public.append_game_event('a0000000-0000-0000-0000-000000000001', 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null,
  'message', 'all', null, '{"style":"speech","text":"Hola"}', null);
select is(pg_temp.notice('events'), 1::bigint, 'a new line of the record is a notice');
select pg_temp.next_transaction();
select public.append_game_event('a0000000-0000-0000-0000-000000000001', 'person', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', null,
  'message', 'gm', null, '{"style":"ooc","text":"Solo el máster"}', null);
select is(pg_temp.notice('events'), 2::bigint, 'and so is one only the gm may read, which says nothing of what it holds');

select is(
  (select count(*)::int from public.table_notices where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  7,
  'one row for each thing that can change, however many changes there were'
);
select ok(
  (select max(pg_column_size(n.*)) from public.table_notices n where campaign_id = 'a0000000-0000-0000-0000-000000000001') < 128,
  'a notice is a few bytes long, never a map or a text'
);

set local role authenticated;
set local request.jwt.claims = '{"sub":"dddddddd-dddd-dddd-dddd-dddddddddddd","role":"authenticated"}';
select is((select count(*)::int from public.table_notices), 0, 'a person outside the table hears nothing');

set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';
select is((select count(*)::int from public.table_notices where kind <> 'board'), 5, 'a player hears the list, the seats, the rolls, the narrations and the record');
select results_eq(
  $$ select subject from public.table_notices where kind = 'board' $$,
  $$ values ('0a000000-0000-0000-0000-000000000001'::uuid) $$,
  'and only the board the table is on, not the one the gm is still preparing'
);
select throws_ok(
  $$ insert into public.table_notices (campaign_id, kind, subject, version) values ('a0000000-0000-0000-0000-000000000001', 'rolls', 'a0000000-0000-0000-0000-000000000001', 9) $$,
  '42501', null, 'nobody writes a notice directly'
);
select throws_ok(
  $$ update public.table_notices set version = 99 $$, '42501', null, 'nobody rewrites one either'
);

set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';
select is((select count(*)::int from public.table_notices where kind = 'board'), 2, 'the gm hears of every board');
select is((select count(*)::int from public.table_notices), 7, 'and of everything else');
select throws_ok(
  $$ delete from public.table_notices $$, '42501', null, 'the gm cannot delete them either'
);

reset role;
select pg_temp.next_transaction();
delete from public.boards where id = '0a000000-0000-0000-0000-000000000002';
select is(
  (select count(*)::int from public.table_notices where kind = 'board' and subject = '0a000000-0000-0000-0000-000000000002'),
  0,
  'a board that is deleted takes its notice with it'
);
select is(pg_temp.notice('boards'), 2::bigint, 'and the list of boards changes');
select is(
  (select count(*)::int from public.table_notices where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  6,
  'so there are no notices of boards that are gone'
);

select pg_temp.next_transaction();
select lives_ok(
  $$ delete from public.boards where id = '0a000000-0000-0000-0000-000000000001' $$,
  'the active board can be deleted'
);
select is(
  (select count(*)::int from public.table_notices where kind = 'board' and campaign_id = 'a0000000-0000-0000-0000-000000000001'), 0, 'with its notice'
);

select lives_ok(
  $$ delete from public.campaigns where id = 'a0000000-0000-0000-0000-000000000001' $$,
  'a table can be deleted with all that it had'
);
select is(
  (select count(*)::int from public.table_notices where campaign_id = 'a0000000-0000-0000-0000-000000000001'),
  0,
  'and its notices go with it'
);

select * from finish();
rollback;
