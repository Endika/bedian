-- What the game master approves of the copilot's proposal now also goes into the record of the table
-- (F3), where the chat reads it, and moves the round on: an approval hands the table to the
-- companions, and a discard leaves the answer to the game master in person. `table_narrations` is
-- still written, for the screens that read it; the screens that read the record hide what is there
-- twice. The answers of both functions are as they were.

-- Approves the proposal that is still waiting and publishes the narration the gm settled on, in one
-- step, so that it cannot be published twice. `p_blocks` are the blocks that stay: a paragraph the gm
-- removed is not among them, so it is not recorded either. Each one goes to the record as the gm's
-- own: a `narration` event, or a `speech` event named as the proposal named the token (`names`), or
-- 'alguien' if it has no name. If the round is waiting for this very proposal it moves on to the
-- companions, answered up to what the proposal covered: what was said while the gm reviewed it is
-- still unanswered and opens the next round. A speech whose speaker is not a token id is kept in the
-- narration and the proposal but is not recorded. Says false for a proposal that is not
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
  v_speakers jsonb;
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
    -- The table learns the names of whoever speaks, and of nobody else the proposal mentions: a
    -- token that only moves may be one the players have not been shown.
    select coalesce(jsonb_object_agg(n.key, n.value), '{}'::jsonb) into v_speakers
      from jsonb_each(v_names) n
      where n.key in (select b ->> 'speakerId' from jsonb_array_elements(p_blocks) b);
    insert into public.table_narrations (campaign_id, proposal_id, blocks, names, edited)
    values (v_campaign, p_id, p_blocks, v_speakers, p_edited);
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

-- A gm throws away the proposal that is waiting. If the round was waiting for it, the answer goes to
-- the gm in person. False if there is none to throw away.
create or replace function public.discard_gm_proposal(p_id uuid)
returns boolean
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_campaign uuid;
begin
  select campaign_id into v_campaign from public.gm_proposals
    where id = p_id and status = 'pending';
  if not found or not public.is_campaign_gm(v_campaign) then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('game_events:campaign:' || v_campaign::text, 0));
  perform 1 from public.gm_proposals where id = p_id and status = 'pending' for update;
  if not found then
    return false;
  end if;
  update public.gm_proposals set status = 'discarded', decided_at = now() where id = p_id;
  update public.turn_states set gm_step = 'person', proposal_id = null, updated_at = now()
  where campaign_id = v_campaign and proposal_id = p_id and phase = 'gm' and gm_step = 'review';
  return true;
end;
$$;
