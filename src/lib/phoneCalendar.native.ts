// The iOS app's version of phoneCalendar.ts: opens iOS's own "New Event" sheet, filled in with the
// plan, to add it to whichever calendar you pick. That sheet doesn't need access to your calendars.
import * as Calendar from 'expo-calendar/legacy';
import type { CalendarEvent } from './calendar';

export async function addToPhoneCalendar(event: CalendarEvent): Promise<void> {
  await Calendar.createEventInCalendarAsync({
    title: event.title,
    startDate: event.start,
    endDate: event.end,
    location: event.location,
    notes: event.details,
    url: event.url,
  });
}
