// Messages: the iOS "push" slide between screens. Opening a chat slides it in from the right
// over the list, which drifts a little left and darkens; going back slides the chat off to the
// right. Uses the browser's View Transitions (Safari 18+, Chrome): it snapshots the old screen,
// lets the navigation happen, then animates from the snapshot to the new screen
// (the animations are in src/constants/interactions.css, under "Slide").
// Browsers without it, and Reduce Motion, just switch screens.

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
  const transition = doc.startViewTransition(async () => {
    navigate();
    await newScreenShown(from);
  });
  transition.finished.finally(() => delete root.dataset.slide);
}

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
