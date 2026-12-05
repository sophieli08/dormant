// Runs `fn` now if the page is on screen, or as soon as it comes back on screen. Returns a cleanup
// that cancels the wait. For read receipts: a chat open in a hidden tab (or a locked phone) hasn't
// been read yet, so it only counts as read once you can actually see it.
export function whenOnScreen(fn: () => void): () => void {
  if (typeof document === 'undefined' || document.visibilityState === 'visible') {
    fn();
    return () => {};
  }
  const check = () => {
    if (document.visibilityState !== 'visible') return;
    document.removeEventListener('visibilitychange', check);
    fn();
  };
  document.addEventListener('visibilitychange', check);
  return () => document.removeEventListener('visibilitychange', check);
}
