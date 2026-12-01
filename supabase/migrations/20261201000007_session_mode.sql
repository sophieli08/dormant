-- Study mode for each session: 'open' (no breaks) or 'focus' (Pomodoro: 25 min focus + 5 min break)
alter table public.study_sessions
  add column if not exists mode text not null default 'open'
  check (mode in ('open', 'focus'));
