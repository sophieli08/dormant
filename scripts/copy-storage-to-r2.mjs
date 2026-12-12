// One-off: copies every file from Supabase Storage to R2 (through the media Worker, workers/media).
//
//   supabase db query --remote --read-only -o json \
//     "select bucket_id, name, metadata->>'mimetype' as type, metadata->>'cacheControl' as cache from storage.objects" > objects.json
//   SUPABASE_SERVICE_KEY=... MEDIA_ADMIN_TOKEN=... node scripts/copy-storage-to-r2.mjs objects.json
//
// Copied files are written down next to the list (<list>.done), so running it again only copies
// what's missing (each download from Supabase counts against its bandwidth).
import fs from 'node:fs';

const SUPABASE_URL = 'https://nstisukpokhpqaqyysjw.supabase.co';
const MEDIA_URL = process.env.MEDIA_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY;
const ADMIN_TOKEN = process.env.MEDIA_ADMIN_TOKEN;
const listFile = process.argv[2];
if (!MEDIA_URL || !SERVICE_KEY || !ADMIN_TOKEN || !listFile) {
  console.error('Needs MEDIA_URL, SUPABASE_SERVICE_KEY, MEDIA_ADMIN_TOKEN and the objects.json path');
  process.exit(1);
}

const raw = JSON.parse(fs.readFileSync(listFile, 'utf8'));
const objects = (Array.isArray(raw) ? raw : raw.rows).filter((o) => o.name && !o.name.endsWith('/.emptyFolderPlaceholder'));
const doneFile = `${listFile}.done`;
const done = new Set(fs.existsSync(doneFile) ? fs.readFileSync(doneFile, 'utf8').split('\n').filter(Boolean) : []);
const todo = objects.filter((o) => !done.has(`${o.bucket_id}/${o.name}`));
console.log(`${objects.length} files, ${objects.length - todo.length} already copied, ${todo.length} to go`);

const encode = (path) => path.split('/').map(encodeURIComponent).join('/');
let copied = 0;
let bytes = 0;
const failures = [];

async function copy(o) {
  const key = `${o.bucket_id}/${o.name}`;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const download = await fetch(`${SUPABASE_URL}/storage/v1/object/${o.bucket_id}/${encode(o.name)}`, {
        headers: { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY },
      });
      if (download.status === 404) return console.warn(`gone: ${key}`);
      if (!download.ok) throw new Error(`download ${download.status}`);
      const body = new Uint8Array(await download.arrayBuffer());
      const type = o.type || download.headers.get('content-type') || 'application/octet-stream';
      const cache = (o.cache || '').match(/\d+/)?.[0];
      const upload = await fetch(`${MEDIA_URL}/o/${o.bucket_id}/${encode(o.name)}`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${ADMIN_TOKEN}`, 'Content-Type': type, ...(cache ? { 'Cache-Control': `max-age=${cache}` } : {}) },
        body,
      });
      if (!upload.ok) throw new Error(`upload ${upload.status}: ${await upload.text()}`);
      fs.appendFileSync(doneFile, `${key}\n`);
      copied++;
      bytes += body.byteLength;
      if (copied % 25 === 0) console.log(`${copied}/${todo.length} (${(bytes / 1e6).toFixed(0)} MB)`);
      return;
    } catch (error) {
      if (attempt === 4) failures.push(`${key}: ${error.message}`);
      else await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

const queue = [...todo];
await Promise.all(Array.from({ length: 6 }, async () => {
  while (queue.length) await copy(queue.shift());
}));
console.log(`copied ${copied} files (${(bytes / 1e6).toFixed(0)} MB)`);
if (failures.length) {
  console.log(`${failures.length} failed (run again to retry):\n${failures.join('\n')}`);
  process.exit(1);
}
