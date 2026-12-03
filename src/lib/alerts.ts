import type { StudySession } from '@/types';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { BrowserAlert, clearBrowserAlerts, scheduleBrowserAlerts } from './browserAlerts';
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
// On the website the alerts are timers in the open tab instead (see browserAlerts.ts).
export async function syncPhaseAlerts(session: StudySession | null) {
  const web = Platform.OS === 'web';
  try {
    if (web) clearBrowserAlerts();
    else await Notifications.cancelAllScheduledNotificationsAsync();
    if (!session || session.endedAt || session.mode !== 'focus' || session.pausedAt) return;
    if (!getSettings().alerts) return;

    const alerts = upcomingPhaseEnds(session);
    if (web) return scheduleBrowserAlerts(alerts);

    const permission = await Notifications.getPermissionsAsync();
    if (!permission.granted) {
      if (!permission.canAskAgain) return;
      if (!(await Notifications.requestPermissionsAsync()).granted) return;
    }

    for (const { inMs, title, body } of alerts) {
      await Notifications.scheduleNotificationAsync({
        content: { title, body },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(Date.now() + inMs) },
      });
    }
  } catch {
    // alerts are an extra: never let them break the timer
  }
}

// The next AHEAD focus-block and break ends of a running session, and what to say at each
function upcomingPhaseEnds(session: StudySession): BrowserAlert[] {
  const focusMs = (session.focusMinutes ?? FOCUS_MIN) * 60_000;
  const breakMin = session.breakMinutes ?? BREAK_MIN;
  const blockMs = focusMs + breakMin * 60_000;
  const now = elapsedMs(session);

  // the next focus ends (k·block + focus) and break ends ((k+1)·block), after now
  const alerts: BrowserAlert[] = [];
  for (let k = Math.floor(now / blockMs); alerts.length < AHEAD; k++) {
    const focusEnd = k * blockMs + focusMs;
    const breakEnd = (k + 1) * blockMs;
    if (focusEnd > now) {
      alerts.push({ inMs: focusEnd - now, title: 'Break time', body: `Block ${k + 1} done. Take ${breakMin} minutes.` });
    }
    if (breakEnd > now && alerts.length < AHEAD) {
      alerts.push({ inMs: breakEnd - now, title: 'Back to it', body: `Block ${k + 2} starts now.` });
    }
  }
  return alerts;
}
