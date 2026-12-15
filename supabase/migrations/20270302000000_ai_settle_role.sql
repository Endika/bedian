-- A reservation is made before anyone knows who the call is for: it starts as a `tool` call and
-- settling it names the role it was made under (`gm`, `companion` or `tool`).
drop function public.ai_settle(uuid, uuid, text, int, int, int, int, bigint, int);

create function public.ai_settle(
  p_id uuid,
  p_user uuid,
  p_model text,
  p_input_tokens int,
  p_output_tokens int,
  p_cache_read_tokens int,
  p_cache_write_tokens int,
  p_cost_microusd bigint,
  p_duration_ms int,
  p_role text default 'tool'
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.ai_calls
  set role = p_role,
      model = p_model,
      input_tokens = p_input_tokens,
      output_tokens = p_output_tokens,
      cache_read_tokens = p_cache_read_tokens,
      cache_write_tokens = p_cache_write_tokens,
      cost_microusd = p_cost_microusd,
      duration_ms = p_duration_ms,
      estimated = false
  where id = p_id and user_id = p_user and estimated;
  return found;
end;
$$;

revoke execute on function public.ai_settle(uuid, uuid, text, int, int, int, int, bigint, int, text) from public, anon, authenticated;
grant execute on function public.ai_settle(uuid, uuid, text, int, int, int, int, bigint, int, text) to service_role;
