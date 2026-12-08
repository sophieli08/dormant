import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type TimelapseDimming = 'off' | 'timer' | 'all';

// Settings kept on this phone (the ones that belong to the device, not your account).
// Focus length, default spot and who sees where you study are on your profile instead (api.ts).
export type AppearanceSetting = 'system' | 'light' | 'dark';
type LocalSettings = {
  appearance: AppearanceSetting; // 'system' = follow the phone's Light/Dark setting
  bryanPaletteLight?: boolean;
  bryanPaletteDark?: boolean;
  alerts: boolean;        // focus mode: buzz + notify when a block or break ends
  timelapse: boolean;     // start recording a timelapse automatically when you lock in (on unless turned off)
  timelapseDimming: TimelapseDimming;
  version?: number;       // which one-time changes have been applied to saved settings (see loadSettings)
  suggest: 'default' | 'nearest'; // Home's Lock in card starts on the nearest spot (location) or your default spot
  locationAsked: boolean; // the browser has already received an access request
  locationAllowed: boolean;  // you've said yes before (home-screen apps on iPhone can forget, so it asks again)
  locationDeclined: boolean; // you said no: don't ask again unless you turn it on in Profile
  cameraId: string | null; // the timelapse camera you picked (a laptop's own or an iPhone's); null = the browser's choice
};

const KEY = 'dormant.settings';
const DEFAULTS: LocalSettings = { appearance: 'system', alerts: true, timelapse: true, timelapseDimming: 'timer', suggest: 'nearest', locationAsked: false, locationAllowed: false, locationDeclined: false, cameraId: null, version: 3 };

let current: LocalSettings = DEFAULTS;
const listeners = new Set<() => void>();

// Read the saved settings once when the app starts (see _layout.tsx)
export async function loadSettings() {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved) current = { ...DEFAULTS, ...JSON.parse(saved) };
    // Dec 2026: timelapse is on by default. Settings saved before then could still say "off", so
    // turn it on once (version 3: once more, for everyone); Profile can turn it off again.
    if (saved && (current.version ?? 1) < 3) {
      current = { ...current, timelapse: true, version: 3 };
      AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {});
    }
  } catch {
    // unreadable: keep the defaults
  }
  listeners.forEach((l) => l());
}

export function getSettings() {
  return current;
}

export function updateSettings(changes: Partial<LocalSettings>) {
  current = { ...current, ...changes };
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(current)).catch(() => {});
}

// const settings = useSettings(); re-draws when a setting changes
export function useSettings() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
