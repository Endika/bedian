-- The server writes the line of an attack for the game master in the name of whoever attacks, with what the party does
-- not know: the armour class, the creature behind a disguise. Having written a line no longer gives it to its author.
drop policy game_events_select_member on public.game_events;
create policy game_events_select_member on public.game_events
  for select to authenticated
  using (
    campaign_id in (select public.my_campaign_ids())
    and (
      visibility = 'all'
      or (visibility = 'person' and (select auth.uid()) in (actor_user_id, audience_user_id))
      or (visibility = 'gm' and public.is_campaign_gm(campaign_id))
    )
  );

create or replace function public.export_game_events()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'campaign_id', e.campaign_id, 'seq', e.seq, 'actor_kind', e.actor_kind,
        'actor_user_id', e.actor_user_id, 'kind', e.kind, 'visibility', e.visibility,
        'audience_user_id', e.audience_user_id, 'body', e.body, 'created_at', e.created_at
      )
      order by e.created_at, e.campaign_id, e.seq
    ),
    '[]'::jsonb
  )
  from public.game_events e
  where (select auth.uid()) in (e.actor_user_id, e.audience_user_id)
    and (e.visibility <> 'gm' or public.is_campaign_gm(e.campaign_id));
$$;
