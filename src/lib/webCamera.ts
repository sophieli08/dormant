// The front camera for the timelapse. One camera stream is shared by the small
// preview and the full-screen view (so the browser asks for the camera once, not on every switch).
// TimelapseSection.tsx turns it on and off; TimelapseCamera.tsx shows it and takes photos.
import { useSyncExternalStore } from 'react';
import { browserPermission } from './browserPermissions';
import { getSettings, updateSettings } from './settings';

let stream: MediaStream | null = null;
let pending: Promise<boolean> | undefined;
let cameraGeneration = 0;
let storageFull = false;
const listeners = new Set<() => void>();
// What screens see. A new object on every change (including the camera stopping by itself), so they
// redraw: React Compiler keeps a hook's result unless what it reads from React changes.
type CameraState = { stream: MediaStream | null; live: boolean; storageFull: boolean };
const off: CameraState = { stream: null, live: false, storageFull: false };
let state = off;

function changed() {
  state = { stream, live: cameraLive(), storageFull };
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let allowedThisPage = false; // the camera was on earlier in this page: turning it back on won't need a new yes

/** True while the camera is actually sending pictures. iPhones stop it when you leave the tab, and
 *  after the phone locks (iPhone Mirroring locks it) the camera can come back "muted": still there,
 *  sending nothing, and it never unmutes. That counts as off, so it gets turned on again. */
export function cameraLive() {
  return !!stream && stream.getVideoTracks().some((t) => t.readyState === 'live' && !t.muted);
}

/**
 * 'lock-in': right after you lock in (timelapse is on by default). Asks for the camera every time
 *   it isn't allowed yet, so the timelapse records unless you say no.
 * 'resume': turning back on by itself (back in the tab, the camera stopped): only if already allowed.
 * 'manual': you turned on Record timelapse.
 */
export async function startCamera(access: 'lock-in' | 'resume' | 'manual') {
  if (cameraLive()) return true;
  if (pending) return pending;
  if (access !== 'manual') {
    const generation = cameraGeneration;
    const permission = await browserPermission('camera');
    if (generation !== cameraGeneration || document.visibilityState !== 'visible') return false;
    if (cameraLive()) return true;
    if (pending) return pending;
    // iPhones say "ask" (not "allowed") unless Safari's settings say Allow, even right after you said yes
    if (access === 'resume' && permission !== 'granted' && !(allowedThisPage && permission !== 'denied')) return false;
  }
  releaseStream();
  const size = { width: { ideal: 1280 }, height: { ideal: 960 } };
  const chosen = getSettings().cameraId;
  const open = (id: string | null) => navigator.mediaDevices.getUserMedia({
    video: id ? { deviceId: { exact: id }, ...size } : { facingMode: 'user', ...size },
    audio: false,
  });
  const request = open(chosen).catch((e: Error) => {
    // the camera you picked isn't here now (the iPhone went away): the usual one instead
    if (!chosen || !['OverconstrainedError', 'NotFoundError', 'NotReadableError'].includes(e.name)) throw e;
    return open(null);
  }).then((next) => {
    if (pending !== request) {
      next.getTracks().forEach((track) => track.stop());
      throw new DOMException('Camera start cancelled', 'AbortError');
    }
    next.getVideoTracks().forEach((t) => {
      t.addEventListener('ended', changed); // stopped by the browser or phone
      t.addEventListener('mute', changed);
      t.addEventListener('unmute', changed);
    });
    stream = next;
    allowedThisPage = true;
    storageFull = false;
    changed();
    return true;
  });
  pending = request;
  try {
    return await request;
  } finally {
    if (pending === request) pending = undefined;
  }
}

export type CameraChoice = { id: string; label: string };

/** The cameras this device has (a laptop's own, an iPhone through Continuity Camera, a webcam).
 *  Names only show once the camera is allowed. */
export async function listCameras(): Promise<CameraChoice[]> {
  try {
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput' && d.deviceId)
      .map((d, i) => ({ id: d.deviceId, label: d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') || `Camera ${i + 1}` }));
  } catch {
    return [];
  }
}

/** The live camera stream, or null (handoff.ts takes small preview pictures from it). */
export function cameraStream() {
  return cameraLive() ? stream : null;
}

/** The camera that's on now. */
export function currentCameraId() {
  return stream?.getVideoTracks()[0]?.getSettings().deviceId ?? null;
}

/** Use this camera from now on (remembered on this device), switching over now if one is on. */
export async function switchCamera(id: string) {
  updateSettings({ cameraId: id });
  if (!stream && !pending) return false;
  releaseStream();
  pending = undefined;
  return startCamera('manual');
}

export function stopCamera() {
  cameraGeneration++;
  pending = undefined;
  releaseStream();
}

function releaseStream() {
  if (!stream) return;
  stream.getTracks().forEach((t) => t.stop());
  stream = null;
  changed();
}

/** The browser's storage is full: stop the camera (TimelapseSection says why). */
export function reportStorageFull() {
  storageFull = true;
  stopCamera();
  changed();
}

/** The camera stream (null when off), redrawing whenever it starts, stops or is interrupted. */
export function useCamera() {
  return useSyncExternalStore(subscribe, () => state, () => off);
}

/** "Not allowed", "no camera"...: a message for a failed startCamera(). */
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
const isIOS = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1);
const homeScreenApp = typeof window !== 'undefined'
  && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

// Where to say "always allow" for this site: only the browser can remember it for good
function whereToAllow() {
  if (isIOS) {
    return homeScreenApp || /CriOS|FxiOS|EdgiOS/.test(ua)
      ? 'iPhone Settings → Apps → Safari → Camera → Allow'
      : 'Safari’s aA button → Website Settings → Camera → Allow';
  }
  if (/Android/i.test(ua)) return 'the icon left of the address bar → Permissions → Camera → Allow';
  return 'the icon left of the address bar → Camera → Allow';
}

/** After the browser asked (it wasn't allowed yet): how to make it stop asking. iPhones ask again
 *  every visit unless you say Allow in Safari's settings; other browsers remember a yes by themselves. */
export function cameraAlwaysAllowTip() {
  return isIOS ? `So Safari stops asking each time: ${whereToAllow()}.` : undefined;
}

export function cameraErrorMessage(e: unknown) {
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return `The camera isn’t allowed, so there’s no timelapse. To allow it: ${whereToAllow()}, then turn this on.`;
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No front camera found on this device.';
  if (name === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.';
  return 'Couldn’t turn on the camera. Try again.';
}
