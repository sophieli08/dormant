import type { StudySession } from '@/types';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { elapsedMs } from './format';
import { BREAK_MIN, FOCUS_MIN } from './pomodoro';
import { getSettings } from './settings';

// Focus mode alerts: a notification when each focus block or break ends, so you hear about it
// with the phone locked. While Dormant is open the timer buzzes instead, so no banner then.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: false,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
});

const AHEAD = 8; // how many block/break ends to schedule at once (4 hours of 25 + 5)

// Call whenever the running session changes (start, pause, resume, skip break, end):
// cancels the old alerts and schedules the next ones. Pass null when no session is running.
export async function syncPhaseAlerts(session: StudySession | null) {
  if (Platform.OS === 'web') return;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!session || session.endedAt || session.mode !== 'focus' || session.pausedAt) return;
    if (!getSettings().alerts) return;

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) return;
      if (!(await Notifications.requestPermissionsAsync()).granted) return;
    }

    const focusMs = (session.focusMinutes ?? FOCUS_MIN) * 60_000;
    const breakMin = session.breakMinutes ?? BREAK_MIN;
    const blockMs = focusMs + breakMin * 60_000;
    const now = elapsedMs(session);

    // the next focus ends (k·block + focus) and break ends ((k+1)·block), after now
    const ends: { at: number; breakStarts: boolean; block: number }[] = [];
    for (let k = Math.floor(now / blockMs); ends.length < AHEAD; k++) {
      const focusEnd = k * blockMs + focusMs;
      const breakEnd = (k + 1) * blockMs;
      if (focusEnd > now) ends.push({ at: focusEnd, breakStarts: true, block: k + 1 });
      if (breakEnd > now && ends.length < AHEAD) ends.push({ at: breakEnd, breakStarts: false, block: k + 2 });
    }

    for (const end of ends) {
      await Notifications.scheduleNotificationAsync({
        content: end.breakStarts
          ? { title: 'Break time', body: `Block ${end.block} done. Take ${breakMin} minutes.` }
          : { title: 'Back to it', body: `Block ${end.block} starts now.` },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + end.at - now) },
      });
    }
  } catch {
    // alerts are an extra: never let them break the timer
  }
}
