-- Onboarding: new accounts walk through a few steps before the app (photo, dorm, location,
-- camera, a short tour, finding friends). onboarded_at is when they finished; null = not yet.
-- Everyone who already has an account counts as done, so only new accounts see it.
alter table public.profiles add column if not exists onboarded_at timestamptz;
update public.profiles set onboarded_at = now() where onboarded_at is null;

-- set by the app when you finish (or cleared from Profile, for the team to replay it)
grant update (onboarded_at) on public.profiles to authenticated;
