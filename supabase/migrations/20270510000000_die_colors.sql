-- The colour of a person's dice: chosen in the profile and read by the table through table_die_colors,
-- so every screen draws a roll in its roller's colour. Null is the default die. The ids are the palette
-- of src/application/dice/dieColor.ts. Nothing is added to `rolls`: the clients read its rows strictly.

alter table public.profiles
  add column die_color text
  check (die_color in ('bone', 'crimson', 'orange', 'gold', 'forest', 'teal', 'azure', 'violet', 'rose', 'slate', 'onyx'));

grant update (die_color) on public.profiles to authenticated;

-- The colours chosen by the people of a table, the gm included (who may have no seat), and only for a
-- member of it: anyone else gets nothing. A person who chose none is not listed.
create function public.table_die_colors(p_campaign uuid)
returns table (user_id uuid, die_color text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, p.die_color
  from public.campaign_members m
  join public.profiles p on p.id = m.user_id
  where m.campaign_id = p_campaign
    and p.die_color is not null
    and exists (
      select 1 from public.campaign_members me
      where me.campaign_id = p_campaign and me.user_id = (select auth.uid())
    );
$$;

revoke execute on function public.table_die_colors(uuid) from public, anon;
grant execute on function public.table_die_colors(uuid) to authenticated;
