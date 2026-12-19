-- The lines that open a combat ("¡Combate!", the first round, the first turn) name the combat, and they go
-- into the record in the same transaction that begins it, so the server has to know its id before the
-- database makes one. `combat_begin` takes it, and the server derives it from the key of the request: asking
-- again for a combat that is already on under that id is the same request, not a second combat.
drop function public.combat_begin(uuid, uuid, jsonb, jsonb, uuid);

create function public.combat_begin(
  p_campaign uuid,
  p_board uuid,
  p_combatants jsonb,
  p_events jsonb,
  p_started_by uuid default null,
  p_id uuid default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  state public.turn_states;
  id_ uuid;
  first_position int;
begin
  state := public.turn_state_lock(p_campaign);
  if state.campaign_id is null then
    raise exception 'no such campaign' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.combats c where c.campaign_id = p_campaign) then
    raise exception 'combat_running' using errcode = '55000';
  end if;
  if not exists (
    select 1 from public.campaigns c where c.id = p_campaign and c.active_board_id = p_board
  ) then
    raise exception 'not_active_board' using errcode = '22023';
  end if;
  insert into public.combats (id, campaign_id, board_id, turn_position, started_by)
  values (coalesce(p_id, gen_random_uuid()), p_campaign, p_board, 1, p_started_by)
  returning id into id_;
  perform public.combat_set_combatants(id_, p_combatants);
  select min(k.position) into first_position from public.combatants k where k.combat_id = id_;
  update public.combats set turn_position = first_position where id = id_;
  update public.turn_states set combat_id = id_ where campaign_id = p_campaign;
  perform public.combat_append_events(p_campaign, p_events, null);
  if state.lease_id is null then
    perform public.combat_enter_turn(id_);
  end if;
  return id_;
end;
$$;

revoke execute on function public.combat_begin(uuid, uuid, jsonb, jsonb, uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.combat_begin(uuid, uuid, jsonb, jsonb, uuid, uuid) to service_role;
