-- Hidden rolls (C5). A hidden roll's public row holds only a commitment, the sha256 of
-- (roll id, notation, canonical outcome, salt); the result and the salt wait in roll_secrets until
-- the gm reveals them. The encoding is in docs/functions.md and src/domain/dice/commitment.ts.

alter table public.rolls drop constraint rolls_visibility_check;
alter table public.rolls add constraint rolls_visibility_check
  check (visibility in ('public', 'gm', 'self'));

alter table public.rolls
  alter column outcome drop not null,
  alter column total drop not null;

alter table public.rolls add column salt text check (salt ~ '^[0-9a-f]{64}$');
alter table public.rolls add constraint rolls_commitment_check
  check (commitment is null or commitment ~ '^[0-9a-f]{64}$');

-- A public roll has its result and no commitment. A hidden one always has a commitment and is
-- either sealed (no result, no salt) or revealed (result and salt together).
alter table public.rolls add constraint rolls_shape_check check (
  (visibility = 'public'
    and commitment is null and salt is null and outcome is not null and total is not null)
  or (visibility <> 'public' and commitment is not null and (
    (outcome is null and total is null and success is null and salt is null)
    or (outcome is not null and total is not null and salt is not null)
  ))
);

create table public.roll_secrets (
  roll_id uuid primary key references public.rolls (id) on delete cascade,
  outcome jsonb not null check (jsonb_typeof(outcome) = 'object'),
  -- The canonical text of the outcome (docs/functions.md): what the commitment hashes.
  outcome_text text not null,
  total int not null,
  success boolean,
  salt text not null check (salt ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now(),
  check (outcome_text::jsonb = outcome),
  check (total = (outcome ->> 'total')::int),
  check (success is not distinct from (outcome ->> 'success')::boolean)
);

alter table public.roll_secrets enable row level security;

-- Only the Edge Function writes, through the functions below; nobody else can even try.
revoke all on public.roll_secrets from public, anon, authenticated;
grant select on public.roll_secrets to authenticated;

-- A gm roll is read by the gms of its campaign; a self roll, by the person who made it.
create policy roll_secrets_select_reader on public.roll_secrets
  for select to authenticated
  using (
    exists (
      select 1 from public.rolls r
      where r.id = roll_secrets.roll_id
        and (
          (r.visibility = 'gm' and public.is_campaign_gm(r.campaign_id))
          or (r.visibility = 'self' and r.actor_id = (select auth.uid()))
        )
    )
  );

-- One field of the preimage: its length as 4 big-endian bytes, then its UTF-8 bytes.
create function public.roll_preimage_field(p_text text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.int4send(pg_catalog.octet_length(pg_catalog.convert_to(p_text, 'UTF8')))
    || pg_catalog.convert_to(p_text, 'UTF8');
$$;

-- The commitment as src/domain/dice/commitment.ts computes it.
create function public.roll_commitment(p_id uuid, p_spec text, p_outcome_text text, p_salt text)
returns text
language sql
immutable
set search_path = ''
as $$
  select pg_catalog.encode(
    pg_catalog.sha256(
      public.roll_preimage_field('bedian.roll.v1')
      || public.roll_preimage_field(p_id::text)
      || public.roll_preimage_field(p_spec)
      || public.roll_preimage_field(p_outcome_text)
      || public.roll_preimage_field(p_salt)
    ),
    'hex'
  );
$$;

-- A secret exists only for a sealed roll, and only if it hashes to the commitment (which only a
-- hidden roll has):
-- a different result can never be stored, so it can never be revealed.
create function public.roll_secrets_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'a roll secret cannot be rewritten' using errcode = '42501';
  end if;
  if not exists (
    select 1 from public.rolls r
    where r.id = new.roll_id
      and r.outcome is null
      and r.commitment = public.roll_commitment(r.id, r.spec, new.outcome_text, new.salt)
  ) then
    raise exception 'this secret does not belong to a sealed roll' using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke execute on function public.roll_secrets_guard() from public, anon, authenticated;

create trigger roll_secrets_guard
  before insert or update on public.roll_secrets
  for each row execute function public.roll_secrets_guard();

-- A secret goes only with its roll: deleting it alone would let another one take its place.
create function public.roll_secrets_no_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.rolls where id = old.roll_id) then
    raise exception 'a roll secret cannot be deleted on its own' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger roll_secrets_no_delete
  before delete on public.roll_secrets
  for each row execute function public.roll_secrets_no_delete();

-- Rolls are only deleted together with their campaign or their author's account.
create function public.rolls_no_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.campaigns where id = old.campaign_id)
    and exists (select 1 from auth.users where id = old.actor_id)
  then
    raise exception 'a roll cannot be deleted on its own' using errcode = '42501';
  end if;
  return old;
