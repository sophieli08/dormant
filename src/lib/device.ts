import { Platform } from 'react-native';

// What kind of device this is. A computer (a Mac or PC) keeps studying while dormant is in the
// background: you're working in other apps. A phone or tablet can't record while dormant is hidden.
export function isComputer() {
  if (Platform.OS !== 'web') return false; // the iOS app: an iPhone or iPad
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent;
  if (/iPhone|iPod|iPad|Android/.test(ua)) return false;
  if (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) return false; // an iPad asking for the desktop site
  return true;
}
