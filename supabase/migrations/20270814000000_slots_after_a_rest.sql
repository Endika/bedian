-- The spell slots a character spent are on its sheet, in `spentSlots`, by the level of the slot and `pact` for those of
-- Pact Magic. A rest gives them back in the same write that makes it.

-- `rest_apply`, and then every slot of the characters that slept.
create function public.rest_long(
  p_campaign uuid, p_request_key uuid, p_day int, p_boards jsonb, p_sheets jsonb, p_wear jsonb, p_event jsonb,
  p_rested uuid[]
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  done jsonb := public.rest_apply(p_campaign, p_request_key, p_day, p_boards, p_sheets, p_wear, p_event);
begin
  if (done ->> 'applied')::boolean then
    update public.characters ch set data = ch.data - 'spentSlots'
    where ch.id = any (p_rested) and ch.data ? 'spentSlots'
      and ch.id in (select (s ->> 'character_id')::uuid from jsonb_array_elements(p_sheets) s);
  end if;
  return done;
end;
$$;

-- `rest_short`, and then the slots of Pact Magic of the characters that rested.
create function public.rest_break(
  p_campaign uuid, p_request_key uuid, p_day int, p_window jsonb, p_event jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  done jsonb := public.rest_short(p_campaign, p_request_key, p_day, p_window, p_event);
begin
  if (done ->> 'applied')::boolean then
    update public.characters ch set data = case
      when (ch.data -> 'spentSlots') - 'pact' = '{}'::jsonb then ch.data - 'spentSlots'
      else ch.data #- '{spentSlots,pact}' end
    where ch.data -> 'spentSlots' ? 'pact'
      and ch.id in (select e::uuid from jsonb_array_elements_text(p_window) e);
  end if;
  return done;
end;
$$;

revoke execute on function public.rest_long(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb, uuid[]),
  public.rest_break(uuid, uuid, int, jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.rest_long(uuid, uuid, int, jsonb, jsonb, jsonb, jsonb, uuid[]),
  public.rest_break(uuid, uuid, int, jsonb, jsonb) to service_role;
