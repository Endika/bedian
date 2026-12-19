begin;
select plan(37);

insert into auth.users (id, email) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'bob@example.com'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'carol@example.com');

-- Alice runs the table, Bob plays in it and Carol is outside it.
insert into public.campaigns (id, owner_id, title, profile_id, kind) values
  ('a8000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'La mesa', 'srd-5.2', 'campaign'),
  ('a8000000-0000-0000-0000-000000000002', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Otra mesa', 'srd-5.2', 'campaign');
insert into public.campaign_members (campaign_id, user_id, role) values
  ('a8000000-0000-0000-0000-000000000001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'player');

create function pg_temp.as_user(p_user text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
end;
$$;
-- The settings as the web sends them, with only the mode changing from one call to the next.
create function pg_temp.settings(p_campaign uuid, p_mode text, p_play text default 'normal') returns jsonb language sql as $$
  select public.set_campaign_settings(p_campaign, p_play, p_mode, array[]::text[], array[]::text[], false)
$$;
create function pg_temp.lines(p_campaign uuid) returns jsonb language sql as $$
  select coalesce(jsonb_agg(body order by seq), '[]'::jsonb) from public.game_events
  where campaign_id = p_campaign and kind = 'gm_mode'
$$;
create temp table got (n int, r jsonb);
grant all on got to public;

-- The kind.
select ok(public.game_event_body_ok('gm_mode', '{"mode":"ia"}'), 'the line of the AI is a kind of the record');
select ok(public.game_event_body_ok('gm_mode', '{"mode":"copiloto"}'), 'and of the co-pilot');
select ok(public.game_event_body_ok('gm_mode', '{"mode":"humano"}'), 'and of a person');
select ok(not public.game_event_body_ok('gm_mode', '{"mode":"robot"}'), 'nothing else is a mode');
select ok(not public.game_event_body_ok('gm_mode', '{"mode":1}'), 'a mode is text');
select ok(not public.game_event_body_ok('gm_mode', '{}'), 'it has one');
select ok(not public.game_event_body_ok('gm_mode', '{"mode":"ia","by":"x"}'), 'and carries nothing else');
select ok(public.game_event_body_ok('message', '{"style":"ooc","text":"hola"}'), 'the kinds that were there still are');
select ok(public.game_event_body_ok('session', '{"step":"start","number":1}'), 'the line of a session too');
select ok(public.game_event_body_ok('combat', '{"combat_id":"a7000000-0000-0000-0000-0000000000f1","step":"start","round":1}'),
  'the kinds of the combat too');
select ok(not public.game_event_body_ok('invented', '{"mode":"ia"}'), 'and a kind nobody knows is still refused');
select throws_ok(
  $$select public.append_game_event('a8000000-0000-0000-0000-000000000001', 'person', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', null,
    'gm_mode', 'all', null, '{"mode":"robot"}', null)$$,
  '23514', null, 'the record refuses a line with a mode that is not one'
);

-- Changing the mode writes the line, in the same transaction.
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
set local role authenticated;
select is(pg_temp.lines('a8000000-0000-0000-0000-000000000001'), '[]'::jsonb, 'a new table has no line of the mode: it is run by the AI from the start');
select lives_ok($$select pg_temp.settings('a8000000-0000-0000-0000-000000000001', 'humano')$$, 'the game master changes the mode to a person');
reset role;
select is(pg_temp.lines('a8000000-0000-0000-0000-000000000001'), '[{"mode":"humano"}]'::jsonb, 'and the record says so');
select is(
  (select row(actor_kind, actor_user_id, visibility, audience_user_id)::text from public.game_events
    where campaign_id = 'a8000000-0000-0000-0000-000000000001' and kind = 'gm_mode'),
  '(person,aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa,all,)',
  'for everyone, by the person who changed it'
);
select is(
  (select gm_mode from public.campaigns where id = 'a8000000-0000-0000-0000-000000000001'), 'humano',
  'and the mode is the one that was asked'
);

-- Saving the settings with the mode it already has writes nothing.
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
set local role authenticated;
select lives_ok($$select pg_temp.settings('a8000000-0000-0000-0000-000000000001', 'humano', 'heroe')$$, 'settings saved with the same mode');
reset role;
select is(pg_temp.lines('a8000000-0000-0000-0000-000000000001'), '[{"mode":"humano"}]'::jsonb, 'leave the record as it was');
select is(
  (select play_mode from public.campaigns where id = 'a8000000-0000-0000-0000-000000000001'), 'heroe',
  'though they were saved'
);

-- Each change is a line, in the order it was made.
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
set local role authenticated;
select pg_temp.settings('a8000000-0000-0000-0000-000000000001', 'copiloto');
select pg_temp.settings('a8000000-0000-0000-0000-000000000001', 'ia');
reset role;
select is(
  pg_temp.lines('a8000000-0000-0000-0000-000000000001'),
  '[{"mode":"humano"},{"mode":"copiloto"},{"mode":"ia"}]'::jsonb,
  'from a person to the co-pilot and to the AI'
);
select is(
  (select array_agg(seq order by seq) from public.game_events where campaign_id = 'a8000000-0000-0000-0000-000000000001'),
  array[1, 2, 3]::bigint[],
  'with no gaps in the record'
);
select is(pg_temp.lines('a8000000-0000-0000-0000-000000000002'), '[]'::jsonb, 'another table has none of them');

-- Who may.
select pg_temp.as_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
set local role authenticated;
select throws_ok(
  $$select pg_temp.settings('a8000000-0000-0000-0000-000000000001', 'humano')$$,
  '42501', 'only the gm of a table changes its settings', 'a player cannot change the mode'
);
select pg_temp.as_user('cccccccc-cccc-cccc-cccc-cccccccccccc');
select throws_ok(
  $$select pg_temp.settings('a8000000-0000-0000-0000-000000000001', 'humano')$$,
  '42501', 'only the gm of a table changes its settings', 'nor a person outside the table'
);
reset role;
select is((select count(*)::int from public.game_events where campaign_id = 'a8000000-0000-0000-0000-000000000001'), 3, 'and a refused call writes no line');
select is((select gm_mode from public.campaigns where id = 'a8000000-0000-0000-0000-000000000001'), 'ia', 'nor changes the mode');

-- A mode the table refuses leaves no line behind.
select pg_temp.as_user('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa');
set local role authenticated;
select throws_ok(
  $$select pg_temp.settings('a8000000-0000-0000-0000-000000000001', 'robot')$$,
  '23514', null, 'a mode that is not one is refused'
);
reset role;
select is((select count(*)::int from public.game_events where campaign_id = 'a8000000-0000-0000-0000-000000000001'), 3, 'and writes no line');

-- Who reads it.
select pg_temp.as_user('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb');
set local role authenticated;
select is(
  (select count(*)::int from public.game_events where campaign_id = 'a8000000-0000-0000-0000-000000000001' and kind = 'gm_mode'),
  3, 'a player reads the lines of the mode'
);
select pg_temp.as_user('cccccccc-cccc-cccc-cccc-cccccccccccc');
select is(
  (select count(*)::int from public.game_events where campaign_id = 'a8000000-0000-0000-0000-000000000001' and kind = 'gm_mode'),
  0, 'and a person outside the table reads none'
);
reset role;

-- The setter is where it was.
select is(
  (select pg_get_function_identity_arguments(p.oid) from pg_proc p
    where p.proname = 'set_campaign_settings' and p.pronamespace = 'public'::regnamespace),
  'p_campaign uuid, p_play_mode text, p_gm_mode text, p_lines text[], p_veils text[], p_romance boolean, p_distance_unit text, p_reply_length text, p_bar_colors text[]',
  'there is one setter, with the arguments it had'
);
select ok(has_function_privilege('authenticated', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'a signed-in person can still call it');
select ok(not has_function_privilege('anon', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'anon cannot');
select ok(not has_function_privilege('public', 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])', 'execute'), 'nor does anyone by default');
select ok(
  (select prosecdef from pg_proc where oid = 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])'::regprocedure),
  'it still runs as its owner'
);
select is(
  (select proconfig from pg_proc where oid = 'public.set_campaign_settings(uuid, text, text, text[], text[], boolean, text, text, text[])'::regprocedure),
  array['search_path=""'],
  'with an empty search path'
);

select * from finish();
rollback;
