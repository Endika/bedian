-- The map that players can read holds no lights: the lights they may see are worked out by the board
-- function from what the party has explored. Snapshots saved before that still carry all the fixed
-- lights of the map, which gives away rooms nobody has entered.
update public.boards
  set map_snapshot = jsonb_set(map_snapshot, '{lights}', '[]'::jsonb)
  where jsonb_typeof(map_snapshot -> 'lights') = 'array'
    and jsonb_array_length(map_snapshot -> 'lights') > 0;
