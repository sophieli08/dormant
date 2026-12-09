import { CAPTURE_MS, LEGACY_FPS, MAX_FRAMES, PLAYBACK_FPS, type FrameSequence, type StoredFrame } from './timelapseMedia';

type Frame = { sessionId: string; time: number; blob: Blob | ArrayBuffer; interval?: number; count?: number; fps?: number };

const DB_NAME = 'dormant-timelapse';
const STORE = 'frames'; // key: [sessionId, time taken]

let opening: Promise<IDBDatabase> | undefined;

function db(): Promise<IDBDatabase> {
  opening ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: ['sessionId', 'time'] });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => {
      opening = undefined; // try again next time
      reject(req.error);
    };
  });
  return opening;
}

// every photo of one session, oldest first
const range = (sessionId: string) => IDBKeyRange.bound([sessionId, 0], [sessionId, Number.MAX_SAFE_INTEGER]);

function done(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    // Request errors bubble before tx.error is set, including storage quota failures.
    tx.onerror = (event) => reject((event.target as IDBRequest).error ?? tx.error);
    tx.onabort = () => reject(tx.error ?? new Error('Couldn’t store the timelapse.'));
  });
}

// Compare the capture time, thin the old sequence, and append the new picture in one transaction.
// The newest record carries the cadence through reloads and serializes competing camera tabs.
export async function appendFrame(sessionId: string, time: number, blob: Blob, legacyInterval: number) {
  // WebKit can reject Blob writes in ephemeral storage. JPEG bytes work in both storage modes.
  const bytes = await blob.arrayBuffer();
  const tx = (await db()).transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const session = range(sessionId);
  let nextTime = time + CAPTURE_MS;
  const latest = store.openCursor(session, 'prev');
  latest.onsuccess = () => {
    const last = latest.result?.value as Frame | undefined;
    const interval = last?.interval ?? (last ? legacyInterval : CAPTURE_MS);
    if (last && time < last.time + interval - 4) {
      nextTime = last.time + interval;
      return;
    }
    const fps = last ? last.fps ?? LEGACY_FPS : PLAYBACK_FPS;
    function put(count: number, every: number) {
      store.put({ sessionId, time, blob: bytes, interval: every, count: count + 1, fps } satisfies Frame);
      nextTime = time + every;
    }
    if (!last || (last.count !== undefined && last.count < MAX_FRAMES)) {
      put(last?.count ?? 0, interval);
      return;
    }
    const keys = store.getAllKeys(session);
    keys.onsuccess = () => {
      if (keys.result.length < MAX_FRAMES) return put(keys.result.length, interval);
      keys.result.forEach((key, index) => { if (index % 2) store.delete(key); });
      put(Math.ceil(keys.result.length / 2), interval * 2);
    };
  };
  await done(tx);
  return nextTime;
}

/** A session's photos, oldest first. Only their keys are read here: each photo is read from the
 *  browser when it's about to be shown or encoded (a long session is 100+ MB of photos; reading them
 *  all up front froze phones). */
export async function readFrames(sessionId: string): Promise<FrameSequence> {
  if (typeof indexedDB === 'undefined') return { frames: [], fps: PLAYBACK_FPS };
  opened.add(sessionId);
  const store = (await db()).transaction(STORE).objectStore(STORE);
  const [keys, last] = await Promise.all([
    request(store.getAllKeys(range(sessionId))).then((k) => k as [string, number][]),
    request<IDBCursorWithValue | null>(store.openCursor(range(sessionId), 'prev')).then((c) => c?.value as Frame | undefined),
  ]);
  return {
    frames: keys.map(storedFrame),
    fps: last?.fps ?? LEGACY_FPS,
    spanMs: keys.length ? keys[keys.length - 1][1] - keys[0][1] : 0,
  };
}

// Sessions whose photos a screen has open this visit: they're read as they play, so they aren't
// cleared away automatically (after posting) until the next visit
const opened = new Set<string>();
export const openThisVisit = (sessionId: string) => opened.has(sessionId);

function storedFrame(key: [string, number]): StoredFrame {
  return {
    async read() {
      const store = (await db()).transaction(STORE).objectStore(STORE);
      const row = await request<Frame | undefined>(store.get(key));
      if (!row) throw new Error('This photo isn’t on this device anymore.');
      return row.blob instanceof Blob ? row.blob : new Blob([row.blob], { type: 'image/jpeg' });
    },
  };
}

