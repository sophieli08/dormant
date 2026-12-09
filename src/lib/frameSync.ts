// Your timelapse, kept in step between your devices (handoff.ts) so moving it is quick.
//
// While one device records and another of yours has the timer open, the recording one uploads its
// photos as it goes: a bundle of up to 60 at a time to timelapses/<you>/<session>/sync/, plus
// list.json (which photos count right now: the timelapse thins itself as it grows). The watching
// device downloads each bundle as it lands and keeps the photos aside (stagedKey). So when you tap
// "Continue here", only the last few seconds are left to send, and putting it together is just
// moving photos it already has. If the recording device is closed or loses its connection, the
// watching one carries on from what was uploaded (up to SEND_EVERY old).
//
// The same code runs on the website (photos in IndexedDB) and in the iOS app (photo files): bundles
// are plain bytes, no video to make or decode.
import { downloadSyncFile, listSyncFiles, uploadSyncFile } from './api';
import { stagedKey } from './timelapseMedia';
import { dropFramesUpTo, frameInfo, frameTimes, framesAfter, moveFrames, settleImport, writeImportedFrames } from './webFrames';
import { flushCapture } from './webRecorder';

export const SEND_EVERY = 10_000; // new photos go up this often while your other device watches
const BUNDLE = 60;                // photos per bundle (about 5 MB)
const LIST = 'list.json';

// What the recording device last said counts: every photo up to `end`, its cadence, and its name
// (and its browser id: handoff.ts tells it to stop if it comes back after being taken over)
export type SyncList = { times: number[]; end: number; interval: number; fps: number; name: string; browser?: string };
export type Sender = { name: string; browser: string };
type Row = { time: number; bytes: Uint8Array };

// ---------- bundles: "DTL1", how many, cadence, fps; each photo's time and size; then the photos ----------
const MAGIC = 0x44544c31;
const HEADER = 16;
const ENTRY = 12;

function pack(rows: Row[], interval: number, fps: number): Uint8Array {
  const size = HEADER + rows.length * ENTRY + rows.reduce((n, r) => n + r.bytes.byteLength, 0);
  const out = new Uint8Array(size);
  const view = new DataView(out.buffer);
  view.setUint32(0, MAGIC);
  view.setUint32(4, rows.length);
  view.setUint32(8, Math.round(interval));
  view.setUint32(12, Math.round(fps));
  let at = HEADER + rows.length * ENTRY;
  rows.forEach((r, i) => {
    view.setFloat64(HEADER + i * ENTRY, r.time);
    view.setUint32(HEADER + i * ENTRY + 8, r.bytes.byteLength);
    out.set(r.bytes, at);
    at += r.bytes.byteLength;
  });
  return out;
}

function unpack(buffer: ArrayBuffer): { rows: Row[]; interval: number; fps: number } {
  const view = new DataView(buffer);
  if (buffer.byteLength < HEADER || view.getUint32(0) !== MAGIC) throw new Error('That timelapse came over damaged.');
  const count = view.getUint32(4);
  let at = HEADER + count * ENTRY;
  const rows: Row[] = [];
  for (let i = 0; i < count; i++) {
    const time = view.getFloat64(HEADER + i * ENTRY);
    const length = view.getUint32(HEADER + i * ENTRY + 8);
    rows.push({ time, bytes: new Uint8Array(buffer, at, length) });
    at += length;
  }
  return { rows, interval: view.getUint32(8), fps: view.getUint32(12) };
}

// "000001765300000000-000001765300059000.dtl": first and last photo times, so names sort in order
const pad = (n: number) => String(Math.round(n)).padStart(15, '0');
const bundleName = (rows: Row[]) => `${pad(rows[0].time)}-${pad(rows[rows.length - 1].time)}.dtl`;
function bundleRange(name: string) {
  const m = name.match(/^(\d+)-(\d+)\.dtl$/);
  return m ? { first: Number(m[1]), last: Number(m[2]) } : null;
}

// ---------- the recording device: sending ----------
type SendState = { sentUpTo: number | null; listed: SyncList | null; work: Promise<unknown> };
const senders = new Map<string, SendState>();

function sender(sessionId: string): SendState {
  let s = senders.get(sessionId);
  if (!s) {
    s = { sentUpTo: null, listed: null, work: Promise.resolve() };
    senders.set(sessionId, s);
  }
  return s;
}

/** Uploads the photos not sent yet (all of them, the first time), then the list. One run at a time.
 *  onSent: after each bundle, with how far it got (0–1). Returns the list, and how many photos went up. */
