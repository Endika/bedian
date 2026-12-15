-- A call to a model can be reserved before it is made: a row with the estimated cost, marked
-- `estimated`, that counts toward the caps at once and is settled with the real usage afterwards.
-- A call that fails or times out keeps the estimate, because the money may well have been spent.
alter table public.ai_calls add column estimated boolean not null default false;

-- Checks the daily cap of the person and the monthly cap of everybody, and reserves `p_estimate`
-- micro-USD in the same transaction. One advisory lock serializes the reservations, so many requests
-- at once cannot each see room that the others are about to take: the monthly cap is shared by all, so
-- the lock is shared too. The day and the month are UTC, and being exactly at a cap is allowed.
-- Returns {"id": ...} for the row reserved, or {"refused": "daily" | "monthly"}.
create function public.ai_reserve(
  p_user uuid,
  p_campaign uuid,
  p_estimate bigint,
  p_daily_cap bigint,
  p_monthly_cap bigint
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_day timestamp := date_trunc('day', now() at time zone 'utc');
  v_month timestamp := date_trunc('month', now() at time zone 'utc');
  v_id uuid;
begin
  if p_estimate < 0 or p_daily_cap < 0 or p_monthly_cap < 0 then
    raise exception 'the estimate and the caps must not be negative' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended('public.ai_calls.reserve', 0));

  if p_estimate + (
    select coalesce(sum(c.cost_microusd), 0)
    from public.ai_calls c
    where c.user_id = p_user
      and c.created_at >= v_day at time zone 'utc'
      and c.created_at < (v_day + interval '1 day') at time zone 'utc'
  ) > p_daily_cap then
    return jsonb_build_object('refused', 'daily');
  end if;

  if p_estimate + (
    select coalesce(sum(c.cost_microusd), 0)
    from public.ai_calls c
    where c.created_at >= v_month at time zone 'utc'
      and c.created_at < (v_month + interval '1 month') at time zone 'utc'
  ) > p_monthly_cap then
    return jsonb_build_object('refused', 'monthly');
  end if;

  insert into public.ai_calls (
    user_id, campaign_id, role, model, input_tokens, output_tokens, cost_microusd, duration_ms, estimated
  ) values (
    p_user, p_campaign, 'tool', 'estimate', 0, 0, p_estimate, 0, true
  ) returning id into v_id;
  return jsonb_build_object('id', v_id);
end;
$$;

-- Replaces the estimate of a reservation of this person with what the call really used. It does
-- nothing, and says false, for a row that is not an open reservation of theirs.
create function public.ai_settle(
  p_id uuid,
  p_user uuid,
  p_model text,
  p_input_tokens int,
  p_output_tokens int,
  p_cache_read_tokens int,
  p_cache_write_tokens int,
  p_cost_microusd bigint,
  p_duration_ms int
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  update public.ai_calls
  set model = p_model,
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

revoke execute on function public.ai_reserve(uuid, uuid, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.ai_reserve(uuid, uuid, bigint, bigint, bigint) to service_role;
revoke execute on function public.ai_settle(uuid, uuid, text, int, int, int, int, bigint, int) from public, anon, authenticated;
grant execute on function public.ai_settle(uuid, uuid, text, int, int, int, int, bigint, int) to service_role;
