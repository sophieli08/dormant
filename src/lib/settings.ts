import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { Appearance } from 'react-native';

// Settings kept on this phone (the ones that belong to the device, not your account).
// Focus length, default spot and who sees where you study are on your profile instead (api.ts).
export type AppearanceSetting = 'system' | 'light' | 'dark';
export type LocalSettings = {
  appearance: AppearanceSetting; // 'system' = follow the phone's Light/Dark setting
  alerts: boolean;        // focus mode: buzz + notify when a block or break ends
  timelapse: boolean;     // start recording a timelapse automatically when you lock in
  timelapseCamera: 'front' | 'back'; // which camera records it (flip button next to the preview)
  timelapseLens?: string; // iPhone: which lens (0.5×, 1×...), see lenses.ts; unset = 1×
  suggest: 'default' | 'nearest'; // Home's Lock in card starts on the nearest spot (location) or your default spot
  locationAsked: boolean; // we've shown the "Allow location?" pop-up once (never ask again; Profile can)
};

const KEY = 'dormant.settings';
const DEFAULTS: LocalSettings = { appearance: 'system', alerts: true, timelapse: false, timelapseCamera: 'front', suggest: 'nearest', locationAsked: false };

let current: LocalSettings = DEFAULTS;
const listeners = new Set<() => void>();

// Native: also switches system UI (keyboard, alerts) to match. The web version of Appearance
// has no setColorScheme; there useColors (theme.ts) reads the setting directly.
function applyAppearance(a: AppearanceSetting) {
  Appearance.setColorScheme?.(a === 'system' ? 'unspecified' : a);
}

// Read the saved settings once when the app starts (see _layout.tsx)
export async function loadSettings() {
  try {
    const saved = await AsyncStorage.getItem(KEY);
    if (saved) current = { ...DEFAULTS, ...JSON.parse(saved) };
  } catch {
    // unreadable: keep the defaults
  }
  applyAppearance(current.appearance);
  listeners.forEach((l) => l());
}

export function getSettings() {
  return current;
}

export function updateSettings(changes: Partial<LocalSettings>) {
  current = { ...current, ...changes };
  if (changes.appearance) applyAppearance(changes.appearance);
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
