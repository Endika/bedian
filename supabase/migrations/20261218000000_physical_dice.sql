-- Physical dice (C5b). A table may let its members write down what real dice showed. The option is
-- off until the gm turns it on; a physical roll is stored with source = 'physical', is always public
-- and has no animation seed.

alter table public.campaigns add column allow_physical_dice boolean not null default false;

-- Nobody changes the option with a plain update: only the gm may, through this function. The
-- update grant stays on the title alone, and the policy that guards it follows the owner, who is
-- not always the gm. A function can check the role itself and change exactly one column.
create function public.set_physical_dice(p_campaign uuid, p_enabled boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_enabled is null or not public.is_campaign_gm(p_campaign) then
    raise exception 'only the gm of a table changes its dice' using errcode = '42501';
  end if;
  update public.campaigns set allow_physical_dice = p_enabled where id = p_campaign;
  return p_enabled;
end;
$$;

revoke execute on function public.set_physical_dice(uuid, boolean) from public, anon;
grant execute on function public.set_physical_dice(uuid, boolean) to authenticated;

alter table public.rolls drop constraint rolls_source_check;
alter table public.rolls add constraint rolls_source_check
  check (source in ('server', 'ai', 'physical'));

-- A physical roll is public and has no throw to animate: a value that was already typed cannot be
-- committed to, and there is nothing to seed.
alter table public.rolls add constraint rolls_physical_check
  check (source <> 'physical' or (visibility = 'public' and anim_seed = 0));

-- Same checks as before, plus: a physical roll needs the table's option, and every die of it has to
-- show a face its die has.
create or replace function public.rolls_check_insert()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.created_at := now();
  perform pg_advisory_xact_lock(hashtextextended('rolls:actor:' || new.actor_id::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('rolls:campaign:' || new.campaign_id::text, 0));
  if not exists (
    select 1 from public.campaign_members
    where campaign_id = new.campaign_id and user_id = new.actor_id
  ) then
    raise exception 'not a member' using errcode = '42501';
  end if;
  if new.visibility = 'gm' and not exists (
    select 1 from public.campaign_members
    where campaign_id = new.campaign_id and user_id = new.actor_id and role = 'gm'
  ) then
    raise exception 'only a gm rolls for the gm' using errcode = '42501';
  end if;
  if new.source = 'physical' then
    -- The share lock waits for a running set_physical_dice, so a roll cannot slip in after the option goes off.
    if not coalesce(
      (select allow_physical_dice from public.campaigns where id = new.campaign_id for share), false
    ) then
      raise exception 'this table does not allow physical dice' using errcode = '42501';
    end if;
    if jsonb_typeof(new.outcome -> 'dice') is distinct from 'array'
      or jsonb_array_length(new.outcome -> 'dice') not between 1 and 100
      or exists (
        select 1 from jsonb_array_elements(new.outcome -> 'dice') as die
        where case
          when jsonb_typeof(die -> 'value') = 'number' and jsonb_typeof(die -> 'sides') = 'number'
            and (die ->> 'value') ~ '^[0-9]{1,4}$' and (die ->> 'sides') ~ '^[0-9]{1,4}$'
            then (die ->> 'value')::int not between 1 and (die ->> 'sides')::int
          else true
        end
      )
    then
      raise exception 'a die shows a face it does not have' using errcode = '23514';
    end if;
  end if;
  if (
    select count(*) from public.rolls
    where actor_id = new.actor_id and created_at > now() - interval '1 minute'
  ) >= 60 then
    raise exception 'too many rolls per minute' using errcode = '53400';
  end if;
  if (
    select count(*) from public.rolls
    where actor_id = new.actor_id and created_at > now() - interval '1 day'
  ) >= 2000 then
    raise exception 'too many rolls per day' using errcode = '53400';
  end if;
  if (select count(*) from public.rolls where campaign_id = new.campaign_id) >= 50000 then
    raise exception 'roll limit reached' using errcode = '54000';
  end if;
  return new;
end;
$$;