export function sendNew(sessionId: string, me: Sender, onSent?: (fraction: number) => void): Promise<{ list: SyncList; sent: number } | null> {
  const s = sender(sessionId);
  const run = s.work.catch(() => {}).then(async () => {
    await flushCapture(sessionId);
    const info = await frameInfo(sessionId);
    if (!info) return null;
    if (s.sentUpTo === null) {
      // what's already up there (sent before a reload, or by the device this one took it from)
      const ends = (await listSyncFiles(sessionId)).map(bundleRange).filter((r) => r !== null).map((r) => r.last);
      s.sentUpTo = ends.length ? Math.max(...ends) : 0;
    }
    const times = await frameTimes(sessionId);
    const total = Math.max(1, times.filter((t) => t > (s.sentUpTo ?? 0)).length);
    let sent = 0;
    for (;;) {
      const rows = await framesAfter(sessionId, s.sentUpTo ?? 0, BUNDLE);
      if (!rows.length) break;
      await uploadSyncFile(sessionId, bundleName(rows), pack(rows, info.interval, info.fps));
      s.sentUpTo = rows[rows.length - 1].time;
      sent += rows.length;
      onSent?.(Math.min(1, sent / total));
      if (rows.length < BUNDLE) break;
    }
    const end = s.sentUpTo ?? 0;
    if (!sent && s.listed?.end === end) return { list: s.listed, sent };
    const list: SyncList = { times: (await frameTimes(sessionId)).filter((t) => t <= end), end, interval: info.interval, fps: info.fps, ...me };
    await uploadSyncFile(sessionId, LIST, JSON.stringify(list));
    s.listed = list;
    return { list, sent };
  });
  s.work = run;
  return run;
}

/** This device stopped recording for good (it handed over): forget how far it got. */
export function stopSending(sessionId: string) {
  senders.delete(sessionId);
}

// ---------- the watching device: taking them in ----------
const pulls = new Map<string, Promise<SyncList | null>>();
const again = new Set<string>();

/** Downloads the bundles this device doesn't have yet into the photos kept aside, and the list.
 *  Calls while one is running coalesce into one more run after it. */
export function pullSynced(sessionId: string, onProgress?: (fraction: number) => void): Promise<SyncList | null> {
  const running = pulls.get(sessionId);
  if (running) {
    again.add(sessionId);
    return running.then(() => pullSynced(sessionId, onProgress));
  }
  const run = (async () => {
    const names = await listSyncFiles(sessionId);
    const have = new Set((await frameTimes(stagedKey(sessionId))).map(Math.round));
    const missing = names.filter((n) => {
      const r = bundleRange(n);
      return r && !(have.has(r.first) && have.has(r.last));
    }).sort();
    for (let i = 0; i < missing.length; i++) {
      const { rows, interval, fps } = unpack(await downloadSyncFile(sessionId, missing[i]));
      await writeImportedFrames(stagedKey(sessionId), rows, interval, fps);
      onProgress?.((i + 1) / missing.length);
    }
    if (!names.includes(LIST)) return null;
    const list = JSON.parse(await downloadSyncFile(sessionId, LIST, 'text')) as SyncList;
    return Array.isArray(list.times) ? list : null;
  })();
  pulls.set(sessionId, run);
  return run.finally(() => {
    pulls.delete(sessionId);
    if (again.delete(sessionId)) void pullSynced(sessionId).catch(() => {});
  });
}

/** Is anything of this session's up there to carry on from? (your other device was closed) */
export async function hasSynced(sessionId: string): Promise<SyncList | null> {
  const names = await listSyncFiles(sessionId);
  if (!names.some((n) => bundleRange(n))) return null;
  if (!names.includes(LIST)) return { times: [], end: 0, interval: 0, fps: 0, name: 'other device' };
  return JSON.parse(await downloadSyncFile(sessionId, LIST, 'text')) as SyncList;
}

/** Makes the photos kept aside this session's own: one timelapse with whatever this device has
 *  recorded since (thinned to match). list: which photos count (without it, all of them). */
export async function adoptSynced(sessionId: string, list: SyncList | null): Promise<number> {
  const aside = await frameTimes(stagedKey(sessionId));
  const end = list?.end || (aside.length ? aside[aside.length - 1] : 0);
  if (!end) return 0;
  const keep = list?.times.length ? new Set(list.times) : undefined;
  await dropFramesUpTo(sessionId, end, keep); // this device's own from before (an earlier handoff, the overlap); not ones that count
  await moveFrames(stagedKey(sessionId), sessionId, keep);
  const info = await frameInfo(sessionId);
  await settleImport(sessionId, end, list?.interval || info?.interval || 1000, list?.fps || info?.fps || 60);
  return (await frameTimes(sessionId)).filter((t) => t <= end).length;
}

/** This device handed the timelapse over: keep its photos aside (not deleted), so taking it back is
 *  quick too, and so it can carry on if the other device can't. */
export async function setAside(sessionId: string) {
  stopSending(sessionId);
  await moveFrames(sessionId, stagedKey(sessionId));
}
