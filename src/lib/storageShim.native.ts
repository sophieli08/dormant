// The iOS app has no localStorage, which the website's code uses for small saved things (a banner
// you closed, time away while recording, where you were when you locked in). This gives it one: kept
// in memory so reading stays instant like a browser's, and written through to the app's storage
// (AsyncStorage) so it lasts between launches. sessionStorage lasts until the app is closed.
// hydrateStorage() loads what was saved and puts both in place; the root layout waits for it.
import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'localStorage:';

class MemoryStorage {
  private items = new Map<string, string>();
  constructor(private persist: boolean) {}
  get length() { return this.items.size; }
  key(index: number) { return [...this.items.keys()][index] ?? null; }
  getItem(key: string) { return this.items.get(String(key)) ?? null; }
  setItem(key: string, value: string) {
    this.items.set(String(key), String(value));
    if (this.persist) AsyncStorage.setItem(PREFIX + key, String(value)).catch(() => {});
  }
  removeItem(key: string) {
    this.items.delete(String(key));
    if (this.persist) AsyncStorage.removeItem(PREFIX + key).catch(() => {});
  }
  clear() {
    const keys = [...this.items.keys()];
    this.items.clear();
    if (this.persist) AsyncStorage.multiRemove(keys.map((k) => PREFIX + k)).catch(() => {});
  }
  load(entries: [string, string | null][]) {
    for (const [key, value] of entries) if (value !== null) this.items.set(key.slice(PREFIX.length), value);
  }
}

let hydrating: Promise<void> | undefined;
export function hydrateStorage() {
  hydrating ??= (async () => {
    const local = new MemoryStorage(true);
    try {
      const keys = (await AsyncStorage.getAllKeys()).filter((k) => k.startsWith(PREFIX));
      local.load(await AsyncStorage.multiGet(keys) as [string, string | null][]);
    } catch { /* starts empty */ }
    const g = globalThis as Record<string, unknown>;
    if (!g.localStorage) g.localStorage = local;
    if (!g.sessionStorage) g.sessionStorage = new MemoryStorage(false);
  })();
  return hydrating;
}
