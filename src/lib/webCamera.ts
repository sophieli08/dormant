// The front camera for the timelapse. One camera stream is shared by the small
// preview and the full-screen view (so the browser asks for the camera once, not on every switch).
// TimelapseSection.tsx turns it on and off; TimelapseCamera.tsx shows it and takes photos.
import { useSyncExternalStore } from 'react';

let stream: MediaStream | null = null;
let pending: Promise<void> | undefined;
let storageFull = false;
let version = 0; // goes up on every change, so screens redraw (including the camera stopping by itself)
const listeners = new Set<() => void>();

function changed() {
  version++;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** True while the camera is actually sending pictures (iPhones stop it when you leave the tab). */
export function cameraLive() {
  return !!stream && stream.getVideoTracks().some((t) => t.readyState === 'live');
}

/** Turns on the front camera. The browser prompts whenever it needs a new permission grant. */
export async function startCamera() {
  if (cameraLive()) return;
  if (pending) return pending;
  stopCamera();
  const request = navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
    audio: false,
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
    storageFull = false;
    changed();
  });
  pending = request;
  try {
    await request;
  } finally {
    if (pending === request) pending = undefined;
  }
}

export function stopCamera() {
  pending = undefined;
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
  useSyncExternalStore(subscribe, () => version, () => 0);
  return { stream, live: cameraLive(), storageFull };
}

/** "Not allowed", "no camera"...: a message for a failed startCamera(). */
export function cameraErrorMessage(e: unknown) {
  const name = (e as Error)?.name;
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera is blocked for this site. Allow it in your browser’s settings, then turn this on again.';
  }
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No front camera found on this device.';
  if (name === 'NotReadableError') return 'Another app is using the camera. Close it, then try again.';
  return 'Couldn’t turn on the camera. Try again.';
}
