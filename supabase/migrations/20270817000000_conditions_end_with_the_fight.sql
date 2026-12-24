-- What a fight leaves on its creatures. `combat_finish` also takes the conditions that end with the fight, which the rules
-- of the table name, off the tokens of the order. A creature that is unconscious is left as it lies. The two argument call
-- still works and takes nothing off.

drop function public.combat_finish(uuid, jsonb);

create function public.combat_finish(p_combat uuid, p_events jsonb, p_ended text[] default '{}')
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  c public.combats := public.combat_lock(p_combat);
begin
  if c.id is null then
    return false;
  end if;
  perform public.combat_append_events(c.campaign_id, p_events, null);
  update public.tokens t set
    conditions = array(
      select x.id from unnest(t.conditions) with ordinality x (id, n) where x.id <> all (p_ended) order by x.n
    )
  where t.id in (select k.token_id from public.combatants k where k.combat_id = c.id)
    and t.conditions && p_ended
    and not 'unconscious' = any (t.conditions);
  delete from public.combats where id = c.id;
  return true;
end;
$$;

revoke execute on function public.combat_finish(uuid, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.combat_finish(uuid, jsonb, text[]) to service_role;
