-- The game master deletes one of the boards of their table. What hangs from the board goes with it (its tokens, fog,
-- secrets, proposals and the combat on it, whose end gives the table back to the players, `combats_released`); the
-- active board of the campaign becomes null and the notices tell every screen. The record, the sheets and the map
-- it was copied from stay. It takes the lock of the record and the row of `turn_states` first, as every function of
-- a combat does, so a turn that is being applied and this delete never wait for each other the other way round.
-- Someone who is not the game master of its campaign is told, as for a board that is not there, `P0002`.
create function public.board_delete(p_board_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  campaign uuid;
begin
  select b.campaign_id into campaign from public.boards b where b.id = p_board_id;
  if campaign is null or not public.is_campaign_gm(campaign) then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
  perform public.turn_state_lock(campaign);
  delete from public.boards b where b.id = p_board_id;
  if not found then
    raise exception 'no such board' using errcode = 'P0002';
  end if;
end;
$$;

revoke execute on function public.board_delete(uuid) from public, anon;
grant execute on function public.board_delete(uuid) to authenticated;

-- From 20270619000000: a board that is no longer there (deleted after the server read it) is `stale`, as one
-- that moved is, so the server reads again and finds none; only a board of another campaign is still an error.
create or replace function public.board_apply_effects(
  p_campaign uuid,
  p_board uuid,
  p_board_version int,
  p_request_key uuid,
  p_tokens jsonb,
  p_sheets jsonb,
  p_events jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states := public.turn_state_lock(p_campaign);
  tokens_ jsonb := coalesce(p_tokens, '[]'::jsonb);
  sheets jsonb := coalesce(p_sheets, '[]'::jsonb);
  board_version int;
begin
  if p_request_key is null or jsonb_typeof(coalesce(p_events, '[]'::jsonb)) <> 'array'
    or jsonb_array_length(coalesce(p_events, '[]'::jsonb)) = 0
    or jsonb_typeof(tokens_) <> 'array' or jsonb_typeof(sheets) <> 'array'
  then
    raise exception 'an effect has a key, lists and at least one line' using errcode = '22023';
  end if;
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    return jsonb_build_object('applied', false, 'reason', 'combat_running');
  end if;
  if exists (
    select 1 from public.game_events g where g.campaign_id = p_campaign and g.request_key = p_request_key
  ) then
    return jsonb_build_object('applied', false, 'reason', 'replayed');
  end if;
  select b.version into board_version from public.boards b
  where b.id = p_board and b.campaign_id = p_campaign for update;
  if board_version is null then
    if not exists (select 1 from public.boards b where b.id = p_board) then
      return jsonb_build_object('applied', false, 'reason', 'stale');
    end if;
    raise exception 'that is not a board of this campaign' using errcode = '22023';
  end if;
  if board_version <> p_board_version then
    return jsonb_build_object('applied', false, 'reason', 'stale');
  end if;
  perform public.combat_write_tokens(p_board, tokens_);
  perform public.combat_write_sheets(p_board, sheets);
  if jsonb_array_length(tokens_) > 0 then
    update public.boards set version = p_board_version + 1 where id = p_board and version <> p_board_version + 1;
    board_version := p_board_version + 1;
  end if;
  perform public.combat_append_events(p_campaign, p_events, p_request_key);
  return jsonb_build_object('applied', true, 'board_version', board_version);
end;
$$;
