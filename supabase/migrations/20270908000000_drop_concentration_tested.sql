-- `concentration_saved` took its place, for any creature of the board, and no server calls the earlier one now.
drop function public.concentration_tested(uuid, uuid, uuid, boolean, jsonb);
