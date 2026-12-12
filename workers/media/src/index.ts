// Dormant's photos and videos, on Cloudflare R2 (they used to be in Supabase Storage, whose free
// plan's bandwidth ran out: R2 charges nothing for downloads). One R2 bucket; a file's key is
// "<old Supabase bucket>/<path>", e.g. "timelapses/<user>/<session>/clip.mp4".
//
// Who may do what is still decided by the database: before an upload, a delete, a list or signing
// a timelapse link, this Worker asks Supabase as the signed-in person (their own login token) with
// public.media_allowed (supabase/migrations/..._media_on_r2.sql), which has the same rules the
// Supabase Storage policies had.
//
//   GET    /o/<bucket>/<path>                       a file (timelapses need ?e=&s= from /sign)
//   PUT    /o/<bucket>/<path>                       upload (Content-Type, Cache-Control)
//   POST   /sign       {paths, expiresIn}           timelapse links you're allowed to watch
//   POST   /delete/<bucket>  {paths}                delete (the ones you may)
//   GET    /list/<bucket>/<folder>                  names in a folder (files and subfolders)
//   POST   /mpu/<bucket>/<path>                     start an upload in parts → {uploadId}
//   PUT    /mpu/<bucket>/<path>?uploadId=&part=N    one part (5 MB or more, but the last) → {etag}
//   POST   /mpu/<bucket>/<path>?uploadId=&complete  {parts: [{partNumber, etag}]}
//   DELETE /mpu/<bucket>/<path>?uploadId=           abandon it

export interface Env {
  MEDIA: R2Bucket;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SIGNING_KEY: string;  // secret: signs timelapse links
  ADMIN_TOKEN: string;  // secret: only for copying the old files over (scripts/copy-storage-to-r2.mjs)
}

type Action = 'read' | 'write' | 'delete' | 'list';

const PUBLIC_BUCKETS = new Set(['avatars', 'group-photos', 'spot-photos']);
const BUCKETS: Record<string, { maxBytes: number; types: string[] }> = {
  avatars: { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  'group-photos': { maxBytes: 5 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  'spot-photos': { maxBytes: 10 * 1024 * 1024, types: ['image/jpeg', 'image/png', 'image/webp'] },
  timelapses: { maxBytes: 50 * 1024 * 1024, types: ['image/jpeg', 'video/mp4', 'video/webm', 'application/json', 'application/octet-stream'] },
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, PUT, POST, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization, Content-Type, Cache-Control, Range, apikey, x-upsert',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, ETag',
  'Access-Control-Max-Age': '86400',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...CORS } });
const fail = (status: number, message: string) => json({ error: message, statusCode: status }, status);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    try {
      return await route(request, env);
    } catch (error) {
      return fail(500, (error as Error).message || 'Something went wrong');
    }
  },
} satisfies ExportedHandler<Env>;

async function route(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const [, kind, bucket, ...rest] = url.pathname.split('/');
  const path = rest.map(decodeURIComponent).join('/');
  if (kind === 'sign' && request.method === 'POST') return sign(request, env, url);
  if (!bucket || !BUCKETS[bucket]) return fail(404, 'No such bucket');
  if (kind !== 'list' && kind !== 'delete' && !validPath(path)) return fail(400, 'Bad file name');

  if (kind === 'o' && (request.method === 'GET' || request.method === 'HEAD')) return serve(request, env, url, bucket, path);
  if (kind === 'o' && request.method === 'PUT') return put(request, env, bucket, path);
  if (kind === 'delete' && request.method === 'POST') return remove(request, env, bucket);
  if (kind === 'list' && request.method === 'GET') return list(request, env, bucket, path);
  if (kind === 'mpu') return multipart(request, env, url, bucket, path);
  return fail(404, 'Not found');
}

const validPath = (path: string) =>
  !!path && path.length <= 500 && !path.startsWith('/') && !path.split('/').some((part) => !part || part === '.' || part === '..');

// ---------- Who may do what (asked of Supabase, as the person) ----------

async function allowed(request: Request, env: Env, bucket: string, paths: string[], action: Action): Promise<boolean[] | Response> {
  const auth = request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return fail(401, 'You are logged out');
  if (env.ADMIN_TOKEN && auth === `Bearer ${env.ADMIN_TOKEN}`) return paths.map(() => true);
  const response = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/media_allowed`, {
    method: 'POST',
    headers: { apikey: env.SUPABASE_ANON_KEY, Authorization: auth, 'Content-Type': 'application/json' },
    body: JSON.stringify({ bucket, paths, action }),
  });
  if (response.status === 401) return fail(401, 'You are logged out');
  if (!response.ok) return fail(502, `Couldn't check permission (${response.status})`);
  const answer = (await response.json()) as (boolean | null)[] | null;
  return paths.map((_, i) => answer?.[i] === true);
}

