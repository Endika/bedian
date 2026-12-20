begin;
select plan(14);

-- A press of the button walks the townsfolk although the answer of the turn was walked for already, and
-- clears nothing when the walk is refused.
alter table public.game_events disable trigger turn_open_on_action;

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a0000000-0000-0000-0000-0000000000f8', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Mesa', 'srd-5.2', 'campaign');
insert into public.boards (id, campaign_id, map_snapshot, schema_version) values
  ('0a000000-0000-0000-0000-0000000000f8', 'a0000000-0000-0000-0000-0000000000f8', '{"edges":"EQ==","zones":[],"tokens":[]}', 1);
insert into public.board_secrets (board_id, data) values ('0a000000-0000-0000-0000-0000000000f8', '{}');
insert into public.tokens (id, board_id, side, x, y, size, visible_to_party, hidden, ambient_script) values
  ('f8a00000-0000-0000-0000-000000000001', '0a000000-0000-0000-0000-0000000000f8', 'ambient', 5, 5, 1, true, false, 'guardia');

create function pg_temp.version_of() returns int language sql as $$
  select version from public.boards where id = '0a000000-0000-0000-0000-0000000000f8'
$$;
create function pg_temp.x_of() returns int language sql as $$
  select x from public.tokens where id = 'f8a00000-0000-0000-0000-000000000001'
$$;
create function pg_temp.walk(p_to int, p_again boolean) returns int language plpgsql as $$
declare
  moves text := format('[{"id":"f8a00000-0000-0000-0000-000000000001","x":%s,"y":5}]', p_to);
begin
  if p_again then
    return public.board_apply_walks_again('0a000000-0000-0000-0000-0000000000f8', pg_temp.version_of(), moves::jsonb, '[]', 'AQ==', '{}');
  end if;
  return public.board_apply_walks('0a000000-0000-0000-0000-0000000000f8', pg_temp.version_of(), moves::jsonb, '[]', 'AQ==', '{}');
end;
$$;

select is(has_function_privilege('authenticated', 'public.board_apply_walks_again(uuid, int, jsonb, jsonb, text, uuid[])', 'execute'), false, 'a signed-in person cannot press it');
select is(has_function_privilege('anon', 'public.board_apply_walks_again(uuid, int, jsonb, jsonb, text, uuid[])', 'execute'), false, 'nor can anyone who is not');
select is(has_function_privilege('service_role', 'public.board_apply_walks_again(uuid, int, jsonb, jsonb, text, uuid[])', 'execute'), true, 'the server can');

select is((public.turn_state_lock('a0000000-0000-0000-0000-0000000000f8')).answered_seq, 0::bigint, 'the turn of the table starts unanswered');
update public.turn_states set answered_seq = 5 where campaign_id = 'a0000000-0000-0000-0000-0000000000f8';
select pg_temp.walk(6, false);
select is(pg_temp.x_of(), 6, 'the walk of the round moves them');
select is((select ambient_seq from public.board_secrets where board_id = '0a000000-0000-0000-0000-0000000000f8'), 5::bigint, 'and the round is marked');

select pg_temp.walk(7, false);
select is(pg_temp.x_of(), 6, 'a second walk in the same round moves nobody');

select set_config('bedian.before', pg_temp.version_of()::text, true);
select is(pg_temp.walk(7, true), current_setting('bedian.before')::int + 1, 'the button walks them again, one version higher');
select is(pg_temp.x_of(), 7, 'and they moved');
select is((select ambient_seq from public.board_secrets where board_id = '0a000000-0000-0000-0000-0000000000f8'), 5::bigint, 'the round stays marked, so the step of the turn does not walk them as well');

select pg_temp.walk(8, false);
select is(pg_temp.x_of(), 7, 'the step of the same round moves nobody after the button');

select throws_ok(
  format($$ select public.board_apply_walks_again('0a000000-0000-0000-0000-0000000000f8', %s, '[]', '[]', 'AQ==', '{}') $$, pg_temp.version_of() - 1),
  '40001', 'the board has changed', 'a version the board has left is refused'
);
select is((select ambient_seq from public.board_secrets where board_id = '0a000000-0000-0000-0000-0000000000f8'), 5::bigint, 'and keeps the mark it had');
select throws_ok(
  $$ select public.board_apply_walks_again('00000000-0000-0000-0000-0000000000f8', 1, '[]', '[]', 'AQ==', '{}') $$,
  'P0002', 'no such board', 'a board that is not there is not found'
);

select * from finish();
rollback;
