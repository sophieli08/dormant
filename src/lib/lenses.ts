import type { LensInfo } from 'expo-camera';
import * as Device from 'expo-device';

// The iPhone camera's lenses as "0.5×", "1×", "3×" buttons (iPhone only: Android can't pick a lens).
// The camera reports lenses by type (ultra wide, wide, telephoto), not by zoom, so the telephoto's
// zoom comes from the phone model. A model not listed here gets "Zoom" on that button.

const ULTRA_WIDE = 'AVCaptureDeviceTypeBuiltInUltraWideCamera';
const WIDE = 'AVCaptureDeviceTypeBuiltInWideAngleCamera';
const TELEPHOTO = 'AVCaptureDeviceTypeBuiltInTelephotoCamera';

// Device.modelId → telephoto zoom
const TELEPHOTO_ZOOM: Record<string, string> = {
  'iPhone9,2': '2×', 'iPhone9,4': '2×', // 7 Plus
  'iPhone10,2': '2×', 'iPhone10,5': '2×', // 8 Plus
  'iPhone10,3': '2×', 'iPhone10,6': '2×', // X
  'iPhone11,2': '2×', 'iPhone11,4': '2×', 'iPhone11,6': '2×', // XS, XS Max
  'iPhone12,3': '2×', 'iPhone12,5': '2×', // 11 Pro, 11 Pro Max
  'iPhone13,3': '2×', 'iPhone13,4': '2.5×', // 12 Pro, 12 Pro Max
  'iPhone14,2': '3×', 'iPhone14,3': '3×', // 13 Pro, 13 Pro Max
  'iPhone15,2': '3×', 'iPhone15,3': '3×', // 14 Pro, 14 Pro Max
  'iPhone16,1': '3×', 'iPhone16,2': '5×', // 15 Pro, 15 Pro Max
  'iPhone17,1': '5×', 'iPhone17,2': '5×', // 16 Pro, 16 Pro Max
};

export type Lens = { id: string; label: string };

// The lenses worth offering, widest first. Combined "virtual" cameras (dual, triple) are left out:
// they're the same picture as 1× that switches lens by itself.
export function lensOptions(lenses: LensInfo[]): Lens[] {
  const has = (type: string) => lenses.some((l) => l.deviceType === type);
  const options: Lens[] = [];
  if (has(ULTRA_WIDE)) options.push({ id: ULTRA_WIDE, label: '0.5×' });
  if (has(WIDE)) options.push({ id: WIDE, label: '1×' });
  if (has(TELEPHOTO)) options.push({ id: TELEPHOTO, label: TELEPHOTO_ZOOM[Device.modelId ?? ''] ?? 'Zoom' });
  return options.length > 1 ? options : []; // one lens: nothing to choose
}

export const DEFAULT_LENS = WIDE;
