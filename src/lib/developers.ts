import { useEffect, useSyncExternalStore } from 'react';
import { getDeveloperIds } from './api';

// Who the Dormant developers are, for the "Dev" badge by their names. Looked up once per visit
// (it's three accounts) and shared by every badge on screen.

let ids: ReadonlySet<string> = new Set();
let requested = false;
const listeners = new Set<() => void>();

function load() {
  if (requested) return;
  requested = true;
  getDeveloperIds()
    .then((found) => {
      ids = found;
      listeners.forEach((l) => l());
    })
    .catch(() => {}); // e.g. the migration hasn't been run yet: no badges, nothing else changes
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** true if this account belongs to a Dormant developer */
export function useIsDeveloper(id: string | undefined): boolean {
  const current = useSyncExternalStore(subscribe, () => ids);
  useEffect(load, []);
  return !!id && current.has(id);
}
