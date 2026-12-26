-- Who plays several characters says each line through the token of one, and the summary of a session gave them all to the
-- principal of the seat: what the others did and promised was remembered as its own. The author of a message is now the
-- character it was said through, and the principal when it names none or its token is gone. Nothing else changes.
create or replace function public.session_summary_lines(p_campaign uuid, p_from bigint, p_to bigint, p_reader text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if p_reader not in ('group', 'gm') then
    raise exception 'the reader is the group or the game master' using errcode = '22023';
  end if;
  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'seq', e.seq, 'actor_kind', e.actor_kind, 'actor_user_id', e.actor_user_id,
        'actor_seat_id', e.actor_seat_id, 'kind', e.kind, 'visibility', e.visibility, 'body', e.body,
        'created_at', e.created_at,
        'author', coalesce((
          select c.data ->> 'name'
          from public.tokens t
          join public.boards b on b.id = t.board_id and b.campaign_id = e.campaign_id
          join public.characters c on c.id = t.character_id
          where e.kind = 'message' and t.id = (e.body ->> 'token_id')::uuid
        ), (
          select c.data ->> 'name'
          from public.campaign_seats s
          join public.seat_characters sc on sc.seat_id = s.id and sc.principal
          join public.characters c on c.id = sc.character_id
          where s.campaign_id = e.campaign_id
            and (s.id = e.actor_seat_id or (e.actor_user_id is not null and s.user_id = e.actor_user_id))
          limit 1
        )),
        'author_runs_table', exists (
          select 1 from public.campaign_members m
          where m.campaign_id = e.campaign_id and m.user_id = e.actor_user_id and m.role = 'gm'
        )
      )
      order by e.seq
    )
    from public.game_events e
    where e.campaign_id = p_campaign and e.seq between p_from and p_to
      and (p_reader = 'gm' or e.visibility = 'all')
  ), '[]'::jsonb);
end;
$$;