end;
$$;

create trigger rolls_no_delete
  before delete on public.rolls
  for each row execute function public.rolls_no_delete();

-- TRUNCATE does not run row triggers, so it is refused outright.
create function public.rolls_no_truncate()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'rolls cannot be truncated' using errcode = '42501';
end;
$$;

create trigger rolls_no_truncate
  before truncate on public.rolls
  for each statement execute function public.rolls_no_truncate();

create trigger roll_secrets_no_truncate
  before truncate on public.roll_secrets
  for each statement execute function public.rolls_no_truncate();

revoke execute on function
  public.roll_secrets_no_delete(), public.rolls_no_delete(), public.rolls_no_truncate()
  from public, anon, authenticated;
revoke delete, truncate on public.roll_secrets from public, anon, authenticated, service_role;
revoke truncate on public.rolls from public, anon, authenticated, service_role;

-- Same checks as before, plus: only a gm can roll for the gm.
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

-- A roll never changes, with one exception: a sealed gm roll becomes revealed when outcome, total,
-- success and salt are set to exactly what roll_secrets holds and nothing else moves. Once it has a
-- result nothing changes at all; writing the same row again is a no-op, which is how revealing twice
-- stays harmless (and only for a hidden roll: a public row admits no update, not even that).
create or replace function public.rolls_immutable()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  frozen constant text[] := array['outcome', 'total', 'success', 'salt'];
begin
  if old.outcome is not null then
    if old.visibility <> 'public' and to_jsonb(new) = to_jsonb(old) then
      return new;
    end if;
    raise exception 'a roll cannot be rewritten' using errcode = '42501';
  end if;
  if old.visibility = 'gm'
    and (to_jsonb(new) - frozen) = (to_jsonb(old) - frozen)
    and exists (
      select 1 from public.roll_secrets s
      where s.roll_id = old.id
        and s.outcome = new.outcome
        and s.total = new.total
        and s.success is not distinct from new.success
        and s.salt = new.salt
    )
  then
    return new;
  end if;
  raise exception 'a roll cannot be rewritten' using errcode = '42501';
end;
$$;

-- The function inserts a hidden roll and its secret in one transaction: either both exist or none.
create function public.insert_hidden_roll(p_roll jsonb, p_secret jsonb)
returns public.rolls
language plpgsql
security definer
set search_path = ''
as $$
declare
  saved public.rolls;
begin
  insert into public.rolls
  select (jsonb_populate_record(null::public.rolls, p_roll)).*
  returning * into saved;
  insert into public.roll_secrets (roll_id, outcome, outcome_text, total, success, salt)
  values (
    saved.id,
    p_secret -> 'outcome',
    p_secret ->> 'outcome_text',
    (p_secret ->> 'total')::int,
    (p_secret ->> 'success')::boolean,
    p_secret ->> 'salt'
  );
  return saved;
end;
$$;

-- Copies the secret into the public row. Only for a gm of the campaign, and only for a gm roll.
-- Revealing again returns the row as it is, without writing it.
create function public.reveal_roll(p_roll_id uuid, p_user_id uuid)
returns public.rolls
language plpgsql
security definer
set search_path = ''
as $$
declare
  found_roll public.rolls;
  secret public.roll_secrets;
begin
  select * into found_roll from public.rolls where id = p_roll_id for update;
  if not found or found_roll.visibility <> 'gm' or not exists (
    select 1 from public.campaign_members
    where campaign_id = found_roll.campaign_id and user_id = p_user_id and role = 'gm'
  ) then
    raise exception 'this roll cannot be revealed' using errcode = '42501';
  end if;
  if found_roll.outcome is not null then
    return found_roll;
  end if;
  select * into secret from public.roll_secrets where roll_id = found_roll.id;
  update public.rolls
    set outcome = secret.outcome, total = secret.total, success = secret.success, salt = secret.salt
    where id = found_roll.id
    returning * into found_roll;
  return found_roll;
end;
$$;

revoke execute on function public.insert_hidden_roll(jsonb, jsonb), public.reveal_roll(uuid, uuid)
  from public, anon, authenticated;
grant execute on function public.insert_hidden_roll(jsonb, jsonb), public.reveal_roll(uuid, uuid)
  to service_role;

-- The secrets of the rolls the caller made; never those of someone else's gm roll. A gm who was
-- demoted still gets the secrets of their own rolls: it is their data, whatever they can read now.
create function public.export_roll_secrets()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(s) order by s.created_at, s.roll_id), '[]'::jsonb)
  from public.roll_secrets s
  join public.rolls r on r.id = s.roll_id
  where r.actor_id = (select auth.uid());
$$;

revoke execute on function public.export_roll_secrets() from public, anon;
grant execute on function public.export_roll_secrets() to authenticated;
