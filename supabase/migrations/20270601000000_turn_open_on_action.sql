-- The round opens by itself when someone speaks or acts in character. Until now only the function
-- `turn_open` could open one, and nobody called it; the line of the record that starts a round now
-- does, in the same transaction that writes it, under the lock `append_game_event` already holds.
-- Whether a line starts a round is decided by `turn_opens_round`: a person's message styled action
-- or speech, anyone's when the AI runs the table and anyone's but the game master's otherwise.

create function public.turn_open_on_action()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.actor_kind = 'person'
    and public.turn_opens_round(new.campaign_id, new.actor_user_id, new.kind, new.body)
  then
    perform public.turn_open(new.campaign_id, new.actor_user_id, new.seq);
  end if;
  return null;
end;
$$;

revoke execute on function public.turn_open_on_action() from public, anon, authenticated, service_role;

create trigger turn_open_on_action
  after insert on public.game_events
  for each row execute function public.turn_open_on_action();
