-- A posted video can be replaced under a new name (clip-2.mp4, ...): phones and browsers keep posted
-- videos by their place in Storage (videoCache.ts), so a new video under the old name kept playing the
-- old one. Still only plain clip names, never a path.
alter table public.study_sessions drop constraint if exists study_sessions_timelapse_video_check;
alter table public.study_sessions add constraint study_sessions_timelapse_video_check
  check (timelapse_video ~ '^clip(-[0-9]{1,15})?\.(mp4|webm)$');
