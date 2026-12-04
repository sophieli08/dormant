// Messages: the iOS "push" slide between screens. Opening a chat slides it in from the right
// over the list, which drifts a little left and darkens; going back slides the chat off to the
// right. Uses the browser's View Transitions (Safari 18+, Chrome): it snapshots the old screen,
// lets the navigation happen, then animates from the snapshot to the new screen
// (the animations are in src/constants/interactions.css, under "Slide").
// Browsers without it, and Reduce Motion, just switch screens.
//
// While it waits for the new screen, the old one is a frozen picture, so the wait has to be short
// and has to end on the real screen: a screen it slides to calls useSlideTarget(), which says
// "drawn" the moment it's on the page (its code may still be downloading when you tap).
import { useLayoutEffect } from 'react';

type Direction = 'forward' | 'back';

export function slide(direction: Direction, navigate: () => void) {
  const doc = document as Document & { startViewTransition?: (update: () => Promise<void>) => { finished: Promise<void> } };
  if (!doc.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    navigate();
    return;
  }

  const root = document.documentElement;
  root.dataset.slide = direction;
  const from = location.pathname;
  const shown = direction === 'forward' ? nextScreenDrawn() : null;
  const transition = doc.startViewTransition(async () => {
    navigate();
    await (shown ?? newScreenShown(from));
  });
  transition.finished.finally(() => delete root.dataset.slide);
}

// Forward: the screen being opened says when it's drawn (useSlideTarget). Gives up after 600 ms.
let drawn: (() => void) | undefined;
function nextScreenDrawn() {
  return new Promise<void>((resolve) => {
    const timeout = setTimeout(done, 600);
    function done() {
      clearTimeout(timeout);
      if (drawn === done) drawn = undefined;
      resolve();
    }
    drawn = done;
  });
}

/** In a screen that slide('forward') opens (Messages, a chat): lets the slide start once it's drawn. */
export function useSlideTarget() {
  useLayoutEffect(() => {
    drawn?.();
  }, []);
}

// Back: the screen under it is already there.
// The router updates on its own schedule: wait for the address to change, then one more frame
// so the new screen has drawn (gives up after half a second so the page never stays frozen).
function newScreenShown(from: string) {
  return new Promise<void>((resolve) => {
    const start = performance.now();
    const check = () => {
      if (location.pathname !== from || performance.now() - start > 500) requestAnimationFrame(() => resolve());
      else requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
}
