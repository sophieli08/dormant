// Timelapse photos are kept in the browser's own storage (IndexedDB), one entry per photo, so
// nothing is lost if the tab is closed or reloaded mid-session. Nothing is uploaded unless you
// tap "Share with friends".

type Frame = { sessionId: string; time: number; blob: Blob };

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

/** Saves one photo. Throws a QuotaExceededError when the browser has no room left. */
export async function saveFrameBlob(sessionId: string, blob: Blob) {
  const tx = (await db()).transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put({ sessionId, time: Date.now(), blob } satisfies Frame);
  await done(tx);
}

// Links to the photos (blob: URLs) handed out per session, freed when the list is asked for again
const handedOut = new Map<string, string[]>();

/** A session's local photos, in playback order. */
export async function readFrameBlobs(sessionId: string): Promise<Blob[]> {
  if (typeof indexedDB === 'undefined') return [];
  const store = (await db()).transaction(STORE).objectStore(STORE);
  const frames = await new Promise<Frame[]>((resolve, reject) => {
    const req = store.getAll(range(sessionId));
    req.onsuccess = () => resolve(req.result as Frame[]);
    req.onerror = () => reject(req.error);
  });
  return frames.map((frame) => frame.blob);
}

/** Links to a session's photos, in order. Empty if there's no timelapse (or the browser can't store one). */
export async function listFrameUrls(sessionId: string): Promise<string[]> {
  const frames = await readFrameBlobs(sessionId);
  handedOut.get(sessionId)?.forEach(URL.revokeObjectURL);
  const urls = frames.map((frame) => URL.createObjectURL(frame));
  handedOut.set(sessionId, urls);
  return urls;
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

/** Deletes every other photo of a session (the 2nd, 4th, 6th...), halving it. Returns how many are left. */
export async function thinFrames(sessionId: string): Promise<number> {
  const tx = (await db()).transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  let left = 0;
  // delete right in the callback: the transaction closes once nothing more is asked of it
  const req = store.getAllKeys(range(sessionId));
  req.onsuccess = () => {
    req.result.forEach((k, i) => i % 2 === 1 && store.delete(k));
    left = Math.ceil(req.result.length / 2);
  };
  await done(tx);
  return left;
}

export async function deleteFrames(sessionId: string) {
  if (typeof indexedDB === 'undefined') return;
  const tx = (await db()).transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(range(sessionId));
  await done(tx);
  handedOut.get(sessionId)?.forEach(URL.revokeObjectURL);
  handedOut.delete(sessionId);
}

/** Asks the browser not to clear the photos when the phone runs low on space (it may say no). */
export function keepStorage() {
  navigator.storage?.persist?.().catch(() => {});
}
