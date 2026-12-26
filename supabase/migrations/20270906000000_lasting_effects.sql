-- What a spell that is kept up does, turn after turn, to whoever begins or ends a turn within its reach: one for each caster,
-- on its token, which goes with the concentration. The server checks what it holds, and only it reads it and writes it.

create table public.lasting_effects (
  token_id uuid primary key references public.tokens (id) on delete cascade,
  effect jsonb not null check (jsonb_typeof(effect) = 'object' and pg_column_size(effect) <= 4096)
);
alter table public.lasting_effects enable row level security;
revoke all on public.lasting_effects from public, anon, authenticated;
grant select on public.lasting_effects to service_role;

-- Leaves it as the one its caster keeps up; false when the caster concentrates on nothing.
create function public.lasting_effect_keep(p_token uuid, p_effect jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.tokens t where t.id = p_token and 'concentrating' = any (t.conditions) for share;
  if not found then
    return false;
  end if;
  insert into public.lasting_effects (token_id, effect) values (p_token, p_effect)
  on conflict (token_id) do update set effect = excluded.effect;
  return true;
end;
$$;
revoke execute on function public.lasting_effect_keep(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.lasting_effect_keep(uuid, jsonb) to service_role;

create function public.lasting_effect_ends()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.lasting_effects l where l.token_id = new.id;
  return null;
end;
$$;
revoke execute on function public.lasting_effect_ends() from public, anon, authenticated;
create trigger tokens_lasting_effect_ends
  after update of conditions on public.tokens
  for each row
  when ('concentrating' = any (old.conditions) and not 'concentrating' = any (new.conditions))
  execute function public.lasting_effect_ends();

-- A character that casts over the spell it kept up has a new one: what the one before did is over, even if it is the same spell.
create function public.lasting_effect_replaced()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.lasting_effects l
  where l.token_id in (select t.id from public.tokens t where t.character_id = new.character_id);
  return null;
end;
$$;
revoke execute on function public.lasting_effect_replaced() from public, anon, authenticated;
create trigger character_concentration_replaced
  after update on public.character_concentration
  for each row execute function public.lasting_effect_replaced();
