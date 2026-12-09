// The iOS app's version of webCamera.ts, with the same exports. The website opens a camera stream;
// here the camera itself is TimelapseCamera.native.tsx's CameraView, so this only keeps whether
// it's on (after iOS says the camera is allowed) for the timer screen (TimelapseSection.tsx).
import { Camera } from 'expo-camera';
import { useSyncExternalStore } from 'react';

type CameraState = { stream: null; live: boolean; storageFull: boolean };
const off: CameraState = { stream: null, live: false, storageFull: false };
let state = off;
let on = false;
let storageFull = false;
let generation = 0;
const listeners = new Set<() => void>();

function changed() {
  state = { stream: null, live: on, storageFull };
  listeners.forEach((l) => l());
}

class CameraNotAllowed extends Error {
  name = 'NotAllowedError';
}

export function cameraLive() {
  return on;
}

/**
 * 'lock-in' and 'manual' ask iOS for the camera if it hasn't been allowed yet (iOS asks once, then
 * remembers). 'resume' only turns it back on if it's already allowed.
 */
export async function startCamera(access: 'lock-in' | 'resume' | 'manual') {
  if (on) return true;
  const started = generation;
  let permission = await Camera.getCameraPermissionsAsync();
  if (!permission.granted) {
    if (access === 'resume') return false;
    if (!permission.canAskAgain) throw new CameraNotAllowed('Camera not allowed');
    permission = await Camera.requestCameraPermissionsAsync();
    if (!permission.granted) throw new CameraNotAllowed('Camera not allowed');
  }
  if (started !== generation) return false; // turned off while iOS was asking
  on = true;
  storageFull = false;
  changed();
  return true;
}

export type CameraChoice = { id: string; label: string };

/** The app always records with the front camera. */
export async function listCameras(): Promise<CameraChoice[]> {
  return [];
}

/** The website shares small preview pictures from its stream with your other device; the app doesn't. */
export function cameraStream() {
  return null;
}

export function currentCameraId() {
  return null;
}

export async function switchCamera(_id: string) {
  return on;
}

export function stopCamera() {
  generation++;
  if (!on) return;
  on = false;
  changed();
}

/** The phone is out of space: stop the camera (TimelapseSection says why). */
export function reportStorageFull() {
  storageFull = true;
  generation++;
  on = false;
  changed();
}

export function useCamera() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
    () => off,
  );
}

/** iOS remembers a yes: nothing to say. */
export function cameraAlwaysAllowTip() {
  return undefined;
}

export function cameraErrorMessage(e: unknown) {
  if ((e as Error)?.name === 'NotAllowedError') {
    return 'The camera isn’t allowed, so there’s no timelapse. To allow it: iPhone Settings → Apps → Dormant → Camera, then turn this on.';
  }
  return 'Couldn’t turn on the camera. Try again.';
}
