import { mediaMultipart } from './media';

// Uploading a file while it's still being made (the timelapse video while it encodes), as an R2
// upload in parts (workers/media: /mpu). The size isn't known until the end, so the file goes up in
// 6 MB parts as soon as each one is ready (R2 wants every part but the last the same size, 5 MB or
// more), and the last part is whatever is left. A part that fails (the phone dropped off wifi, or
// iOS paused the app) is sent again.
//
//   const upload = await startUpload('timelapses', 'me/session/clip.mp4', 'video/mp4', signal);
//   await upload.push(bytes);   // as many times as needed, in order
//   await upload.finish();      // sends the rest; the file is in storage after this

const PIECE = 6 * 1024 * 1024;
const AHEAD = 2;               // parts waiting to upload before the encoder is asked to wait
const TRIES = 5;
const CACHE = String(365 * 24 * 60 * 60); // a year: a posted video doesn't change

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function startUpload(bucket: string, path: string, contentType: string, signal?: AbortSignal) {
  const { response, body } = await mediaMultipart<{ uploadId?: string }>(bucket, path, '', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': contentType, 'Cache-Control': `max-age=${CACHE}` },
  });
  if (!response.ok || !body.uploadId) throw new Error(`Upload didn't start (${response.status})`);
  return new StreamingUpload(bucket, path, body.uploadId, signal);
}

class StreamingUpload {
  private buffered: Uint8Array[] = [];
  private bufferedBytes = 0;
  private parts: { partNumber: number; etag: string }[] = [];
  private nextPart = 1;
  private queued = 0;        // parts handed to the queue, not uploaded yet
  private queue: Promise<void> = Promise.resolve();
  private failure: unknown;

  constructor(private bucket: string, private path: string, private uploadId: string, private signal?: AbortSignal) {}

  private query(extra = '') {
    return `?uploadId=${encodeURIComponent(this.uploadId)}${extra}`;
  }

  /** Adds bytes to the end of the file. Waits only when the upload is well behind. */
  async push(bytes: Uint8Array) {
    if (this.failure) throw this.failure;
    this.buffered.push(bytes.slice()); // the encoder may reuse its buffer
    this.bufferedBytes += bytes.byteLength;
    while (this.bufferedBytes >= PIECE) this.send(this.take(PIECE));
    while (this.queued > AHEAD && !this.failure) await this.queue.catch(() => {});
    if (this.failure) throw this.failure;
  }

  /** Sends what's left and puts the file together. */
  async finish() {
    if (this.failure) throw this.failure;
    if (this.bufferedBytes > 0 || this.nextPart === 1) this.send(this.take(this.bufferedBytes));
    await this.queue;
    this.signal?.throwIfAborted();
    const { response, body } = await mediaMultipart<{ error?: string }>(this.bucket, this.path, this.query('&complete'), {
      method: 'POST',
      signal: this.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ parts: this.parts }),
    });
    if (!response.ok) throw new Error(`Upload failed (${response.status}${body.error ? `: ${body.error}` : ''})`);
  }

  /** Stops and deletes what was uploaded so far. */
  async cancel() {
    this.failure ??= new Error('Upload cancelled');
    await mediaMultipart(this.bucket, this.path, this.query(), { method: 'DELETE' }).catch(() => {});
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

  private send(piece: Uint8Array) {
    const partNumber = this.nextPart++;
    this.queued++; // parts go one after another, in order
    this.queue = this.queue.then(async () => {
      try {
        await this.upload(partNumber, piece);
      } catch (error) {
        this.failure ??= error;
        throw error;
      } finally {
        this.queued--;
      }
    });
    this.queue.catch(() => {}); // seen by push / finish
  }

  // Uploads one part; on a failure, tries the whole part again (a part can be sent more than once)
  private async upload(partNumber: number, piece: Uint8Array) {
    for (let attempt = 1; ; attempt++) {
      this.signal?.throwIfAborted();
      try {
        const { response, body } = await mediaMultipart<{ etag?: string }>(this.bucket, this.path, this.query(`&part=${partNumber}`), {
          method: 'PUT',
          signal: this.signal,
          headers: { 'Content-Type': 'application/octet-stream' },
          body: piece as BodyInit,
        });
        if (response.ok && body.etag) {
          this.parts.push({ partNumber, etag: body.etag });
          return;
        }
        if (response.status < 500 && response.status !== 408 && response.status !== 429) {
          throw Object.assign(new Error(`Upload failed (${response.status})`), { final: true });
        }
      } catch (error) {
        if ((error as { final?: boolean }).final || this.signal?.aborted || attempt >= TRIES) throw error;
      }
      if (attempt >= TRIES) throw new Error('Upload failed');
      await pause(500 * 2 ** attempt);
    }
  }
}
