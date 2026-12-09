// The + by the tabs: "take me to Lock in". The tab bar asks; Home (which has the Lock in card)
// listens and scrolls the card into view, wherever you'd scrolled the feed to.
const listeners = new Set<() => void>();

export function showLockIn() {
  listeners.forEach((listener) => listener());
}

export function onShowLockIn(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
