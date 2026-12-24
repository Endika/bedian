begin;
select plan(5);

insert into auth.users (id, email) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'alice@example.com');
insert into public.campaigns (id, owner_id, title, profile_id, kind, gm_mode) values
  ('c9000000-0000-0000-0000-000000000001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'Sin mapa', 'srd-5.2', 'campaign', 'ia');

select lives_ok(
  $$ select public.append_game_event('c9000000-0000-0000-0000-000000000001', 'ai_gm', null, null, 'map_wanted', 'gm', null,
    '{"place_id":"f0000000-0000-4000-8000-000000000001"}', null) $$,
  'the story asks for the map of a place'
);
select is(
  (select visibility || ' ' || (body ->> 'place_id') from public.game_events where kind = 'map_wanted'),
  'gm f0000000-0000-4000-8000-000000000001', 'and the game master reads which'
);
select ok(
  not public.game_event_body_ok('map_wanted', '{"place_id":"cripta"}')
  and not public.game_event_body_ok('map_wanted', '{}')
  and not public.game_event_body_ok('map_wanted',
    '{"place_id":"f0000000-0000-4000-8000-000000000001","name":"La cripta"}'),
  'the line says only the id of the place'
);

select ok(
  public.game_event_body_ok('map_wanted', '{"place_id":"f0000000-0000-4000-8000-000000000001",
    "companion_ids":["f0000000-0000-4000-8000-000000000002"]}'),
  'and who of the story goes along'
);
select ok(
  not public.game_event_body_ok('map_wanted', '{"place_id":"f0000000-0000-4000-8000-000000000001","companion_ids":[]}')
  and not public.game_event_body_ok('map_wanted',
    '{"place_id":"f0000000-0000-4000-8000-000000000001","companion_ids":["Marta"]}')
  and not public.game_event_body_ok('map_wanted',
    '{"place_id":"f0000000-0000-4000-8000-000000000001","companion_ids":"Marta"}')
  and not public.game_event_body_ok('map_wanted',
    (select jsonb_build_object('place_id', 'f0000000-0000-4000-8000-000000000001',
      'companion_ids', jsonb_agg('f0000000-0000-4000-8000-000000000002'::text)) from generate_series(1, 51))),
  'told by their tokens, and never too many'
);

select * from finish();
rollback;
