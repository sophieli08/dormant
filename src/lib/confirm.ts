// Ask "are you sure?" and wait for the answer: `if (await confirm('End session?')) ...`
//
// Shown by the app itself (ConfirmDialog, mounted once at the root), not the browser's confirm box.
// The browser's box freezes the page while it's open (no timelapse photos) and, on iPhones,
// interrupts the camera: pressing End and then Cancel left the timelapse stuck on a paused camera.
// Falls back to the browser's box only if the dialog isn't mounted.
type Request = { title: string; message?: string; okText: string; cancelText: string; resolve: (ok: boolean) => void };

let current: Request | null = null;
const listeners = new Set<() => void>();
let mounted = 0;

export function confirm(title: string, message?: string, okText = 'OK', cancelText = 'Cancel'): Promise<boolean> {
  if (!mounted) return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
  current?.resolve(false); // a second question replaces an unanswered one
  return new Promise((resolve) => {
    current = { title, message, okText, cancelText, resolve };
    listeners.forEach((l) => l());
  });
}

/** Just tell them something, with one OK button (no Cancel). */
export async function notice(title: string, message?: string): Promise<void> {
  await confirm(title, message, 'OK', '');
}

/** For ConfirmDialog: the open question (or null), and answering it. */
export const confirmStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    mounted++;
    return () => {
      listeners.delete(listener);
      mounted--;
    };
  },
  get: () => current,
  answer(ok: boolean) {
    const request = current;
    current = null;
    listeners.forEach((l) => l());
    request?.resolve(ok);
  },
};
