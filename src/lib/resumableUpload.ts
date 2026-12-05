import { supabase } from './supabase';

// Uploading a file while it's still being made (the timelapse video while it encodes), with
// Supabase Storage's resumable uploads (the TUS protocol: https://tus.io/protocols/resumable-upload).
// The size isn't known until the end ("Upload-Defer-Length"), so the file goes up in 6 MB pieces
// as soon as each one is ready, and the last piece says how big the whole file was.
// A piece that fails (the phone dropped off wifi, or iOS paused the app) is retried from where the
// server says it got to.
//
//   const upload = await startUpload('timelapses', 'me/session/clip.mp4', 'video/mp4', signal);
//   await upload.push(bytes);   // as many times as needed, in order
//   await upload.finish();      // sends the rest; the file is in Storage after this

const URL_BASE = process.env.EXPO_PUBLIC_SUPABASE_URL;
const API_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY!;
const PIECE = 6 * 1024 * 1024; // Supabase wants 6 MB pieces (all but the last)
const AHEAD = 2;               // pieces waiting to upload before the encoder is asked to wait
const TRIES = 5;

const b64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

async function authHeaders() {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error('You are logged out');
  return { Authorization: `Bearer ${token}`, apikey: API_KEY, 'Tus-Resumable': '1.0.0' };
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function startUpload(bucket: string, path: string, contentType: string, signal?: AbortSignal) {
  const response = await fetch(`${URL_BASE}/storage/v1/upload/resumable`, {
    method: 'POST',
    signal,
    headers: {
      ...(await authHeaders()),
      'Upload-Defer-Length': '1',
      'Upload-Metadata': [
        `bucketName ${b64(bucket)}`,
        `objectName ${b64(path)}`,
        `contentType ${b64(contentType)}`,
        `cacheControl ${b64(String(7 * 24 * 60 * 60))}`, // a week: phones keep it (feed links last that long)
      ].join(','),
      'x-upsert': 'true',
    },
  });
  const location = response.headers.get('Location');
  if (!response.ok || !location) throw new Error(`Upload didn't start (${response.status})`);
  return new StreamingUpload(new URL(location, URL_BASE).toString(), signal);
}

class StreamingUpload {
  private buffered: Uint8Array[] = [];
  private bufferedBytes = 0;
  private sent = 0;          // bytes the server has
  private queued = 0;        // pieces handed to the queue, not uploaded yet
  private queue: Promise<void> = Promise.resolve();
  private failure: unknown;

  constructor(private url: string, private signal?: AbortSignal) {}

  /** Adds bytes to the end of the file. Waits only when the upload is well behind. */
  async push(bytes: Uint8Array) {
    if (this.failure) throw this.failure;
    this.buffered.push(bytes.slice()); // the encoder may reuse its buffer
    this.bufferedBytes += bytes.byteLength;
    while (this.bufferedBytes >= PIECE) this.send(this.take(PIECE), false);
    while (this.queued > AHEAD && !this.failure) await this.queue.catch(() => {});
    if (this.failure) throw this.failure;
  }

  /** Sends what's left and closes the file. */
  async finish() {
    if (this.failure) throw this.failure;
    this.send(this.take(this.bufferedBytes), true);
    await this.queue;
  }

  /** Stops and deletes what was uploaded so far. */
  async cancel() {
    this.failure ??= new Error('Upload cancelled');
    await fetch(this.url, { method: 'DELETE', headers: await authHeaders() }).catch(() => {});
  }

  private take(n: number) {
    const piece = new Uint8Array(n);
    let filled = 0;
    while (filled < n) {
      const first = this.buffered[0];
      const use = Math.min(first.byteLength, n - filled);
      piece.set(first.subarray(0, use), filled);
      filled += use;
      if (use === first.byteLength) this.buffered.shift();
      else this.buffered[0] = first.subarray(use);
    }
    this.bufferedBytes -= n;
    return piece;
  }

  private send(piece: Uint8Array, last: boolean) {
    this.queued++; // pieces go one after another, so `sent` is exact when each one starts
    this.queue = this.queue.then(async () => {
      try {
        await this.patch(piece, last);
      } catch (error) {
        this.failure ??= error;
        throw error;
      } finally {
        this.queued--;
      }
    });
    this.queue.catch(() => {}); // seen by push / finish
  }

  // Uploads one piece starting at this.sent. On a failure, asks the server how much it has and
  // sends the rest of the piece from there.
  private async patch(piece: Uint8Array, last: boolean) {
    const pieceStart = this.sent;
    for (let attempt = 1; ; attempt++) {
      this.signal?.throwIfAborted();
      const from = this.sent - pieceStart; // what the server already has of this piece
      try {
        const response = await fetch(this.url, {
          method: 'PATCH',
          signal: this.signal,
          headers: {
            ...(await authHeaders()),
            'Content-Type': 'application/offset+octet-stream',
            'Upload-Offset': String(this.sent),
            ...(last ? { 'Upload-Length': String(pieceStart + piece.byteLength) } : {}),
          },
          body: piece.subarray(from) as BodyInit,
        });
        if (response.ok) {
          this.sent = Number(response.headers.get('Upload-Offset') ?? pieceStart + piece.byteLength);
          if (this.sent >= pieceStart + piece.byteLength) return;
          continue; // the server took part of it: send the rest
        }
        if (response.status < 500 && response.status !== 409 && response.status !== 423) {
          throw Object.assign(new Error(`Upload failed (${response.status})`), { final: true });
        }
      } catch (error) {
        if ((error as { final?: boolean }).final || this.signal?.aborted || attempt >= TRIES) throw error;
      }
      if (attempt >= TRIES) throw new Error('Upload failed');
      await pause(500 * 2 ** attempt);
      await this.resync();
    }
  }

  // How much of the file the server really has (after a dropped connection)
  private async resync() {
    const response = await fetch(this.url, { method: 'HEAD', signal: this.signal, headers: await authHeaders() }).catch(() => null);
    const offset = Number(response?.headers.get('Upload-Offset'));
    if (response?.ok && Number.isFinite(offset)) this.sent = offset;
  }
}
