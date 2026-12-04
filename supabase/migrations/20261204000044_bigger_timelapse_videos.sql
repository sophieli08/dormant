-- Sharper timelapses: videos are now 720 × 960 at 5 Mbps (were 480 × 640 at 1.8 Mbps), so the
-- longest one (40 s) is about 25 MB, right at the old 25 MB limit. 50 MB leaves room.
update storage.buckets
set file_size_limit = 52428800
where id = 'timelapses';
