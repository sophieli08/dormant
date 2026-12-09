// The iOS app's version of permissionStatus.ts. iOS shows its prompt once; after "Don't Allow" it
// can only be turned on in the Settings app, which openSettings opens at Dormant's page.
import { Camera } from 'expo-camera';
import * as Location from 'expo-location';
import { Linking } from 'react-native';

export type PermissionStatus = 'allowed' | 'blocked' | 'ask';

export async function permissionStatus(name: 'camera' | 'location'): Promise<PermissionStatus> {
  try {
    const p = name === 'location' ? await Location.getForegroundPermissionsAsync() : await Camera.getCameraPermissionsAsync();
    return p.granted ? 'allowed' : p.canAskAgain ? 'ask' : 'blocked';
  } catch {
    return 'ask';
  }
}

export const SETTINGS_HINT = 'Turn it on in Settings → Dormant, then come back.';
export const CAN_OPEN_SETTINGS = true;
export function openSettings() {
  Linking.openSettings().catch(() => {});
}
