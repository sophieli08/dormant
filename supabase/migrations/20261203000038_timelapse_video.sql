-- Video posts keep one JPEG (0001.jpg) for existing feed and plan covers.
-- Existing posts keep their numbered JPEG sequences and a null video filename.
alter table public.study_sessions add column timelapse_video text
  check (timelapse_video in ('clip.mp4', 'clip.webm'));
grant update (timelapse_video) on public.study_sessions to authenticated;

update storage.buckets
set file_size_limit = 25165824,
    allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/webm']
where id = 'timelapses';
