-- The hit points of a character are those of its sheet, which `combat_write_sheets` writes; its token has none of its
-- own, as `board_create` leaves them empty. `combat_write_tokens` wrote the current ones on the token as well, and a
-- row with current hit points and no maximum breaks `tokens_hp_together`, so whatever hurt or healed a character was
-- refused whole. A token with a character now keeps the hit points it had; the rest of the function is as it was.

create or replace function public.combat_write_tokens(p_board uuid, p_tokens jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  e jsonb;
begin
  for e in select x from jsonb_array_elements(p_tokens) x loop
    if jsonb_typeof(e) <> 'object' or e - 'id' - 'hp_current' - 'conditions' - 'exhaustion'
      - 'death_successes' - 'death_failures' - 'stable' <> '{}'::jsonb
    then
      raise exception 'a token change is {id, hp_current, conditions, ...}' using errcode = '22023';
    end if;
    update public.tokens t set
      hp_current = case when e ? 'hp_current' and t.character_id is null
        then (e ->> 'hp_current')::int else t.hp_current end,
      conditions = case when e ? 'conditions'
        then array(select jsonb_array_elements_text(e -> 'conditions')) else t.conditions end,
      exhaustion = case when e ? 'exhaustion' then (e ->> 'exhaustion')::smallint else t.exhaustion end,
      death_successes = case when e ? 'death_successes'
        then (e ->> 'death_successes')::smallint else t.death_successes end,
      death_failures = case when e ? 'death_failures'
        then (e ->> 'death_failures')::smallint else t.death_failures end,
      stable = case when e ? 'stable' then (e ->> 'stable')::boolean else t.stable end
    where t.id = (e ->> 'id')::uuid and t.board_id = p_board;
    if not found then
      raise exception 'no such token' using errcode = 'P0002';
    end if;
  end loop;
end;
$$;
