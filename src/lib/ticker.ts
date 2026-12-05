// setTimeout that keeps its pace while dormant is in a background tab. Browsers slow a hidden tab's
// own timers down (Chrome: at most once a second, then once a minute after 5 minutes), but not a
// worker's. A computer keeps recording in the background (device.ts), so the camera's photos and
// the live pictures for your other device are timed from a tiny worker while the tab is hidden.
let worker: Worker | null | undefined;
const waiting = new Map<number, () => void>();
let nextId = 0;

function ticker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    const source = 'onmessage = (e) => setTimeout(() => postMessage(e.data.id), e.data.ms);';
    worker = new Worker(URL.createObjectURL(new Blob([source], { type: 'text/javascript' })));
    worker.onmessage = (e: MessageEvent<number>) => {
      const run = waiting.get(e.data);
      waiting.delete(e.data);
      run?.();
    };
  } catch {
    worker = null; // no workers here: plain timers
  }
  return worker;
}

/** Runs `fn` after `ms`, on time even in a hidden tab. Returns a cancel function. */
export function later(fn: () => void, ms: number): () => void {
  const w = typeof document !== 'undefined' && document.visibilityState === 'hidden' ? ticker() : null;
  if (!w) {
    const timer = setTimeout(fn, ms);
    return () => clearTimeout(timer);
  }
  const id = ++nextId;
  waiting.set(id, fn);
  w.postMessage({ id, ms });
  return () => {
    waiting.delete(id);
  };
}

/** Runs `fn` every `ms` (see later). Returns a stop function. */
export function every(fn: () => void, ms: number): () => void {
  let stop = () => {};
  let stopped = false;
  const loop = () => {
    if (stopped) return;
    fn();
    stop = later(loop, ms);
  };
  stop = later(loop, ms);
  return () => {
    stopped = true;
    stop();
  };
}
