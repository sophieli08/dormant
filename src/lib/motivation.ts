import { dayPart, type DayPart } from './daytime';

// The line under the greeting on Home ("Good evening, Sophie / One more session before bed?"),
// a nudge to lock in. A new one each time Home opens, from lines that fit any time plus lines
// for this part of the day (so "Up late?" gets a late-night line, not "Early start").

const ANY_TIME = [
  'Ready to lock in?',
  'Future you will thank you.',
  'Just one focus block. You’ve got this.',
  'Phone down, timer on.',
  'Small sessions add up.',
  'No better time than now.',
  'Lock in now, relax later.',
  'Start the timer. The hardest part is starting.',
];

const BY_TIME: Record<DayPart, string[]> = {
  morning: ['Early start, easy win.', 'Get a session in before class.', 'Fresh brain, fresh start.', 'Win the morning.'],
  afternoon: ['Beat the afternoon slump.', 'One session before dinner?', 'Halfway through the day. Keep going.', 'Grab a spot and lock in.'],
  evening: ['One more session before bed?', 'The library’s calling.', 'Evenings are for locking in.', 'Finish the day strong.'],
  night: ['One last push, then sleep.', 'Quiet hours are the best hours.', 'Finish strong, then get some rest.', 'Night owl mode: on.'],
};

let last: string | undefined;

/** A motivating line for now, never the same as the one shown last time. */
export function motivation(now = new Date()) {
  const options = [...ANY_TIME, ...BY_TIME[dayPart(now)]].filter((m) => m !== last);
  last = options[Math.floor(Math.random() * options.length)];
  return last;
}
