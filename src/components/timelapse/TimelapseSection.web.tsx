import { AppSwitch } from '@/components/AppSwitch';
import { AppText } from '@/components/AppText';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { formatMinutes } from '@/lib/format';
import { getSettings } from '@/lib/settings';
import { timelapseSupported } from '@/lib/timelapse';
import { cameraErrorMessage, cameraLive, startCamera, stopCamera, useCamera } from '@/lib/webCamera';
import { countFrames, keepStorage } from '@/lib/webFrames';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { TimelapseCamera } from './TimelapseCamera';
import { Rect, TimelapseViewer } from './TimelapseViewer';

type Props = { sessionId: string; paused: boolean; elapsedMs: number };

const EVERY_MS = 3000; // one photo every 3 seconds, like the phone app
const NOTICE_AFTER_MS = 15_000; // away longer than this: say the timelapse paused

// The website's "Record timelapse" switch (the phone app's is TimelapseSection.tsx). Front camera
// only; photos go to the browser's storage. A website can only use the camera while its tab is open
// and on screen, so this also handles leaving it:
//   - keeps the screen from turning off while recording (a locked phone stops the camera)
//   - leave the tab and come back: the camera turns back on by itself, with "Paused while you were away (4m)"
//   - close or reload the tab: the photos are already saved; opening the timer again picks up the
//     same timelapse (or, if the camera can't turn on by itself, says the photos are safe)
//   - desktop browsers ask "Leave site?" before closing a recording tab
//   - the browser's storage is full: stops and says so (what's recorded is kept)
export function TimelapseSection({ sessionId, paused, elapsedMs }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { live, storageFull } = useCamera();
  const [on, setOn] = useState(false); // off by default: the camera only runs when you ask
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string>(); // red line under the switch
  const [notice, setNotice] = useState<string>(); // green line: "Paused while you were away..."
  const tile = useRef<ComponentRef<typeof Pressable>>(null);
  const [zoomFrom, setZoomFrom] = useState<Rect>();
  const [closing, setClosing] = useState(false);
  const recording = on && !storageFull; // out of room: the camera stopped itself (webCamera.ts)

  async function turnOn() {
    setProblem(undefined);
    setStarting(true);
    try {
      await startCamera();
      keepStorage();
      setOn(true);
      return true;
    } catch (e) {
      setProblem(cameraErrorMessage(e));
      return false;
    } finally {
      setStarting(false);
    }
  }

  function turnOff() {
    stopCamera();
    setOn(false);
    setNotice(undefined);
  }

  // When the timer opens: start by itself right after you lock in (Profile → Timelapse "On"),
  // or pick the timelapse back up if this session already has photos (the tab was closed or reloaded).
  const startedFresh = useRef(elapsedMs < 60_000);
  useEffect(() => {
    if (!timelapseSupported) return;
    let cancelled = false;
    countFrames(sessionId)
      .catch(() => 0)
      .then(async (saved) => {
        if (cancelled || (saved === 0 && !(startedFresh.current && getSettings().timelapse))) return;
        const ok = await turnOn();
        if (cancelled || saved === 0) return;
        if (ok) setNotice('Picked up your timelapse where it left off');
        else setProblem(`Your timelapse so far is saved. Turn it back on to keep recording.`);
      });
    return () => {
      cancelled = true;
      stopCamera(); // leaving the timer screen turns the camera off
    };
  }, [sessionId]);

  // Leaving the tab. Phones stop the camera when the page is hidden; turn it back on when you return.
  useEffect(() => {
    if (!recording) return;
    let hiddenAt: number | undefined;

    async function visibility() {
      if (document.visibilityState === 'hidden') {
        hiddenAt = Date.now();
        tellAway();
        return;
      }
      const away = hiddenAt ? Date.now() - hiddenAt : 0;
      hiddenAt = undefined;
      if (!cameraLive()) {
        try {
          await startCamera();
        } catch {
          setOn(false);
          setNotice(undefined);
          setProblem('The camera turned off while you were away. Your photos so far are saved: turn it back on to keep recording.');
          return;
        }
      }
      const awayText = away < 60_000 ? `${Math.round(away / 1000)}s` : formatMinutes(away / 60000);
      if (away > NOTICE_AFTER_MS) setNotice(`Paused while you were away (${awayText}). Recording again.`);
    }

    // desktop browsers ask "Leave site?" (phones usually close without asking; the photos are saved anyway)
    function beforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }

    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('beforeunload', beforeUnload);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [recording]);

  // The camera stopped while you're looking (another app took it, the phone interrupted it): try once more
  useEffect(() => {
    if (!recording || live || starting || document.visibilityState !== 'visible') return;
    const retry = setTimeout(() => {
      if (cameraLive()) return;
      startCamera().catch(() => {
        setOn(false);
        setProblem('The camera stopped. Your photos so far are saved: turn it back on to keep recording.');
      });
    }, 1000);
    return () => clearTimeout(retry);
  }, [recording, live, starting]);

  useWakeLock(recording);

  function openBig() {
    tile.current?.measureInWindow((x, y, width, height) => {
      setClosing(false);
      setZoomFrom({ x, y, width, height });
    });
  }

  if (!timelapseSupported) return null; // a very old browser

  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <View style={styles.inline}>
          <AppText weight="semibold" size={18} style={{ flexShrink: 1 }}>
            Record timelapse
          </AppText>
          <AppSwitch
            value={recording}
            onValueChange={(v) => {
              if (v) turnOn();
              else turnOff();
            }}
            disabled={starting}
            accessibilityLabel="Record timelapse"
          />
        </View>
        {problem || (on && storageFull) ? (
          <AppText size={13} color={colors.error}>
            {problem ?? 'This browser is out of room for photos, so the timelapse stopped. What’s recorded so far is saved.'}
          </AppText>
        ) : (
          <AppText size={13} color={colors.sage}>
            {notice ?? (recording ? 'Keep this tab open and on screen to record. Tap the preview for full screen.' : 'Photos stay in this browser until you share them.')}
          </AppText>
        )}
      </View>
      {recording && (
        <View style={styles.previewRow}>
          <Pressable ref={tile} onPress={openBig} accessibilityRole="button" accessibilityLabel="See the camera full screen">
            {zoomFrom ? <View style={styles.tilePlaceholder} /> : <TimelapseCamera sessionId={sessionId} paused={paused} everyMs={EVERY_MS} />}
          </Pressable>
          <View style={{ gap: 8, alignSelf: 'flex-start', flexShrink: 1 }}>
            <Squishy onPress={openBig} style={styles.full} accessibilityRole="button" accessibilityLabel="Full screen">
              <Ionicons name="expand-outline" size={18} color={colors.forest} />
              <AppText weight="semibold" size={15}>
                Full screen
              </AppText>
            </Squishy>
            <AppText size={12} color={colors.mutedStrong}>
              Dims after 5 seconds to save battery. Tap to wake.
            </AppText>
          </View>
          {zoomFrom && (
            <TimelapseViewer
              from={zoomFrom}
              sessionId={sessionId}
              paused={paused}
              everyMs={EVERY_MS}
              facing="front"
              lenses={[]}
              lens=""
              onLensInfo={() => {}}
              onPickLens={() => {}}
              elapsedMs={elapsedMs}
              closing={closing}
              onRequestClose={() => setClosing(true)}
              onClosed={() => {
                setZoomFrom(undefined);
                setClosing(false);
              }}
            />
          )}
        </View>
      )}
    </View>
  );
}

// Best-effort heads-up when you leave the tab mid-recording. Browsers only show it if notifications
// were allowed (the focus-block alerts ask), and phones often don't at all; the notice on return covers that.
function tellAway() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  try {
    new Notification('Your timelapse paused', { body: 'Come back to dormant to keep recording.', icon: '/icons/icon-192.png', tag: 'dormant-timelapse' });
  } catch {
    // Chrome on Android only shows notifications from a service worker
  }
}

// Keeps the screen on while recording (a locked phone can't take photos). The browser lets go of
// it whenever the tab is hidden, so ask again each time you come back.
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined;
    let stopped = false;
    const request = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock
        .request('screen')
        .then((l) => {
          if (stopped) l.release().catch(() => {});
          else lock = l;
        })
        .catch(() => {}); // e.g. battery saver: the screen may turn off, and the notice on return explains
    };
    request();
    document.addEventListener('visibilitychange', request);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', request);
      lock?.release().catch(() => {});
    };
  }, [active]);
}

const useStyles = makeStyles((colors) => ({
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  full: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, alignSelf: 'flex-start', backgroundColor: colors.surface, ...squircle(19) },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tilePlaceholder: { width: 96, height: 128, borderRadius: 12, backgroundColor: colors.pine },
}));
