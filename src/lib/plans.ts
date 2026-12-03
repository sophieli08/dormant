// Dates and labels for study plans. Times are the phone's own time zone (where you'll be).
import type { Plan, PlanStatus } from '@/types';
import { useEffect, useState } from 'react';

const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60_000;
const PLAN_TIME_STEP = 15;

export function startOfDay(d: Date) {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

export function sameDay(a: Date, b: Date) {
  return a.toDateString() === b.toDateString();
}

export function nextPlanStart(now = new Date()) {
  const minutesToNext = PLAN_TIME_STEP - now.getMinutes() % PLAN_TIME_STEP;
  return now.getTime() + minutesToNext * MINUTE_MS - now.getSeconds() * 1000 - now.getMilliseconds();
}

export function planStartTimes(day: Date, now: Date, length: number, ...include: (number | undefined)[]) {
  const midnight = startOfDay(day);
  const nextMidnight = new Date(midnight);
  nextMidnight.setDate(midnight.getDate() + 1);
  const times = [];
  for (let time = midnight.getTime(); time < nextMidnight.getTime(); time += PLAN_TIME_STEP * MINUTE_MS) {
    if (time + length * MINUTE_MS > now.getTime()) times.push(time);
  }
  for (const time of include) {
    if (time !== undefined && sameDay(new Date(time), day) && !times.includes(time)) times.push(time);
  }
  return times.sort((a, b) => a - b);
}

export function planStartOnDay(day: Date, start: number, now: Date, length: number, originalStart?: number) {
  const previous = new Date(start);
  const matchingTime = new Date(day);
  matchingTime.setHours(previous.getHours(), previous.getMinutes(), 0, 0);
  const target = sameDay(previous, day) ? start : matchingTime.getTime();
  const times = planStartTimes(day, now, length, originalStart);
  return times.reduce((closest, time) => (
    Math.abs(time - target) < Math.abs(closest - target) ? time : closest
  ), times[0] ?? target);
}

// Today and the 6 days after it (the week strip on Plans: plans are made for the days ahead)
export function nextSevenDays(now = new Date()): Date[] {
  const today = startOfDay(now);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    return d;
  });
}

// "Today", "Tomorrow", "Thu, Dec 3"
export function planDay(iso: string, now = new Date()) {
  const d = new Date(iso);
  if (sameDay(d, now)) return 'Today';
  if (sameDay(d, new Date(now.getTime() + DAY_MS))) return 'Tomorrow';
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

// "THU 3": a day header in the plans list
export function dayHeader(d: Date) {
  return `${d.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()} ${d.getDate()}`;
}

// 20:00 → "8 PM", 22:30 → "10:30 PM"; withPeriod false → "8"
export function clock(d: Date, withPeriod = true) {
  const h = d.getHours() % 12 || 12;
  const m = d.getMinutes();
  const time = m ? `${h}:${String(m).padStart(2, '0')}` : `${h}`;
  return withPeriod ? `${time} ${d.getHours() < 12 ? 'AM' : 'PM'}` : time;
}

// "8-10:30 PM", or "11 AM-1 PM" when it crosses noon
export function timeRange(startIso: string, endIso: string) {
  const a = new Date(startIso);
  const b = new Date(endIso);
  const samePeriod = a.getHours() < 12 === b.getHours() < 12 && sameDay(a, b);
  return `${clock(a, !samePeriod)}-${clock(b)}`;
}

export const isHappening = (p: Pick<Plan, 'startsAt' | 'endsAt'>, now = Date.now()) =>
  new Date(p.startsAt).getTime() <= now && now < new Date(p.endsAt).getTime();
export const isOver = (p: Pick<Plan, 'endsAt'>, now = Date.now()) => new Date(p.endsAt).getTime() <= now;

// "started 40 min ago", "starts in 15 min", "ends in 1h 10m"
export function relative(iso: string, now = Date.now()) {
  const min = Math.round((new Date(iso).getTime() - now) / 60000);
  const span = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}` : `${m} min`);
  return min >= 0 ? `in ${span(min)}` : `${span(-min)} ago`;
}

// "Usually quiet at 8 PM" from about how many people study there then
export function usualLabel(count: number, at: string) {
  const when = clock(new Date(at));
  if (count < 3) return `Usually quiet at ${when}`;
  if (count < 10) return `Usually a few people at ${when}`;
  return `Usually busy at ${when}`;
}

// The spot's hours on the plan's day → "open til 2 AM", "open 24 hours", "closed that day"
export function hoursThatDay(week: { day: string; hours: string }[], iso: string) {
  const day = new Date(iso).toLocaleDateString('en-US', { weekday: 'short' }); // "Thu"
  const hours = week.find((d) => d.day === day)?.hours;
  if (!hours) return null;
  if (hours === 'Closed') return 'closed that day';
  if (hours === 'Open 24 hours') return 'open 24 hours';
  const close = hours.split('-')[1]?.trim().replace(':00', ''); // "2:00 AM" → "2 AM"
  return close ? `open til ${close}` : null;
}

export const STATUS_LABEL: Record<PlanStatus, string> = {
  going: 'Going',
  maybe: 'Maybe',
  declined: 'Can’t go',
  invited: 'Not answered',
};

// "Carol, Ryan + 2": names of the people going, other than you
export function goingNames(plan: Plan, max = 2) {
  const going = plan.people.filter((p) => !p.isYou && p.status === 'going').map((p) => p.name.split(' ')[0]);
  if (going.length === 0) return 'Just you so far';
  const shown = going.slice(0, max).join(', ');
  return going.length > max ? `${shown} + ${going.length - max}` : shown;
}

// "Kevin & Carol", "Kevin, Carol & Ryan", "Kevin, Carol + 3"
export function listNames(names: string[]) {
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 3) return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
  return `${names.slice(0, 2).join(', ')} + ${names.length - 2}`;
}

// The time now, updated every 30 s, so "happening now" and "starts in" move on by themselves
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now()); // () => : read the clock once, not on every redraw
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}
