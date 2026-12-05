import { useEffect, useState } from 'react';

// Posted timelapse videos are kept on the phone after the first time they're watched, so the next
// visit plays them from here instead of downloading them again (every download counts against the
// Supabase plan's bandwidth, and a video is 4 to 11 MB). The browser's own cache can't do this:
// iPhones fetch videos in ranges, which Safari doesn't keep.
//
// A video is stored under its place in Storage (the link without its ?token=, which changes each time
// it's signed), so a new link to the same video still finds it. The newest MAX videos are kept.

const CACHE = 'dormant-videos-v1';
const ORDER_KEY = 'dormant.videoCache.order'; // stored videos, least recently watched first
const MAX = 20;
// Not saved on the phone yet: wait this long for the download, then play it streaming as before
// (a slow connection would otherwise sit on the cover until the whole file was in). The download
// carries on in the background, so the next time it plays from the phone.
const STREAM_AFTER_MS = 2500;

const supported = () => typeof caches !== 'undefined' && typeof URL.createObjectURL === 'function';
const keyOf = (url: string) => url.split('?')[0];

function readOrder(): string[] {
  try {
    return JSON.parse(localStorage.getItem(ORDER_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

// this one was just watched: to the end of the list; drops the oldest past MAX
async function touch(cache: Cache, key: string) {
  const order = readOrder().filter((k) => k !== key);
  order.push(key);
  const dropped = order.splice(0, Math.max(0, order.length - MAX));
  try { localStorage.setItem(ORDER_KEY, JSON.stringify(order)); } catch {}
  await Promise.all(dropped.map((k) => cache.delete(k)));
}

const downloading = new Map<string, Promise<Blob>>();

/** The video, from the phone if it's been watched before, otherwise downloaded (once) and kept. */
export async function videoBlob(url: string): Promise<Blob> {
  const key = keyOf(url);
  let pending = downloading.get(key);
  if (!pending) {
    pending = (async () => {
      const cache = await caches.open(CACHE);
      const hit = await cache.match(key);
      if (hit) {
        void touch(cache, key);
        return hit.blob();
      }
      const response = await fetch(url);
      if (!response.ok) throw new Error(`Video download failed (${response.status})`);
      const blob = await response.blob();
      const headers = { 'Content-Type': blob.type || response.headers.get('Content-Type') || 'video/mp4' };
      await cache.put(key, new Response(blob, { headers })).catch(() => {}); // full phone: just play it
      void touch(cache, key);
      return blob;
    })().finally(() => downloading.delete(key));
    downloading.set(key, pending);
  }
  return pending;
}

/** The stored copy, if this video has been watched on this phone. */
export async function storedVideo(url: string): Promise<Blob | undefined> {
  if (!supported()) return undefined;
  const hit = await (await caches.open(CACHE)).match(keyOf(url));
  return hit ? hit.blob() : undefined;
}

/** Forgets the stored copies of videos under this place in Storage (a timelapse taken down). */
export async function forgetVideos(pathPrefix: string) {
  if (!supported()) return;
  const cache = await caches.open(CACHE);
  const gone = readOrder().filter((k) => k.includes(`/${pathPrefix}`));
  await Promise.all(gone.map((k) => cache.delete(k)));
  try { localStorage.setItem(ORDER_KEY, JSON.stringify(readOrder().filter((k) => !gone.includes(k)))); } catch {}
}

/** What a <video> should play: the stored copy (a blob: link), or the link itself if storing isn't
 *  possible or fails. undefined while it's being fetched. `attempt` refetches after a failure. */
export function useCachedVideo(url: string | undefined, attempt = 0): string | undefined {
  const [ready, setReady] = useState<{ url: string; attempt: number; src: string }>();
  useEffect(() => {
    if (!url) return;
    if (!supported()) {
      setReady({ url, attempt, src: url }); // eslint-disable-line react-hooks/set-state-in-effect -- no cache: play the link
      return;
    }
    let active = true;
    let streaming = false; // gave up waiting: playing from the link (don't switch mid-play)
    let made: string | undefined;
    const stream = () => {
      if (!active || streaming || made) return;
      streaming = true;
      setReady({ url, attempt, src: url });
    };
    const slow = setTimeout(stream, STREAM_AFTER_MS);
    const retry = attempt > 0 ? forgetVideos(keyOf(url).split('/timelapses/')[1] ?? '\u0000') : Promise.resolve();
    retry.then(() => videoBlob(url)).then(
      (blob) => {
        clearTimeout(slow);
        if (!active || streaming) return;
        made = URL.createObjectURL(blob);
        setReady({ url, attempt, src: made });
      },
      () => { clearTimeout(slow); stream(); }, // couldn't store it: stream it as before
    );
    return () => {
      active = false;
      clearTimeout(slow);
      if (made) URL.revokeObjectURL(made);
      setReady(undefined); // a revoked link is never handed out again
    };
  }, [url, attempt]);
  return ready && ready.url === url && ready.attempt === attempt ? ready.src : undefined;
}
