import { useEffect, useSyncExternalStore } from 'react';
import { getTeam, type TeamRole } from './api';

// Who's on the Dormant team and what they do, for the badge by their names. Looked up once per
// visit (it's three accounts) and shared by every badge on screen.

let team: ReadonlyMap<string, TeamRole> = new Map();
let requested = false;
const listeners = new Set<() => void>();

function load() {
  if (requested) return;
  requested = true;
  getTeam()
    .then((found) => {
      team = found;
      listeners.forEach((l) => l());
    })
    .catch(() => {}); // e.g. the migration hasn't been run yet: no badges, nothing else changes
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** This account's role on the Dormant team, or undefined for everyone else */
export function useTeamRole(id: string | undefined): TeamRole | undefined {
  const current = useSyncExternalStore(subscribe, () => team);
  useEffect(load, []);
  return id ? current.get(id) : undefined;
}