async function allowedOne(request: Request, env: Env, bucket: string, path: string, action: Action): Promise<Response | null> {
  const answer = await allowed(request, env, bucket, [path], action);
  if (answer instanceof Response) return answer;
  return answer[0] ? null : fail(403, 'Not allowed');
}

// ---------- Timelapse links: "?e=<expires, unix seconds>&s=<HMAC of path and e>" ----------

async function hmac(env: Env, text: string) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.SIGNING_KEY), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(text)));
  return btoa(String.fromCharCode(...signature)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodePath(path: string) {
  return path.split('/').map(encodeURIComponent).join('/');
}

async function sign(request: Request, env: Env, url: URL) {
  const body = (await request.json().catch(() => null)) as { paths?: unknown; expiresIn?: unknown } | null;
  const paths = Array.isArray(body?.paths) ? (body.paths as unknown[]).filter((p): p is string => typeof p === 'string') : [];
  if (!paths.length || paths.length > 1000) return fail(400, 'Give 1 to 1000 paths');
  const expiresIn = Math.min(Math.max(Number(body?.expiresIn) || 3600, 60), 7 * 24 * 60 * 60);
  const ok = await allowed(request, env, 'timelapses', paths, 'read');
  if (ok instanceof Response) return ok;
  const expires = Math.floor(Date.now() / 1000) + expiresIn;
  const urls = await Promise.all(paths.map(async (path, i) => {
    if (!ok[i] || !validPath(path)) return null;
    const signature = await hmac(env, `${path}:${expires}`);
    return `${url.origin}/o/timelapses/${encodePath(path)}?e=${expires}&s=${signature}`;
  }));
  return json({ urls });
}

async function signatureOk(env: Env, url: URL, path: string) {
  const expires = Number(url.searchParams.get('e'));
  const signature = url.searchParams.get('s');
  if (!signature || !Number.isFinite(expires) || expires < Date.now() / 1000) return false;
  const expected = await hmac(env, `${path}:${expires}`);
  if (expected.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}

// ---------- Downloads (with byte ranges: iPhones play videos a range at a time) ----------

function parseRange(header: string | null): R2Range | undefined {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!match || (!match[1] && !match[2])) return undefined;
  if (!match[1]) return { suffix: Number(match[2]) };
  const offset = Number(match[1]);
  return match[2] ? { offset, length: Number(match[2]) - offset + 1 } : { offset };
}

async function serve(request: Request, env: Env, url: URL, bucket: string, path: string) {
  if (!PUBLIC_BUCKETS.has(bucket) && !(await signatureOk(env, url, path))) return fail(403, 'This link has run out or isn’t yours');
  const key = `${bucket}/${path}`;
  const range = parseRange(request.headers.get('Range'));
  const object = await env.MEDIA.get(key, { range, onlyIf: request.headers });
  if (!object) return fail(404, 'Not found');

  const headers = new Headers(CORS);
  object.writeHttpMetadata(headers);
  headers.set('ETag', object.httpEtag);
  headers.set('Accept-Ranges', 'bytes');
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', PUBLIC_BUCKETS.has(bucket) ? 'public, max-age=31536000' : 'private, max-age=31536000');
  // (a signed link is a link to one unchanging file, so a phone may keep it)

  if (!('body' in object)) return new Response(null, { status: 304, headers }); // If-None-Match matched
  if (range && object.range) {
    const r = object.range as { offset?: number; length?: number; suffix?: number };
    const offset = r.suffix !== undefined ? object.size - r.suffix : (r.offset ?? 0);
    const length = r.suffix !== undefined ? r.suffix : (r.length ?? object.size - offset);
    if (offset >= object.size) return new Response(null, { status: 416, headers: { ...CORS, 'Content-Range': `bytes */${object.size}` } });
    headers.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${object.size}`);
    headers.set('Content-Length', String(length));
    return new Response(request.method === 'HEAD' ? null : object.body, { status: 206, headers });
  }
  headers.set('Content-Length', String(object.size));
  return new Response(request.method === 'HEAD' ? null : object.body, { headers });
}

// ---------- Uploads, deletes, lists ----------

function checkType(bucket: string, contentType: string | null) {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase();
  return BUCKETS[bucket].types.includes(type) ? type : null;
}

function cacheControl(request: Request) {
  const header = request.headers.get('Cache-Control');
  const seconds = Number(header?.match(/max-age=(\d+)/)?.[1] ?? header);
  return Number.isFinite(seconds) && seconds > 0 ? `max-age=${Math.round(seconds)}` : 'no-cache';
}

async function put(request: Request, env: Env, bucket: string, path: string) {
  const type = checkType(bucket, request.headers.get('Content-Type'));
  if (!type) return fail(415, 'That kind of file can’t go here');
  const size = Number(request.headers.get('Content-Length'));
  if (Number.isFinite(size) && size > BUCKETS[bucket].maxBytes) return fail(413, 'The file is too big');
  const denied = await allowedOne(request, env, bucket, path, 'write');
  if (denied) return denied;
  const body = await request.arrayBuffer();
  if (body.byteLength > BUCKETS[bucket].maxBytes) return fail(413, 'The file is too big');
  await env.MEDIA.put(`${bucket}/${path}`, body, { httpMetadata: { contentType: type, cacheControl: cacheControl(request) } });
  return json({ path, size: body.byteLength });
}

async function remove(request: Request, env: Env, bucket: string) {
  const body = (await request.json().catch(() => null)) as { paths?: unknown } | null;
  const paths = Array.isArray(body?.paths) ? (body.paths as unknown[]).filter((p): p is string => typeof p === 'string' && validPath(p)) : [];
  if (!paths.length) return json({ removed: [] });
  if (paths.length > 1000) return fail(400, 'At most 1000 at a time');
  const ok = await allowed(request, env, bucket, paths, 'delete');
  if (ok instanceof Response) return ok;
  const removed = paths.filter((_, i) => ok[i]);
  if (removed.length) await env.MEDIA.delete(removed.map((p) => `${bucket}/${p}`));
  return json({ removed });
}

async function list(request: Request, env: Env, bucket: string, folder: string) {
  if (!validPath(folder)) return fail(400, 'Bad folder');
  // asked about a file in the folder: the rules are by folder
  const denied = await allowedOne(request, env, bucket, `${folder}/x`, 'list');
  if (denied) return denied;
  const prefix = `${bucket}/${folder}/`;
  const names: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await env.MEDIA.list({ prefix, delimiter: '/', cursor, limit: 1000 });
    names.push(...page.objects.map((o) => o.key.slice(prefix.length)));
    names.push(...page.delimitedPrefixes.map((p) => p.slice(prefix.length).replace(/\/$/, '')));
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor && names.length < 10000);
  return json({ names });
}

// ---------- Uploads in parts (the timelapse video uploads while it's being made) ----------

async function multipart(request: Request, env: Env, url: URL, bucket: string, path: string) {
  const key = `${bucket}/${path}`;
  const uploadId = url.searchParams.get('uploadId');
  const denied = await allowedOne(request, env, bucket, path, 'write');
  if (denied) return denied;

  if (request.method === 'POST' && !uploadId) {
    const type = checkType(bucket, request.headers.get('Content-Type'));
    if (!type) return fail(415, 'That kind of file can’t go here');
    const upload = await env.MEDIA.createMultipartUpload(key, { httpMetadata: { contentType: type, cacheControl: cacheControl(request) } });
    return json({ uploadId: upload.uploadId });
  }
  if (!uploadId) return fail(400, 'No uploadId');
  const upload = env.MEDIA.resumeMultipartUpload(key, uploadId);

  if (request.method === 'PUT') {
    const part = Number(url.searchParams.get('part'));
    if (!Number.isInteger(part) || part < 1 || part > 100) return fail(400, 'Bad part number');
    const body = await request.arrayBuffer();
    if (body.byteLength > BUCKETS[bucket].maxBytes) return fail(413, 'The file is too big');
    const uploaded = await upload.uploadPart(part, body);
    return json({ partNumber: uploaded.partNumber, etag: uploaded.etag });
  }
  if (request.method === 'POST' && url.searchParams.has('complete')) {
    const body = (await request.json().catch(() => null)) as { parts?: R2UploadedPart[] } | null;
    if (!body?.parts?.length) return fail(400, 'No parts');
    const object = await upload.complete(body.parts);
    if (object.size > BUCKETS[bucket].maxBytes) {
      await env.MEDIA.delete(key);
      return fail(413, 'The file is too big');
    }
    return json({ path, size: object.size });
  }
  if (request.method === 'DELETE') {
    await upload.abort().catch(() => {});
    return json({ aborted: true });
  }
  return fail(404, 'Not found');
}
