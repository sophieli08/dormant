// Focus mode (Pomodoro): a focus block, then a break, repeating (25 + 5 minutes unless you change it).
// Everything is worked out from the session's elapsed time (pauses already removed),
// so it stays right after pausing, leaving the screen, or reopening the app.

// The default lengths. Each person can change theirs on Profile; each session keeps
// the lengths it started with (session.focusMinutes / breakMinutes).
export const FOCUS_MIN = 25;
export const BREAK_MIN = 5;

export type PomodoroState = {
  phase: 'focus' | 'break';
  block: number;          // 1, 2, 3, ...
  phaseLeftMs: number;    // time left in this focus or break
  phaseProgress: number;  // 0 → 1 through this focus or break
};

export function pomodoro(elapsedMs: number, focusMin = FOCUS_MIN, breakMin = BREAK_MIN): PomodoroState {
  const FOCUS_MS = focusMin * 60_000;
  const BLOCK_MS = (focusMin + breakMin) * 60_000;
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
