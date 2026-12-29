-- Who may read the opinions. Nobody of the web writes it: a person is added by hand, once.
create table public.feedback_readers (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.feedback_readers enable row level security;
revoke all on public.feedback_readers from public, anon, authenticated;

create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bug', 'idea', 'praise')),
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  -- What the person had on screen, as their browser had received it; null when they chose not to send it.
  moment jsonb check (jsonb_typeof(moment) = 'object' and octet_length(moment::text) <= 400000),
  created_at timestamptz not null default now(),
  settled_at timestamptz
);
create index feedback_user_idx on public.feedback (user_id, created_at);
alter table public.feedback enable row level security;
revoke all on public.feedback from public, anon, authenticated;
grant select on public.feedback to authenticated;

create function public.reads_feedback() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.feedback_readers where user_id = (select auth.uid()))
$$;
revoke execute on function public.reads_feedback() from public, anon;
grant execute on function public.reads_feedback() to authenticated;

create policy "a person reads what they sent" on public.feedback
  for select to authenticated using (user_id = (select auth.uid()));
create policy "a reader reads it all" on public.feedback
  for select to authenticated using ((select public.reads_feedback()));

create function public.send_feedback(p_kind text, p_message text, p_moment jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_id uuid;
begin
  if v_user is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('feedback:' || v_user::text, 0));
  if (select count(*) from public.feedback
       where user_id = v_user and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many today' using errcode = '54000';
  end if;
  insert into public.feedback (user_id, kind, message, moment)
  values (v_user, p_kind, btrim(p_message), p_moment)
  returning id into v_id;
  return v_id;
end;
$$;
revoke execute on function public.send_feedback(text, text, jsonb) from public, anon;
grant execute on function public.send_feedback(text, text, jsonb) to authenticated;

create function public.export_feedback() returns setof public.feedback
language sql stable security definer set search_path = '' as $$
  select * from public.feedback where user_id = (select auth.uid()) order by created_at
$$;
revoke execute on function public.export_feedback() from public, anon;
grant execute on function public.export_feedback() to authenticated;

create function public.settle_feedback(p_id uuid, p_settled boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.reads_feedback() then
    return false;
  end if;
  update public.feedback set settled_at = case when p_settled then now() end where id = p_id;
  return found;
end;
$$;
revoke execute on function public.settle_feedback(uuid, boolean) from public, anon;
grant execute on function public.settle_feedback(uuid, boolean) to authenticated;
