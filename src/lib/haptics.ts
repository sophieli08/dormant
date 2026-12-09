// A light tap you feel, for moments like letting go to refresh.
//   Android (Chrome, Firefox): the vibration API.
//   iPhone (Safari 18+): Safari has no vibration API, but flipping a native switch
//   (<input type="checkbox" switch>) plays the system tap. So: click a hidden one.
// Elsewhere (computers, older iPhones) nothing happens. Call it from a touch or click handler:
// browsers only allow either one in response to a person's own gesture.
export function tap() {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.vibrate(10)) return;
  if (typeof document === 'undefined') return;
  const label = document.createElement('label');
  label.setAttribute('aria-hidden', 'true');
  label.style.display = 'none';
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.setAttribute('switch', '');
  label.appendChild(input);
  document.body.appendChild(label);
  label.click();
  label.remove();
}

// The others are the same light tap on the website (only Android can vary it, by vibrating longer).
function vibrate(pattern: number | number[]) {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function' && navigator.vibrate(pattern);
}

/** A firmer tap, for settling into something (Lock in). */
export function thud() {
  if (!vibrate(25)) tap();
}

/** Two quick taps, for something good (a streak day, a block done). */
export function success() {
  if (!vibrate([12, 70, 18])) tap();
}
