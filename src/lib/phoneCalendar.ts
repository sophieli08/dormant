// Add a plan to the phone's own calendar. Only the iOS app can (phoneCalendar.native.ts); the
// website gives you an .ics file instead (CalendarSheet.tsx).
import type { CalendarEvent } from './calendar';

export async function addToPhoneCalendar(_event: CalendarEvent): Promise<void> {}
