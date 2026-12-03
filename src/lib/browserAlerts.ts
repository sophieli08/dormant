// Focus mode alerts on the website: the browser can't schedule notifications ahead like
// the phone can, so we set timers while the tab is open. When one goes off it plays a
// chime and, if the tab is in the background and the browser allows it, shows a notification.
// Browsers slow down timers in background tabs, so an alert can come up to about a minute late.

export type BrowserAlert = { inMs: number; title: string; body: string };

let timers: ReturnType<typeof setTimeout>[] = [];
let audio: AudioContext | null = null;

export function clearBrowserAlerts() {
  timers.forEach(clearTimeout);
  timers = [];
}

export function scheduleBrowserAlerts(alerts: BrowserAlert[]) {
  clearBrowserAlerts();
  unlockSound();
  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
  for (const alert of alerts) timers.push(setTimeout(() => ring(alert), alert.inMs));
}

function ring({ title, body }: BrowserAlert) {
  chime();
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return; // they're looking at the timer: the chime is enough
  try {
    new Notification(title, { body, icon: '/favicon.ico', tag: 'dormant-phase' });
  } catch {
    // Chrome on Android only shows notifications from a service worker; the chime still played
  }
}

// Browsers only allow sound after the person has tapped something, so we get the audio
// ready now (this runs right after they start, resume or change a session).
function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch {
    audio = null;
  }
}

// Two soft rising notes, made in code so there's no sound file to load
function chime() {
  if (!audio) return;
  const start = audio.currentTime;
  [660, 880].forEach((frequency, i) => {
    const t = start + i * 0.22;
    const tone = audio!.createOscillator();
    const volume = audio!.createGain();
    tone.type = 'sine';
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0, t);
    volume.gain.linearRampToValueAtTime(0.25, t + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    tone.connect(volume).connect(audio!.destination);
    tone.start(t);
    tone.stop(t + 0.55);
  });
}
