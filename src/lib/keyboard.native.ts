import { useSyncExternalStore } from 'react';
import { Dimensions, Keyboard, LayoutAnimation, type KeyboardEvent } from 'react-native';

// The on-screen keyboard in the iPhone app (keyboard.ts is the website's). iOS draws the keyboard
// over the app without moving anything, so bottom sheets and screens with a text box at the bottom
// (comments, messages) lift by keyboardInset to keep what you're typing in view. The lift moves
// with the keyboard's own slide.

let inset = 0;
const listeners = new Set<() => void>();
let watching = false;

function set(e: KeyboardEvent, next: number) {
  next = Math.max(0, Math.round(next));
  if (next === inset) return;
  if (e.duration) {
    LayoutAnimation.configureNext({
      duration: e.duration,
      update: { duration: e.duration, type: LayoutAnimation.Types.keyboard },
    });
  }
  inset = next;
  listeners.forEach((l) => l());
}

export function watchKeyboard() {
  if (watching) return;
  watching = true;
  // how much it covers once it has moved: closing (or a floating iPad keyboard) covers nothing
  Keyboard.addListener('keyboardWillChangeFrame', (e) => set(e, Dimensions.get('window').height - e.endCoordinates.screenY));
  Keyboard.addListener('keyboardWillHide', (e) => set(e, 0));
}

/** How much of the bottom of the screen the keyboard covers (0 when it's closed). */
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
