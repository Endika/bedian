-- A townsperson, an ambient token with a script, is watched like a neutral: a player gets it only while
-- the party sees it and it is not hidden. The scenery, an ambient token with no script, stays as it was.
drop policy tokens_select on public.tokens;
create policy tokens_select on public.tokens
  for select to authenticated
  using (
    board_id in (select b.id from public.boards b where public.is_campaign_gm(b.campaign_id))
    or (
      board_id in (
        select b.id from public.boards b where b.campaign_id in (select public.my_campaign_ids())
      )
      and (
        side = 'party'
        or (not hidden and (visible_to_party or (side = 'ambient' and ambient_script is null)))
      )
    )
  );

create or replace function public.board_apply_sight(p_board_id uuid, p_explored text, p_seen uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.fog (board_id, group_key, explored)
  values (p_board_id, 'party', public.fog_union(null, p_explored))
  on conflict (board_id, group_key) do update
    set explored = public.fog_union(public.fog.explored, excluded.explored),
        updated_at = clock_timestamp();
  update public.tokens t
    set visible_to_party = t.id = any(coalesce(p_seen, '{}'))
    where t.board_id = p_board_id
      and (t.side in ('foe', 'neutral') or (t.side = 'ambient' and t.ambient_script is not null))
      and t.visible_to_party is distinct from (t.id = any(coalesce(p_seen, '{}')));
end;
$$;

-- The sight is only known to the server, so the townsfolk already on a board are marked from what
-- the party remembers: a visible one is on an explored cell, so none a player has in view vanishes
-- before the next write, which works the sight out again; one on a cell never seen is no longer sent.
update public.tokens t
  set visible_to_party = true
  from public.boards b
  join public.fog f on f.board_id = b.id and f.group_key = 'party'
  where t.board_id = b.id
    and t.side = 'ambient'
    and t.ambient_script is not null
    and not t.hidden
    and case
      when t.y * (b.map_snapshot ->> 'width')::int + t.x < 8 * length(decode(f.explored, 'base64'))
        then get_bit(
          decode(f.explored, 'base64'),
          t.y * (b.map_snapshot ->> 'width')::int + t.x
        ) = 1
      else false
    end;
