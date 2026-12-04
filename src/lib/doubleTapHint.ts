// "Double-tap to ❤️": a hint on feed videos for people who don't know about double tapping yet.
// It shows on one video per visit, on the first few visits, and never again once you've double
// tapped a video (remembered on this device).
const LEARNED = 'dormant.doubleTapLearned';
const VISITS = 'dormant.doubleTapHints';
const MAX_VISITS = 6;

let shownThisVisit = false;

/** True once per visit, for the first video that asks, until you've learned it. */
export function takeDoubleTapHint(): boolean {
  if (shownThisVisit) return false;
  shownThisVisit = true;
  try {
    if (localStorage.getItem(LEARNED)) return false;
    const visits = Number(localStorage.getItem(VISITS)) || 0;
    if (visits >= MAX_VISITS) return false;
    localStorage.setItem(VISITS, String(visits + 1));
    return true;
  } catch {
    return false;
  }
}

/** You double tapped a video: no more hints. */
export function learnedDoubleTap() {
  shownThisVisit = true;
  try { localStorage.setItem(LEARNED, '1'); } catch {}
}
