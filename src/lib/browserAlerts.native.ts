// Focus mode alerts in the iOS app: real notifications, scheduled ahead with the phone, so "Break
// time" and "Back to it" arrive on time even when the phone is locked or dormant is closed.
// (The website can't do that: it sets timers while the tab is open, see browserAlerts.ts.)
// Same names as the website's file, so alerts.ts works the same on both.
import * as Notifications from 'expo-notifications';

export type BrowserAlert = { inMs: number; title: string; body: string };

// While dormant is open: show it as a banner with its sound (the timer screen also buzzes, PhaseBuzz)
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

const PHASE = 'dormant-phase'; // marks ours, so clearing never touches anything else

// One change at a time, in order: a quick pause then resume must not leave the older alerts behind
let queue: Promise<void> = Promise.resolve();
function next(step: () => Promise<void>) {
  queue = queue.then(step).catch(() => {}); // alerts are an extra: never let them break the timer
}

async function cancelOurs() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((n) => n.content.data?.kind === PHASE)
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
  );
}

export function clearBrowserAlerts() {
  next(cancelOurs);
}

export function scheduleBrowserAlerts(alerts: BrowserAlert[]) {
  next(async () => {
    await cancelOurs();
    // asked the first time a focus session starts: that's when the alerts are for
    let { status, canAskAgain } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && canAskAgain) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return;
    for (const alert of alerts) {
      await Notifications.scheduleNotificationAsync({
        content: { title: alert.title, body: alert.body, sound: 'default', data: { kind: PHASE } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: Math.max(1, Math.round(alert.inMs / 1000)) },
      });
    }
  });
}
