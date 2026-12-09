// The iOS app's version of slide.ts. The website draws the iOS "push" slide itself with the
// browser's View Transitions; in the app, the native stack navigator already slides screens in and
// out (with the swipe back), so these just navigate. Same exports as slide.ts.

type Direction = 'forward' | 'back';

export function slide(_direction: Direction, navigate: () => void) {
  navigate();
}

/** In a screen that slide('forward') opens. Nothing to wait for in the app. */
export function useSlideTarget() {}

/** Load a screen's code ahead of time. The app has all of its code from the start. */
export function warmScreen(_load: () => Promise<unknown>): () => void {
  return () => {};
}
