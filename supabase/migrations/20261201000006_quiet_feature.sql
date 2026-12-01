-- Allow the new "quiet" spot feature (used by the Quiet filter on Explore)
alter table public.spots drop constraint if exists spots_features_check;
alter table public.spots
  add constraint spots_features_check
  check (features <@ array['wifi', 'outlets', 'open_seating', 'group_rooms', 'quiet']);
