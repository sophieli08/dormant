-- Moving a running timelapse between your devices (src/lib/frameSync.ts): while your other device has
-- the timer open, the recording one uploads its photos as it goes, in bundles, to
-- timelapses/<you>/<session>/sync/. They're your own files (the owner policies already cover them) and
-- are deleted when the session ends. Bundles are binary, and a small JSON list says which photos count.
update storage.buckets
set allowed_mime_types = array['image/jpeg', 'video/mp4', 'video/webm', 'application/octet-stream', 'application/json']
where id = 'timelapses';
