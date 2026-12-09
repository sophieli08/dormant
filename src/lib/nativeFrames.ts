// The iOS app's timelapse photos: the same photo sequence webFrames.ts keeps in the browser's
// IndexedDB, kept here as JPEG files in the app's own storage instead. One folder per session
// (timelapse/<session id>/), one file per photo named after when it was taken, and meta.json with what
// the browser keeps on its newest photo: how often a photo is kept, how many there are, and the fps.
// webFrames.native.ts hands these to the rest of the app under webFrames' names;
// TimelapseCamera.native.tsx adds photos with saveFrame.
import { Directory, File, Paths } from 'expo-file-system';
import { CAPTURE_MS, LEGACY_FPS, MAX_FRAMES, PLAYBACK_FPS, type FrameSequence } from './timelapseMedia';

type Meta = { interval: number; count: number; fps: number };

const root = () => new Directory(Paths.document, 'timelapse');
const folder = (sessionId: string) => new Directory(Paths.document, 'timelapse', sessionId);
const photo = (sessionId: string, time: number) => new File(folder(sessionId), `${time}.jpg`);
const metaFile = (sessionId: string) => new File(folder(sessionId), 'meta.json');

// Each session's photo times, oldest first: read from the folder once, then kept up to date here
const timesCache = new Map<string, number[]>();
function times(sessionId: string): number[] {
  const known = timesCache.get(sessionId);
  if (known) return known;
  const dir = folder(sessionId);
  const list = dir.exists
    ? dir.list()
      .map((entry) => (entry instanceof File && entry.name.endsWith('.jpg') ? Number(entry.name.slice(0, -4)) : NaN))
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
    : [];
  timesCache.set(sessionId, list);
  return list;
}

function readMeta(sessionId: string): Meta | null {
  try {
    const file = metaFile(sessionId);
    return file.exists ? (JSON.parse(file.textSync()) as Meta) : null;
  } catch {
    return null;
  }
}

function writeMeta(sessionId: string, meta: Meta) {
  const file = metaFile(sessionId);
  if (!file.exists) file.create({ intermediates: true });
  file.write(JSON.stringify(meta));
}

function ensureFolder(sessionId: string) {
  const dir = folder(sessionId);
  if (!dir.exists) dir.create({ intermediates: true });
}

function remove(sessionId: string, time: number) {
  try { photo(sessionId, time).delete(); } catch { /* already gone */ }
}

// Photos being saved, so a recap or posting waits for the last one (flushCapture)
const writes = new Map<string, Promise<unknown>>();
export async function flushCapture(sessionId: string) {
  await writes.get(sessionId)?.catch(() => {});
}

/** A new photo (a JPEG file, moved in here) taken at `time`. Like webFrames' appendFrame: skips it
 *  if it's too soon after the last one, and when the timelapse is full keeps every other photo and
 *  keeps photos half as often from then on. Returns when the next photo is wanted. */
export function saveFrame(sessionId: string, time: number, uri: string, firstInterval: number): Promise<number> {
  const work = (async () => {
    const list = times(sessionId);
    const last = list[list.length - 1];
    const meta = readMeta(sessionId);
    let interval = meta?.interval ?? (last !== undefined ? CAPTURE_MS : firstInterval);
    const source = new File(uri);
    if (last !== undefined && time < last + interval - 4) {
      source.delete();
      return last + interval;
    }
    ensureFolder(sessionId);
    const fps = last !== undefined ? meta?.fps ?? LEGACY_FPS : PLAYBACK_FPS;
    if (list.length >= MAX_FRAMES) {
      const kept: number[] = [];
      list.forEach((t, index) => {
        if (index % 2) remove(sessionId, t);
        else kept.push(t);
      });
      list.splice(0, list.length, ...kept);
      interval *= 2;
    }
    source.move(photo(sessionId, time));
    list.push(time);
    writeMeta(sessionId, { interval, count: list.length, fps });
    return time + interval;
  })();
  writes.set(sessionId, work);
  return work.finally(() => {
    if (writes.get(sessionId) === work) writes.delete(sessionId);
  });
}

/** A session's photos, oldest first, as file links (the player and posting read them as links). */
export async function readFrames(sessionId: string): Promise<FrameSequence> {
  opened.add(sessionId);
  await flushCapture(sessionId);
  const list = times(sessionId);
  return {
    frames: list.map((t) => photo(sessionId, t).uri),
    fps: readMeta(sessionId)?.fps ?? LEGACY_FPS,
    spanMs: list.length ? list[list.length - 1] - list[0] : 0,
  };
}

const opened = new Set<string>();
export const openThisVisit = (sessionId: string) => opened.has(sessionId);

export async function countFrames(sessionId: string): Promise<number> {
  return times(sessionId).length;
}

export async function deleteFrames(sessionId: string) {
  await flushCapture(sessionId);
  timesCache.delete(sessionId);
  const dir = folder(sessionId);
  if (dir.exists) dir.delete();
}

/** Every session with photos on this phone. */
export async function localTimelapseSessions(): Promise<string[]> {
  const dir = root();
  if (!dir.exists) return [];
  return dir.list().filter((entry) => entry instanceof Directory).map((entry) => entry.name);
}

/** The browser may clear its storage when space runs low; the app's own files are kept. */
export function keepStorage() {}

// ---------- Moving a timelapse between devices (handoff.ts) ----------

export async function frameInfo(sessionId: string): Promise<{ count: number; lastTime: number; interval: number; fps: number } | null> {
  await flushCapture(sessionId);
  const list = times(sessionId);
  if (!list.length) return null;
  const meta = readMeta(sessionId);
  return { count: list.length, lastTime: list[list.length - 1], interval: meta?.interval ?? CAPTURE_MS, fps: meta?.fps ?? LEGACY_FPS };
}

export async function dropFramesUpTo(sessionId: string, end: number) {
  const list = times(sessionId);
  const kept = list.filter((t) => {
    if (t > end) return true;
    remove(sessionId, t);
    return false;
  });
  list.splice(0, list.length, ...kept);
}

export async function writeImportedFrames(sessionId: string, rows: { time: number; blob: Blob }[], interval: number, fps: number) {
  ensureFolder(sessionId);
  const list = times(sessionId);
  for (const row of rows) {
    const file = photo(sessionId, row.time);
    if (!file.exists) file.create();
    file.write(new Uint8Array(await row.blob.arrayBuffer()));
    if (!list.includes(row.time)) list.push(row.time);
  }
  list.sort((a, b) => a - b);
  writeMeta(sessionId, { interval, count: list.length, fps });
}

/** After another device's photos are in: one continuous timelapse (like webFrames' settleImport). */
export async function settleImport(sessionId: string, importedEnd: number, importedInterval: number, fps: number) {
  const list = times(sessionId);
  let interval = importedInterval;
  let lastKept = importedEnd;
  let kept = list.filter((t) => {
    if (t <= importedEnd) return true;
    if (t >= lastKept + interval - 4) {
      lastKept = t;
      return true;
    }
    remove(sessionId, t);
    return false;
  });
  while (kept.length > MAX_FRAMES) {
    kept = kept.filter((t, index) => {
      if (index % 2) remove(sessionId, t);
      return !(index % 2);
    });
    interval *= 2;
  }
  list.splice(0, list.length, ...kept);
  if (kept.length) writeMeta(sessionId, { interval, count: kept.length, fps });
}
