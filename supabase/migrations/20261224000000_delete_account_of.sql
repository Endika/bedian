create function public.delete_account_of(p_user uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.audit_log_entries where payload ->> 'actor_id' = p_user::text;
  delete from auth.users where id = p_user;
end;
$$;

revoke execute on function public.delete_account_of(uuid) from public, anon, authenticated;
grant execute on function public.delete_account_of(uuid) to service_role;
