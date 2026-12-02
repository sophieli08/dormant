import * as Location from 'expo-location';
import type { LatLng } from './spots';

// Where the phone is right now, for "Lock in suggests: Nearest spot".
// ask = true may show the "Allow Dormant to use your location?" pop-up (only if it was never answered).
// Returns null if location is off, not allowed, or can't be found.
export async function getMyLocation(ask: boolean): Promise<LatLng | null> {
  try {
    let permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted && ask && permission.canAskAgain) {
      permission = await Location.requestForegroundPermissionsAsync();
    }
    if (!permission.granted) return null;

    // a recent saved position is instant; otherwise ask the GPS (a few seconds at most)
    const recent = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60_000, requiredAccuracy: 200 });
    const position = recent ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { latitude: position.coords.latitude, longitude: position.coords.longitude };
  } catch {
    return null;
  }
}

// Has the person said no to location for good? (then only Settings can turn it back on)
export async function locationBlocked() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    return !permission.granted && !permission.canAskAgain;
  } catch {
    return false;
  }
}
