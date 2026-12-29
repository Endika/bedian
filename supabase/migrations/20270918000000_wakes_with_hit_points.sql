-- Whoever gets hit points back wakes on every board, however the sheet was changed.
create function public.characters_wake() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tokens set
    conditions = array_remove(conditions, 'unconscious'),
    death_successes = 0, death_failures = 0, stable = false
  where character_id = new.id
    and ('unconscious' = any (conditions) or death_successes > 0 or death_failures > 0 or stable);
  return null;
end;
$$;
revoke all on function public.characters_wake() from public, anon, authenticated;

create trigger characters_wake after update of data on public.characters
for each row when (
  old.data #> '{hitPoints,current}' = '0'::jsonb and new.data #> '{hitPoints,current}' > '0'::jsonb
) execute function public.characters_wake();
