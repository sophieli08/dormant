// Whether a timelapse is recording right now (set by TimelapseSection). Opening someone's profile
// from the timer would leave the timer screen and pause the recording, so profile links don't open
// while it's on (PersonLink.tsx, PersonAvatar.tsx).
import { useSyncExternalStore } from 'react';

let recording = false;
const listeners = new Set<() => void>();

export function noteRecording(on: boolean) {
  if (on === recording) return;
  recording = on;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const useRecording = () => useSyncExternalStore(subscribe, () => recording, () => false);
