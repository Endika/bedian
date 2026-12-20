-- How hard it is for the party to notice a token that hides (F5). `tokens.hidden` also means "not yet time for it",
-- so a hidden token with no difficulty is never noticed; with one, a character of the party that walks near it
-- makes a passive check against it as against a zone of the map, and what it made of it is kept in
-- `board_secret_marks`, under the id of the token as the id of the zone. The server alone writes and reads the
-- column: players hold no grant on it, and the `board` function tells them `null` of every token.
alter table public.tokens
  add column notice_dc int,
  add constraint tokens_notice_dc_check check (notice_dc between 1 and 30);

-- Sets the difficulty to notice a token, or takes it away with null, and forgets what the characters made of it
-- until now: a creature that hides again, with another difficulty, is looked for again. Only the server calls
-- this, after it has checked that the person is the game master of the board.
create function public.board_apply_notice_dc(p_board_id uuid, p_version int, p_token_id uuid, p_dc int)
returns int
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.board_lock_at(p_board_id, p_version);
  update public.tokens set notice_dc = p_dc where id = p_token_id and board_id = p_board_id;
  if not found then
    raise exception 'no such token' using errcode = 'P0002';
  end if;
  delete from public.board_secret_marks where board_id = p_board_id and zone_id = p_token_id::text;
  return (select version from public.boards where id = p_board_id);
end;
$$;

revoke execute on function public.board_apply_notice_dc(uuid, int, uuid, int) from public, anon, authenticated;
grant execute on function public.board_apply_notice_dc(uuid, int, uuid, int) to service_role;

-- Where a creature that hides stood when a token noticed it: the cells it covered, which is all a player is told of it
-- and stays the same when the creature moves on. A zone of the map has none, for it does not move.
alter table public.board_secret_marks
  add column cells int[] check (cardinality(cells) between 1 and 16);

-- The functions of 20270720050000 and 20270725000000 that keep marks, which now keep the place with them: a mark is also
-- replaced when the creature is noticed in another place, whatever the score.
create or replace function public.board_keep_marks(p_board_id uuid, p_token_id uuid, p_marks jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) > 800 then
    raise exception 'the marks are a list of at most 800' using errcode = '22023';
  end if;
  insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc, cells)
  select distinct on (k.zone_id) p_board_id, k.zone_id, p_token_id, k.score, k.dc, k.cells
  from jsonb_to_recordset(p_marks) as k(zone_id text, score int, dc int, cells int[])
  order by k.zone_id, k.score desc
  on conflict (board_id, zone_id, token_id) do update
    set score = excluded.score, dc = excluded.dc, cells = excluded.cells, noticed_at = now()
    where excluded.score > m.score or excluded.cells <> m.cells;
end;
$$;

create or replace function public.board_keep_search(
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
  insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc, how, cells)
  select distinct on (k.zone_id) p_board_id, k.zone_id, p_token_id, k.score, k.dc, 'search', k.cells
  from jsonb_to_recordset(p_marks) as k(zone_id text, score int, dc int, cells int[])
  order by k.zone_id, k.score desc
  on conflict (board_id, zone_id, token_id) do update
    set score = excluded.score, dc = excluded.dc, cells = excluded.cells, how = 'search', noticed_at = now()
    where m.score is null or excluded.score > m.score or excluded.cells <> m.cells;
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
