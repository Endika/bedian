-- What the game master approves of the copilot's proposal goes only into the record of the table now:
-- `table_narrations` is no longer written. The table and its export stay, as the history of what was
-- published before. The answer of the function is as it was.

-- Approves the proposal that is still waiting and records the narration the gm settled on, in one
-- step, so that it cannot be recorded twice. `p_blocks` are the blocks that stay: a paragraph the gm
-- removed is not among them, so it is not recorded either. Each one goes to the record as the gm's
-- own: a `narration` event, or a `speech` event named as the proposal named the token (`names`), or
-- 'alguien' if it has no name. If the round is waiting for this very proposal it moves on to the
-- companions, answered up to what the proposal covered: what was said while the gm reviewed it is
-- still unanswered and opens the next round. A speech whose speaker is not a token id stays in the
-- proposal but is not recorded. Says false for a proposal that is not
-- waiting, of another campaign or whose person is not a gm of it. Only the server calls it.
create or replace function public.approve_gm_proposal(
  p_id uuid,
  p_user uuid,
  p_blocks jsonb,
  p_edited boolean
)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_campaign uuid;
  v_names jsonb;
  v_block jsonb;
  v_state public.turn_states;
begin
  select campaign_id into v_campaign from public.gm_proposals
    where id = p_id and status = 'pending';
  if not found then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || v_campaign::text, 0));
  select campaign_id, names into v_campaign, v_names from public.gm_proposals
    where id = p_id and status = 'pending' for update;
  if not found or not exists (
    select 1 from public.campaign_members
    where campaign_id = v_campaign and user_id = p_user and role = 'gm'
  ) then
    return false;
  end if;
  if jsonb_array_length(p_blocks) > 0 then
    for v_block in select b from jsonb_array_elements(p_blocks) with ordinality t (b, i) order by i loop
      continue when v_block ->> 'kind' = 'speech' and not coalesce(
        (v_block ->> 'speakerId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$', false);
      perform public.append_game_event(
        v_campaign, 'person', p_user, null,
        v_block ->> 'kind', 'all', null,
        case v_block ->> 'kind'
          when 'speech' then jsonb_build_object(
            'token_id', v_block ->> 'speakerId',
            'name', pg_catalog.left(
              coalesce(nullif(pg_catalog.btrim(v_names ->> (v_block ->> 'speakerId')), ''), 'alguien'), 80),
            'text', v_block ->> 'text'
          )
          else jsonb_build_object('text', v_block ->> 'text')
        end,
        null
      );
    end loop;
  end if;
  update public.gm_proposals set status = 'approved', decided_at = now() where id = p_id;

  select * into v_state from public.turn_states t where t.campaign_id = v_campaign for update;
  if v_state.campaign_id is not null and v_state.proposal_id = p_id
    and v_state.phase = 'gm' and v_state.gm_step = 'review'
  then
    perform public.turn_enter_companions(
      v_campaign,
      coalesce(v_state.answering_upto, 0)
    );
  end if;
  return true;
end;
$$;
