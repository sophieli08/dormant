import { CAPTURE_MS, LEGACY_FPS, MAX_FRAMES, PLAYBACK_FPS, type FrameSequence } from './timelapseMedia';

type Frame = { sessionId: string; time: number; blob: Blob; interval?: number; count?: number; fps?: number };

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
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// Compare the capture time, thin the old sequence, and append the new picture in one transaction.
// The newest record carries the cadence through reloads and serializes competing camera tabs.
export async function appendFrame(sessionId: string, time: number, blob: Blob, legacyInterval: number) {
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
      store.put({ sessionId, time, blob, interval: every, count: count + 1, fps } satisfies Frame);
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

export async function readFrames(sessionId: string): Promise<FrameSequence> {
  if (typeof indexedDB === 'undefined') return { frames: [], fps: PLAYBACK_FPS };
  const store = (await db()).transaction(STORE).objectStore(STORE);
  const frames = await new Promise<Frame[]>((resolve, reject) => {
    const req = store.getAll(range(sessionId));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return { frames: frames.map((frame) => frame.blob), fps: frames[frames.length - 1]?.fps ?? LEGACY_FPS };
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

/** Asks the browser not to clear the photos when the phone runs low on space (it may say no). */
export function keepStorage() {
  navigator.storage?.persist?.().catch(() => {});
}
