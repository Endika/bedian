create function public.delete_feedback(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not public.reads_feedback() then
    return false;
  end if;
  delete from public.feedback where id = p_id and settled_at is not null;
  return found;
end;
$$;
revoke execute on function public.delete_feedback(uuid) from public, anon;
grant execute on function public.delete_feedback(uuid) to authenticated;
