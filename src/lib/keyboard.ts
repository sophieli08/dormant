import { useSyncExternalStore } from 'react';

// The on-screen keyboard. Android Chrome makes the page shorter when it opens (index.html:
// interactive-widget=resizes-content). iPhone Safari doesn't: it slides the whole page up to show
// the text box, so a chat's header goes off the top and its newest messages sit behind the
// keyboard. Here the page is made as tall as what's still visible above the keyboard instead, and
// the slide is undone; things that float over the page (bottom sheets) lift by keyboardInset.

let inset = 0;
const listeners = new Set<() => void>();

export function watchKeyboard() {
  const viewport = typeof window !== 'undefined' ? window.visualViewport : null;
  const root = typeof document !== 'undefined' ? document.getElementById('root') : null;
  if (!viewport || !root) return;
  const update = () => {
    const hidden = Math.max(0, Math.round(window.innerHeight - viewport.height));
    // Pinch zoom also reduces viewport.height. Leave page sizing and panning to the browser during zoom.
    const open = viewport.scale === 1 && hidden > 80;
    root.style.height = open ? `${Math.round(viewport.height)}px` : '';
    if (open && (window.scrollY || viewport.offsetTop)) window.scrollTo(0, 0); // undo Safari's slide
    const next = open ? hidden : 0;
    if (next !== inset) {
      inset = next;
      listeners.forEach((l) => l());
    }
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  update();
}

/** How much of the bottom of the window the keyboard covers (0 when it's closed, and on Android). */
export function useKeyboardInset() {
  return useSyncExternalStore(
    (onChange) => {
      listeners.add(onChange);
      return () => listeners.delete(onChange);
    },
    () => inset,
    () => 0,
  );
}
