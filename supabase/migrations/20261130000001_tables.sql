-- Task 2: core tables

create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  avatar_url text,
  weekly_goal_hours int not null default 10 check (weekly_goal_hours between 0 and 168),
  created_at timestamptz not null default now()
);

create table public.spots (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  short_name text not null,
  about text,
  image_url text,
  address text,
  latitude double precision,
  longitude double precision,
  opens_at time,               -- null = open 24 hours
  closes_at time,              -- may be after midnight (e.g. opens 08:00, closes 02:00)
  features text[] not null default '{}'
    check (features <@ array['wifi', 'outlets', 'open_seating', 'group_rooms'])
);

create table public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  spot_id uuid not null references public.spots,
  project text,                            -- "Dormant"
  project_tag text,                        -- "Spark Work"
  notes text,
  started_at timestamptz not null default now(),
  ended_at timestamptz,                    -- null = in progress
  paused_seconds int not null default 0 check (paused_seconds >= 0),  -- total of finished pauses
  paused_at timestamptz,                   -- null = running; set while paused
  check (ended_at is null or ended_at >= started_at),
  check (paused_at is null or paused_at >= started_at),
  check (ended_at is null or paused_at is null)   -- an ended session isn't paused
);

-- a user can only have one session running at a time
create unique index one_active_session on public.study_sessions (user_id) where ended_at is null;
create index study_sessions_user_started on public.study_sessions (user_id, started_at desc);
create index study_sessions_active_spot on public.study_sessions (spot_id) where ended_at is null;

create table public.friendships (
  user_id uuid not null references public.profiles on delete cascade,    -- who sent the request
  friend_id uuid not null references public.profiles on delete cascade,  -- who receives it
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  primary key (user_id, friend_id),
  check (user_id <> friend_id)
);

-- only one row per pair, whichever direction the request went
create unique index friendships_one_per_pair
  on public.friendships (least(user_id, friend_id), greatest(user_id, friend_id));
create index friendships_friend_id on public.friendships (friend_id);
