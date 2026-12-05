// A plan as a calendar event: a Google Calendar link (optionally inviting people by email) and an
// .ics file for Apple Calendar and the rest. Pure: no React, so it's easy to check on its own.
import type { Plan } from '@/types';

const SITE_URL = 'https://trydormant.vercel.app'; // when there's no browser to ask (same as invite.ts)

export type CalendarEvent = {
  uid: string;
  title: string;
  start: Date;
  end: Date;
  location: string;
  details: string; // plain text, newlines allowed
  url: string;     // the plan's page
};

// The page that opens the plan: this site's own address when we're in a browser
export function planLink(planId: string, origin = typeof window !== 'undefined' && window.location?.origin ? window.location.origin : SITE_URL) {
  return `${origin}/plan/${planId}`;
}

// "Kevin, Carol + 3": who's going, with "You" swapped for your name (the event may end up in a
// friend's calendar, where "You" would mean them)
function goingNames(plan: Pick<Plan, 'people'>, myName?: string) {
  const names = plan.people
    .filter((p) => p.isHost || p.status === 'going')
    .map((p) => (p.isYou ? myName?.trim() || '' : p.name).split(' ')[0])
    .filter(Boolean);
  if (names.length <= 1) return names[0] ?? '';
  if (names.length <= 4) return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
  return `${names.slice(0, 3).join(', ')} + ${names.length - 3}`;
}

export function planEvent(
  plan: Pick<Plan, 'id' | 'title' | 'startsAt' | 'endsAt' | 'people'> & { spot: Pick<Plan['spot'], 'name' | 'address'> },
  opts: { myName?: string; origin?: string } = {},
): CalendarEvent {
  const url = planLink(plan.id, opts.origin);
  const address = plan.spot.address?.trim();
  const going = goingNames(plan, opts.myName);
  return {
    uid: `plan-${plan.id}@trydormant.vercel.app`,
    title: plan.title,
    start: new Date(plan.startsAt),
    end: new Date(plan.endsAt),
    // spot addresses are street addresses at Penn ("3420 Walnut Street"), as on the spot page
    location: address ? `${plan.spot.name}, ${address}, Philadelphia, PA` : plan.spot.name,
    details: [going && `Going: ${going}`, `Study plan on dormant: ${url}`].filter(Boolean).join('\n'),
    url,
  };
}

// 2026-12-06T04:30:00.000Z → "20261206T043000Z"
export function utcStamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

// Google Calendar's "new event" page, filled in. guests: emails Google invites from your own account.
export function googleCalendarUrl(e: CalendarEvent, guests: string[] = []) {
  const params = [
    ['action', 'TEMPLATE'],
    ['text', e.title],
    ['dates', `${utcStamp(e.start)}/${utcStamp(e.end)}`],
    ['location', e.location],
    ['details', e.details],
    ...(guests.length ? [['add', guests.join(',')]] : []),
  ];
  return `https://calendar.google.com/calendar/render?${params.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
}

// RFC 5545 text: backslash, semicolon, comma and newlines are escaped
function escapeText(s: string) {
  return s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

// Lines are at most 75 octets (UTF-8 bytes); longer ones continue on lines starting with a space.
// Never splits a character in two.
function fold(line: string) {
  const out: string[] = [];
  let current = '';
  let bytes = 0;
  for (const ch of line) {
    const size = new TextEncoder().encode(ch).length;
    const limit = out.length === 0 ? 75 : 74; // the leading space counts on continuation lines
    if (bytes + size > limit) {
      out.push(current);
      current = '';
      bytes = 0;
    }
    current += ch;
    bytes += size;
  }
  out.push(current);
  return out.join('\r\n ');
}

export function icsFile(e: CalendarEvent, now = new Date()) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//dormant//study plans//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${e.uid}`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(e.start)}`,
    `DTEND:${utcStamp(e.end)}`,
    `SUMMARY:${escapeText(e.title)}`,
    `LOCATION:${escapeText(e.location)}`,
    `DESCRIPTION:${escapeText(e.details)}`,
    `URL:${e.url}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

// "a@b.co, c@d.edu; e@f.org" → each address, and whichever don't look like one
export function parseEmails(text: string) {
  const all = text.split(/[\s,;]+/).map((s) => s.trim()).filter(Boolean);
  const valid = all.filter((s) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s));
  const invalid = all.filter((s) => !valid.includes(s));
  return { valid: [...new Set(valid.map((s) => s.toLowerCase()))], invalid };
}
