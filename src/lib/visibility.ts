// Is dormant on screen? In a browser: the tab is visible (document.visibilityState). In the iOS
// app: the app is in the foreground (React Native's AppState is 'active'). Code that pauses or
// catches up when you leave and come back uses these instead of the document's events, so it
// works the same in both.
//
// 'inactive' on iOS (Control Center pulled down, the app switcher open, a call coming in) counts
// as not on screen, the way a browser tab counts as hidden while you look at another one.
import { AppState, Platform } from 'react-native';

const web = Platform.OS === 'web';

/** dormant is on screen right now. */
export function isVisible(): boolean {
  if (web) return typeof document === 'undefined' || document.visibilityState === 'visible';
  return AppState.currentState === 'active';
}

/** Calls `listener` each time dormant goes off or comes back on screen (check isVisible() inside). Returns the unsubscribe. */
export function onVisibilityChange(listener: () => void): () => void {
  if (web) {
    if (typeof document === 'undefined') return () => {};
    document.addEventListener('visibilitychange', listener);
    return () => document.removeEventListener('visibilitychange', listener);
  }
  // AppState also reports 'active' → 'inactive' → 'background' in steps: only tell the listener
  // when on-screen actually changes, the way visibilitychange fires once
  let was = isVisible();
  const subscription = AppState.addEventListener('change', () => {
    const now = isVisible();
    if (now === was) return;
    was = now;
    listener();
  });
  return () => subscription.remove();
}
