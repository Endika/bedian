-- One row per call to an AI model, for the daily and monthly spend caps. It holds numbers only:
-- never the prompt, the reply or any other text of the table.
create table public.ai_calls (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid references public.campaigns (id) on delete set null,
  role text not null check (role in ('gm', 'companion', 'tool')),
  model text not null check (length(model) between 1 and 100),
  input_tokens int not null check (input_tokens >= 0),
  output_tokens int not null check (output_tokens >= 0),
  cache_read_tokens int not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens int not null default 0 check (cache_write_tokens >= 0),
  -- Integer micro-USD (1 USD = 1 000 000), never a float.
  cost_microusd bigint not null check (cost_microusd >= 0),
  duration_ms int not null check (duration_ms >= 0),
  created_at timestamptz not null default now()
);

-- The daily and monthly sums of a person.
create index ai_calls_user_day_idx on public.ai_calls (user_id, created_at);
-- The monthly sum of everybody.
create index ai_calls_created_idx on public.ai_calls (created_at);

alter table public.ai_calls enable row level security;

-- Only the Edge Function writes, with the service role, which does not go through these grants.
revoke all on public.ai_calls from public, anon, authenticated;
grant select on public.ai_calls to authenticated;

create policy ai_calls_select_own on public.ai_calls
  for select to authenticated
  using (user_id = (select auth.uid()));

-- The spend of a person (or of everybody when `p_user` is null) from `p_from` included to `p_to`
-- excluded, in micro-USD. The server adds it up to decide whether it may call a model.
create function public.ai_spent(p_user uuid, p_from timestamptz, p_to timestamptz)
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(c.cost_microusd), 0)::bigint
  from public.ai_calls c
  where (p_user is null or c.user_id = p_user)
    and c.created_at >= p_from
    and c.created_at < p_to;
$$;

revoke execute on function public.ai_spent(uuid, timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.ai_spent(uuid, timestamptz, timestamptz) to service_role;
