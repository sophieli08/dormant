// Onboarding's location and camera steps: has this already been allowed, or blocked? (The website's
// version; permissionStatus.native.ts asks iOS.) 'blocked' means asking again won't show a prompt:
// it has to be turned on in the browser's site settings.
import { browserPermission } from '@/lib/browserPermissions';

export type PermissionStatus = 'allowed' | 'blocked' | 'ask';

export async function permissionStatus(name: 'camera' | 'location'): Promise<PermissionStatus> {
  const state = await browserPermission(name === 'location' ? 'geolocation' : 'camera');
  return state === 'granted' ? 'allowed' : state === 'denied' ? 'blocked' : 'ask';
}

/** Where to turn it back on, once it's blocked. */
export const SETTINGS_HINT = 'Turn it on in your browser’s settings for this site, then come back.';
export const CAN_OPEN_SETTINGS = false;
export function openSettings() {}
