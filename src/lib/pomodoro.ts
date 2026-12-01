// Focus mode (Pomodoro): 25 minutes of focus, then a 5-minute break, repeating.
// Everything is worked out from the session's elapsed time (pauses already removed),
// so it stays right after pausing, leaving the screen, or reopening the app.

export const FOCUS_MIN = 25;
export const BREAK_MIN = 5;
const FOCUS_MS = FOCUS_MIN * 60_000;
const BLOCK_MS = (FOCUS_MIN + BREAK_MIN) * 60_000;

export type PomodoroState = {
  phase: 'focus' | 'break';
  block: number;          // 1, 2, 3, ...
  phaseLeftMs: number;    // time left in this focus or break
  phaseProgress: number;  // 0 → 1 through this focus or break
};

export function pomodoro(elapsedMs: number): PomodoroState {
  const t = Math.max(0, elapsedMs);
  const done = Math.floor(t / BLOCK_MS); // finished blocks
  const inBlock = t - done * BLOCK_MS;
  const focusing = inBlock < FOCUS_MS;
  return {
    phase: focusing ? 'focus' : 'break',
    block: done + 1,
    phaseLeftMs: focusing ? FOCUS_MS - inBlock : BLOCK_MS - inBlock,
    phaseProgress: focusing ? inBlock / FOCUS_MS : (inBlock - FOCUS_MS) / (BLOCK_MS - FOCUS_MS),
  };
}