function request<T>(req: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** How many photos a session has (without loading them). */
export async function countFrames(sessionId: string): Promise<number> {
  if (typeof indexedDB === 'undefined') return 0;
  const store = (await db()).transaction(STORE).objectStore(STORE);
  return new Promise((resolve, reject) => {
    const req = store.count(range(sessionId));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteFrames(sessionId: string) {
  if (typeof indexedDB === 'undefined') return;
  const tx = (await db()).transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(range(sessionId));
  await done(tx);
}

/** Every session that has photos in this browser (one key per session, without loading photos). */
export async function localTimelapseSessions(): Promise<string[]> {
  if (typeof indexedDB === 'undefined') return [];
  const store = (await db()).transaction(STORE).objectStore(STORE);
  return new Promise((resolve, reject) => {
    const ids: string[] = [];
    const req = store.openKeyCursor();
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return resolve(ids);
      const id = (cursor.key as [string, number])[0];
      ids.push(id); // (staged-… keys too: your other device's photos for a session, see frameSync.ts)
      cursor.continue([id, Number.MAX_SAFE_INTEGER]); // straight to the next session
    };
  });
}

/** Asks the browser not to clear the photos when the phone runs low on space (it may say no). */
export function keepStorage() {
  navigator.storage?.persist?.().catch(() => {});
}

// ---------- Moving a timelapse between devices (handoff.ts) ----------

/** The newest photo's capture time and cadence, and how many there are: what another device needs to carry on. */
export async function frameInfo(sessionId: string): Promise<{ count: number; lastTime: number; interval: number; fps: number } | null> {
  if (typeof indexedDB === 'undefined') return null;
  const store = (await db()).transaction(STORE).objectStore(STORE);
  const [last, count] = await Promise.all([
    new Promise<Frame | undefined>((resolve, reject) => {
      const req = store.openCursor(range(sessionId), 'prev');
      req.onsuccess = () => resolve(req.result?.value as Frame | undefined);
      req.onerror = () => reject(req.error);
    }),
    new Promise<number>((resolve, reject) => {
      const req = store.count(range(sessionId));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }),
  ]);
  if (!last) return null;
  return { count, lastTime: last.time, interval: last.interval ?? CAPTURE_MS, fps: last.fps ?? LEGACY_FPS };
}

/** Before bringing photos over: drops any here from up to `end` (left from an earlier handoff, or
 *  the second this device's camera overlapped the other's), so the two parts don't interleave. */
export async function dropFramesUpTo(sessionId: string, end: number, keep?: Set<number>) {
  const tx = (await db()).transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const upTo = IDBKeyRange.bound([sessionId, 0], [sessionId, end]);
  if (!keep) store.delete(upTo);
  else {
    // keep: photos that already count (brought over earlier): only the others go
    const keys = store.getAllKeys(upTo);
    keys.onsuccess = () => (keys.result as [string, number][]).forEach((k) => { if (!keep.has(k[1])) store.delete(k); });
  }
  await done(tx);
}

/** Writes photos brought over from another device (a few at a time, so they're never all in memory). */
export async function writeImportedFrames(sessionId: string, rows: { time: number; bytes: Uint8Array }[], interval: number, fps: number) {
  const tx = (await db()).transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  rows.forEach((r) => store.put({ sessionId, time: r.time, blob: copy(r.bytes), interval, fps } satisfies Frame));
  await done(tx);
}

// its own ArrayBuffer, exactly the photo's bytes (a view may share a bigger buffer)
function copy(bytes: Uint8Array): ArrayBuffer {
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
}

/** Every photo's time, oldest first (without loading the photos). */
export async function frameTimes(sessionId: string): Promise<number[]> {
  if (typeof indexedDB === 'undefined') return [];
  const store = (await db()).transaction(STORE).objectStore(STORE);
  const keys = (await request(store.getAllKeys(range(sessionId)))) as [string, number][];
  return keys.map((k) => k[1]);
}

/** Up to `limit` photos taken after `after`, oldest first, with their bytes (to send to your other device). */
export async function framesAfter(sessionId: string, after: number, limit: number): Promise<{ time: number; bytes: Uint8Array }[]> {
  if (typeof indexedDB === 'undefined') return [];
  const store = (await db()).transaction(STORE).objectStore(STORE);
  const rows = (await request(store.getAll(IDBKeyRange.bound([sessionId, after], [sessionId, Number.MAX_SAFE_INTEGER], true), limit))) as Frame[];
  return Promise.all(rows.map(async (r) => ({ time: r.time, bytes: new Uint8Array(r.blob instanceof Blob ? await r.blob.arrayBuffer() : r.blob) })));
}

/** Moves every photo of one key to another (your other device's photos, kept aside until you take
 *  the timelapse over, become this session's), in batches. keep: only these times; the rest are dropped. */
export async function moveFrames(from: string, to: string, keep?: Set<number>) {
  for (;;) {
    const tx = (await db()).transaction(STORE, 'readwrite');
    const store = tx.objectStore(STORE);
    const rows = (await request(store.getAll(range(from), 200))) as Frame[];
    rows.forEach((r) => {
      store.delete([from, r.time]);
      if (!keep || keep.has(r.time)) store.put({ ...r, sessionId: to });
    });
    await done(tx);
    if (rows.length < 200) return;
  }
}

/** After the other device's photos are in: one continuous timelapse. The photos this device took
 *  meanwhile are thinned to the other device's cadence, the whole thing is halved while it's over
 *  the limit (like appendFrame), and the newest photo carries the count and cadence from now on. */
export async function settleImport(sessionId: string, importedEnd: number, importedInterval: number, fps: number) {
  const tx = (await db()).transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const req = store.getAllKeys(range(sessionId));
  req.onsuccess = () => {
    let keys = req.result as [string, number][];
    let interval = importedInterval;
    // this device's own photos since: keep one per `interval`, as if the other device had carried on
    let lastKept = importedEnd;
    keys = keys.filter((key) => {
      const time = key[1];
      if (time <= importedEnd) return true;
      if (time >= lastKept + interval - 4) {
        lastKept = time;
        return true;
      }
      store.delete(key);
      return false;
    });
    while (keys.length > MAX_FRAMES) {
      keys = keys.filter((key, index) => {
        if (index % 2) store.delete(key);
        return !(index % 2);
      });
      interval *= 2;
    }
    const newest = keys[keys.length - 1];
    if (!newest) return;
    const last = store.get(newest);
    last.onsuccess = () => {
      if (last.result) store.put({ ...(last.result as Frame), count: keys.length, interval, fps });
    };
  };
  await done(tx);
}
