-- An optional caption on a timelapse ("finally finished the problem set"), shown with it in your
-- friends' feed, on its own page and on the card in a tagged friend's DMs. Your private session
-- notes (notes) stay separate. Only you can write your own (the study_sessions update policy:
-- your own rows); up to 300 characters, blank = none.

alter table public.study_sessions
  add column if not exists caption text check (caption is null or char_length(caption) between 1 and 300);

grant update (caption) on public.study_sessions to authenticated;
