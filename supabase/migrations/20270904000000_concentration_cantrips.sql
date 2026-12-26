-- A cantrip may need concentration as well, and its level is 0.
alter table public.character_concentration
  drop constraint character_concentration_level_check,
  add constraint character_concentration_level_check check (level between 0 and 9);
