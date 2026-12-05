// The app icon changed (December 5, 2026). An iPhone keeps the icon a home screen app had when it
// was added and never fetches a new one, so people who added dormant before then have to delete it
// and add it again to get the new one. AddToHomeScreen.tsx shows them a note, once.
//
// Worked out as the app starts (imported first thing by _layout.tsx), before anything is saved:
// a home screen app that already has dormant's things saved was added before, with the old icon;
// one with nothing saved was just added, so it already has the new icon.
const KEY = 'dormant.newIconSeen';

function check() {
  try {
    if (localStorage.getItem(KEY)) return false;
    const usedBefore = Object.keys(localStorage).some((k) => k.startsWith('dormant.') || k.startsWith('sb-'));
    if (!usedBefore) localStorage.setItem(KEY, '1'); // just added: it has the new icon
    return usedBefore;
  } catch {
    return false;
  }
}

let needed = typeof window !== 'undefined' && check();

/** This home screen app was added before the icon changed, and the note hasn't been closed yet. */
export const needsNewIconNote = () => needed;

export function newIconNoteSeen() {
  needed = false;
  try {
    localStorage.setItem(KEY, '1');
  } catch {}
}
