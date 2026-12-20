-- A character searches on purpose (F5). The roll is a line of the record like any other (`combat_roll`, a check), written
-- by the same functions that write every line of a combat or of the table outside one; what the search made of the zones
-- near the character is written with it, in the same transaction, so the line, what the action spends of the turn, the marks
-- and the door that was found are all written or none is, and asking again with the same key writes nothing twice.
--
-- A search that finds nothing and one that fails write exactly the same: the same line, the same spending, the same version
-- of the board. Only a zone that the character meets the difficulty of for the first time moves the version (the table is told
-- when it is a door, and the browser of the searcher asks again for what it found when the version moves).

-- Keeps what a search made of the zones near a token: each mark only if its score is better than the one kept for that
-- token and zone (one that has no score, a step on a zone that warns, is replaced). With `p_bump` the version of the board
-- moves, unless a door is written with `p_snapshot`, `p_secret` and `p_schema_version` (all three or none), which moves it itself.
create function public.board_keep_search(
  p_board_id uuid,
  p_token_id uuid,
  p_marks jsonb,
  p_bump boolean,
  p_snapshot jsonb,
  p_secret jsonb,
  p_schema_version int,
  p_explored text,
  p_seen uuid[]
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) > 800 then
    raise exception 'the marks are a list of at most 800' using errcode = '22023';
  end if;
  if (p_snapshot is null) <> (p_secret is null) or (p_snapshot is null) <> (p_schema_version is null) then
    raise exception 'a map to write needs its snapshot, its secret and its schema version' using errcode = '22023';
  end if;
  if not exists (select 1 from public.tokens t where t.id = p_token_id and t.board_id = p_board_id) then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc, how)
  select distinct on (k.zone_id) p_board_id, k.zone_id, p_token_id, k.score, k.dc, 'search'
  from jsonb_to_recordset(p_marks) as k(zone_id text, score int, dc int)
  order by k.zone_id, k.score desc
  on conflict (board_id, zone_id, token_id) do update
    set score = excluded.score, dc = excluded.dc, how = 'search', noticed_at = now()
    where m.score is null or excluded.score > m.score;
  if p_snapshot is not null then
    perform public.board_apply_door(
      p_board_id, (select b.version from public.boards b where b.id = p_board_id), p_schema_version,
      p_snapshot, p_secret, p_explored, p_seen
    );
  elsif p_bump then
    update public.boards set version = version + 1 where id = p_board_id;
  end if;
end;
$$;

-- What a search writes, in a combat (`p_combat`, with the turn it was made in and what it spends of it) or outside one:
-- `{applied, reason, board_version}`, where `reason` is what `combat_apply` or `board_apply_effects` says when they write
-- nothing, and nothing of the search is written either then.
create function public.board_search(
  p_campaign uuid,
  p_board uuid,
  p_board_version int,
  p_request_key uuid,
  p_token_id uuid,
  p_events jsonb,
  p_marks jsonb,
  p_bump boolean,
  p_combat uuid default null,
  p_round int default null,
  p_position int default null,
  p_spent jsonb default '[]',
  p_snapshot jsonb default null,
  p_secret jsonb default null,
  p_schema_version int default null,
  p_explored text default null,
  p_seen uuid[] default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  applied jsonb;
begin
  if p_combat is null then
    applied := public.board_apply_effects(p_campaign, p_board, p_board_version, p_request_key, '[]', '[]', p_events);
  else
    applied := public.combat_apply(
      p_combat, p_round, p_position, p_request_key, p_board, p_board_version, '[]', '[]', p_spent, p_events
    );
  end if;
  if not (applied ->> 'applied')::boolean then
    return applied;
  end if;
  perform public.board_keep_search(
    p_board, p_token_id, p_marks, p_bump, p_snapshot, p_secret, p_schema_version, p_explored, p_seen
  );
  return jsonb_build_object(
    'applied', true, 'board_version', (select b.version from public.boards b where b.id = p_board)
  );
end;
$$;

revoke execute on function
  public.board_keep_search(uuid, uuid, jsonb, boolean, jsonb, jsonb, int, text, uuid[])
  from public, anon, authenticated, service_role;
revoke execute on function
  public.board_search(uuid, uuid, int, uuid, uuid, jsonb, jsonb, boolean, uuid, int, int, jsonb, jsonb, jsonb, int, text, uuid[])
  from public, anon, authenticated;
grant execute on function
  public.board_search(uuid, uuid, int, uuid, uuid, jsonb, jsonb, boolean, uuid, int, int, jsonb, jsonb, jsonb, int, text, uuid[])
  to service_role;
