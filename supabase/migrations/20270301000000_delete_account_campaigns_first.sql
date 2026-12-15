create or replace function public.delete_account_of(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.audit_log_entries where payload ->> 'actor_id' = p_user::text;
  delete from public.campaigns where owner_id = p_user;
  delete from auth.users where id = p_user;
end;
$$;
