import { supabase } from './supabase';

// Photos and videos live on Cloudflare R2, behind a small Worker (workers/media), not in Supabase
// Storage: Supabase's free plan ran out of bandwidth, and R2 doesn't charge for downloads.
// `media.from(bucket)` works like `supabase.storage.from(bucket)` (the same methods and answers),
// so code that used Storage only changes the word. Who may do what is still decided by the
// database (public.media_allowed, 20261212000116_media_on_r2.sql).

export const MEDIA_URL = (process.env.EXPO_PUBLIC_MEDIA_URL || 'https://dormant-media.dormant-media.workers.dev').replace(/\/$/, '');

type MediaError = Error & { statusCode?: number };
type Body = Blob | ArrayBuffer | Uint8Array | string;
type Answer<T> = { data: T; error: null } | { data: null; error: MediaError };

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

export async function mediaAuth(): Promise<Record<string, string>> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw Object.assign(new Error('You are logged out'), { statusCode: 401 });
  return { Authorization: `Bearer ${token}` };
}

async function call<T>(path: string, init: RequestInit = {}): Promise<Answer<T>> {
  try {
    const response = await fetch(`${MEDIA_URL}${path}`, { ...init, headers: { ...(await mediaAuth()), ...(init.headers as Record<string, string>) } });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error: MediaError = new Error((body as { error?: string }).error || `Storage error (${response.status})`);
      error.statusCode = response.status;
      return { data: null, error };
    }
    return { data: body as T, error: null };
  } catch (e) {
    return { data: null, error: e as MediaError };
  }
}

function from(bucket: string) {
  return {
    /** The file's link (public buckets: avatars, group-photos, spot-photos). */
    getPublicUrl(path: string) {
      return { data: { publicUrl: `${MEDIA_URL}/o/${bucket}/${encodePath(path)}` } };
    },

    /** Uploads (replacing a file already there). cacheControl: seconds a phone may keep it. */
    async upload(path: string, body: Body, options: { contentType?: string; cacheControl?: string; upsert?: boolean } = {}) {
      const contentType = options.contentType || (body instanceof Blob && body.type) || 'application/octet-stream';
      const headers: Record<string, string> = { 'Content-Type': contentType };
      if (options.cacheControl) headers['Cache-Control'] = `max-age=${options.cacheControl}`;
      const answer = await call<{ path: string }>(`/o/${bucket}/${encodePath(path)}`, { method: 'PUT', headers, body: body as BodyInit });
      return answer.error ? answer : { data: { path, fullPath: `${bucket}/${path}` }, error: null };
    },

    /** Deletes files (those you may; others are left). */
    async remove(paths: string[]) {
      const answer = await call<{ removed: string[] }>(`/delete/${bucket}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths }),
      });
      return answer.error ? answer : { data: answer.data.removed.map((name) => ({ name })), error: null };
    },

    /** What's in a folder: file names and subfolder names (paged like Storage's list). */
    async list(folder: string, options: { limit?: number; offset?: number } = {}) {
      const answer = await call<{ names: string[] }>(`/list/${bucket}/${encodePath(folder)}`);
      if (answer.error) return answer;
      const offset = options.offset ?? 0;
      const names = answer.data.names.slice(offset, offset + (options.limit ?? 100));
      return { data: names.map((name) => ({ name })), error: null };
    },

    /** Links that work for `expiresIn` seconds (timelapses), null where you may not watch. */
    async createSignedUrls(paths: string[], expiresIn: number) {
      if (bucket !== 'timelapses') throw new Error('Only timelapses need signed links');
      const answer = await call<{ urls: (string | null)[] }>('/sign', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ paths, expiresIn }),
      });
      if (answer.error) return answer;
      return {
        data: paths.map((path, i) => ({ path, signedUrl: answer.data.urls[i] ?? null, error: answer.data.urls[i] ? null : 'Not allowed' })),
        error: null,
      };
    },

    async createSignedUrl(path: string, expiresIn: number) {
      const answer = await this.createSignedUrls([path], expiresIn);
      if (answer.error) return answer;
      const signedUrl = answer.data[0]?.signedUrl;
      if (!signedUrl) return { data: null, error: Object.assign(new Error('Not allowed'), { statusCode: 403 }) as MediaError };
      return { data: { signedUrl }, error: null };
    },
  };
}

export const media = { from };

/** For uploads in parts (resumableUpload.ts): the Worker's multipart endpoints. */
export async function mediaMultipart<T>(bucket: string, path: string, query: string, init: RequestInit): Promise<{ response: Response; body: T }> {
  const response = await fetch(`${MEDIA_URL}/mpu/${bucket}/${encodePath(path)}${query}`, {
    ...init,
    headers: { ...(await mediaAuth()), ...(init.headers as Record<string, string>) },
  });
  const body = (await response.json().catch(() => ({}))) as T;
  return { response, body };
}
