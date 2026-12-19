-- What each character noticed of what the map hides (F5). The zones that hide something live in
-- `board_secrets`, which only the game master reads; what a token made of them as it walked is kept
-- here, one row for each token and zone, with the best score it ever had. Nothing of this is for a
-- browser: no role of the web can read or write the table, it is not published to Realtime, and a
-- player is told only what their own tokens found, by the server.
--
-- A row is written for a zone that was checked, found or not, so the table is where the game master
-- reads "Ana 12 against 15". What failed is never put in the record of the table: it would show in
-- the numbering of the lines and in the live notice.

create table public.board_secret_marks (
  board_id uuid not null references public.boards (id) on delete cascade,
  zone_id text not null check (char_length(zone_id) between 1 and 64),
  token_id uuid not null references public.tokens (id) on delete cascade,
  score int not null check (score between -100 and 100),
  dc int not null check (dc between 1 and 30),
  found boolean generated always as (score >= dc) stored,
  how text not null default 'passive' check (how in ('passive', 'search', 'gm')),
  noticed_at timestamptz not null default now(),
  primary key (board_id, zone_id, token_id)
);

-- What is deleted with a token.
create index board_secret_marks_token_idx on public.board_secret_marks (token_id);

alter table public.board_secret_marks enable row level security;
revoke all on public.board_secret_marks from public, anon, authenticated;

-- The most marks one move may carry. A move must never fail because of what it noticed, so the limit
-- is one that no map can reach: the zones of a map live in `board_secrets.data`, which is held to 65536
-- bytes of text, and the smallest zone that `packMap` writes ({"id": "a", "kind": "trap", "name": "a",
-- "dc": 1, "skillId": null, "cells": [0]} and the ", " before it) takes 82 of them, so a map holds at
-- most 799 zones and a walk checks each zone once. 800 is never reached; more is not a walk but a
-- request written by hand.
--
-- Moves a token and writes what it noticed on the way, in one transaction. `p_marks` is
-- [{zone_id, score, dc}]: a mark is kept only if its score is better than the one stored for that token
-- and zone. The locks are taken in the order of the combat functions: the record and the turn of the
-- campaign first, then (in a combat) the combat, then the board. The move itself is that of
-- `board_apply_move`, with or without a combat, so a move that is refused raises and writes nothing,
-- and the version of the board, the notices and the record move as they do for any move.
create function public.board_move_noticing(
  p_board_id uuid,
  p_token_id uuid,
  p_x int,
  p_y int,
  p_version int,
  p_explored text,
  p_seen uuid[],
  p_marks jsonb,
  p_combat uuid default null,
  p_round int default null,
  p_position int default null,
  p_feet int default null
)
returns int
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
  new_version int;
begin
  if jsonb_typeof(p_marks) is distinct from 'array' or jsonb_array_length(p_marks) > 800 then
    raise exception 'the marks are a list of at most 800' using errcode = '22023';
  end if;
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  if p_combat is null then
    new_version := public.board_apply_move(p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen);
  else
    new_version := public.board_apply_move(
      p_board_id, p_token_id, p_x, p_y, p_version, p_explored, p_seen, p_combat, p_round, p_position, p_feet
    );
  end if;
  insert into public.board_secret_marks as m (board_id, zone_id, token_id, score, dc)
  select distinct on (k.zone_id) p_board_id, k.zone_id, p_token_id, k.score, k.dc
  from jsonb_to_recordset(p_marks) as k(zone_id text, score int, dc int)
  order by k.zone_id, k.score desc
  on conflict (board_id, zone_id, token_id) do update
    set score = excluded.score, dc = excluded.dc, noticed_at = now()
    where excluded.score > m.score;
  return new_version;
end;
$$;

revoke execute on function
  public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int)
  from public, anon, authenticated;
grant execute on function
  public.board_move_noticing(uuid, uuid, int, int, int, text, uuid[], jsonb, uuid, int, int, int)
  to service_role;
