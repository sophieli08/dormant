import { AppText } from '@/components/AppText';
import { RevealText } from '@/components/Reveal';
import { noteRecording } from '@/lib/recording';
import { GlassSwitch } from '@/components/GlassSwitch';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { elapsedMs, formatMinutes, type SessionClock } from '@/lib/format';
import { getSettings } from '@/lib/settings';
import { timelapseSupported } from '@/lib/timelapse';
import { browserPermission } from '@/lib/browserPermissions';
import { cameraAlwaysAllowTip, cameraErrorMessage, cameraLive, currentCameraId, listCameras, startCamera, stopCamera, switchCamera, useCamera, type CameraChoice } from '@/lib/webCamera';
import { OptionSheet } from '@/components/OptionSheet';
import { countFrames, keepStorage } from '@/lib/webFrames';
import { claimAway, noteAway } from '@/lib/awayPause';
import { holdRecording, recordingInAnotherTab, useHandoff, type RemoteRecorder } from '@/lib/handoff';
import { isComputer } from '@/lib/device';
import type { StudySession } from '@/types';
import Ionicons from '@/components/Ionicons';
import { ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, View } from 'react-native';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { isVisible, onVisibilityChange } from '@/lib/visibility';
import { TimelapseCamera } from './TimelapseCamera';
import { Rect, TimelapseViewer } from './TimelapseViewer';
import { attempt, attemptSync } from '@/lib/attempt';

type Props = {
  sessionId: string;
  paused: boolean;
  clock: SessionClock; // the session's start and pauses: changes on pause and resume, not every second
  onSessionChange?: (session: StudySession) => void; // after the time away was counted as paused
  onTogglePause?: () => void; // full screen's pause / resume and end buttons
  onEnd?: () => void;
  ending?: boolean;
};

const NOTICE_AFTER_MS = 15_000; // away longer than this: say the session paused

const awayText = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}s` : formatMinutes(ms / 60000));

// The "Record timelapse" switch on the timer. Front camera only; photos go to the browser's storage. A website can only use the camera while its tab is open
// and on screen, so this also handles leaving it:
//   - keeps the screen from turning off while recording (a locked phone stops the camera)
//   - leave the tab and come back: resume the camera if permission is still granted
//   - close or reload the tab: the photos are already saved; opening the timer again picks up the
//     same timelapse (or, if the camera can't turn on by itself, says the photos are safe)
//   - desktop browsers ask "Leave site?" before closing a recording tab
//   - the browser's storage is full: stops and says so (what's recorded is kept)
export function TimelapseSection({ sessionId, paused, clock, onSessionChange, onTogglePause, onEnd, ending }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { live, storageFull } = useCamera();
  const [on, setOn] = useState(false); // turns on by itself right after you lock in (unless Profile → Timelapse is off)
  const [starting, setStarting] = useState(false);
  const [problem, setProblem] = useState<string>(); // red line under the switch
  const [notice, setNotice] = useState<string>(); // green line: "Paused while you were away..."
  const tile = useRef<ComponentRef<typeof Pressable>>(null);
  const [zoomFrom, setZoomFrom] = useState<Rect>();
  const [closing, setClosing] = useState(false);
  const closeViewer = useCallback(() => {
    setZoomFrom(undefined);
    setClosing(false);
  }, []);
  const recording = on && !storageFull; // out of room: the camera stopped itself (webCamera.ts)

  // While recording on a phone or tablet, leaving dormant pauses your session (its camera can't record
  // while you're away). When you're back (or open the timer again after closing the tab), that time
  // counts as paused. A computer keeps recording in the background (you're working on it), so it never
  // pauses there.
  const pausedNow = useRef(paused);
  const changed = useRef(onSessionChange);
  useEffect(() => {
    pausedNow.current = paused;
    changed.current = onSessionChange;
  });
  // Only the time between leaving and coming back counts, even if the app was closed and opened
  // on another screen first (awayPause.ts)
  async function settleAway() {
    const settled = await claimAway(sessionId);
    if (!settled) return; // too short, or couldn't reach the server: the time just counts as studied
    changed.current?.(settled.session);
    if (settled.awayMs > NOTICE_AFTER_MS) setNotice(`Your session paused while you were away (${awayText(settled.awayMs)}).`);
  }

  async function turnOn(access: 'lock-in' | 'resume' | 'manual', cancelled = () => false) {
    setProblem(undefined);
    setStarting(true);
    return await attempt(async () => {
      const started = await startCamera(access);
      if (!started || cancelled()) return false;
      keepStorage();
      setOn(true);
      return true;
    }, (e) => {
      if (!cancelled()) setProblem(cameraErrorMessage(e));
      return false;
    }, () => {
      if (!cancelled()) setStarting(false);
    });
  }

  function turnOff() {
    stopCamera();
    setOn(false);
    setNotice(undefined);
  }

  // Your other device (phone ↔ Mac): see what it's recording, and continue the timelapse here
  // (lib/handoff.ts). While this one records, it shows the other device what it's recording.
  const handoff = useHandoff(sessionId, {
    recording,
    startRecording: () => turnOn('manual'),
    stopRecording: turnOff,
    resumeRecording: () => turnOn('resume'),
  });

  // When the timer opens: start by itself right after you lock in (Profile → Timelapse, on unless you
  // turned it off; the browser asks for the camera if it hasn't been allowed yet, and if it's blocked the
  // line under the switch says how to allow it),
  // or pick the timelapse back up if this session already has photos (the tab was closed or reloaded).
  // Only on the device you locked in on: opening the timer on your other device (phone ↔ Mac) right
  // after shouldn't start a second, separate timelapse (that one shows "Continue here" instead).
  const [fresh] = useState(() => elapsedMs(clock) < 60_000 && lockedInHere(sessionId));
  const startedFresh = useRef(fresh);
  useEffect(() => {
    if (!timelapseSupported) return;
    let cancelled = false;
    queueMicrotask(settleAway); // the tab was closed while you were away
    countFrames(sessionId)
      .catch(() => 0)
      .then(async (saved) => {
        if (cancelled || (saved === 0 && !(startedFresh.current && getSettings().timelapse))) return;
        // another tab of this browser is already recording it (same photos): show that tab's picture instead
        if (await recordingInAnotherTab(sessionId)) return;
        if (saved > 0 && pausedNow.current) {
          // opened while paused: the camera stays off until you resume (below)
          keepStorage();
          setOn(true);
          return;
        }
        const allowed = (await browserPermission('camera')) === 'granted';
        const ok = await turnOn(saved > 0 ? 'resume' : 'lock-in', () => cancelled);
        if (cancelled) return;
        if (ok && saved > 0) setNotice('Picked up your timelapse where it left off');
        else if (ok && !allowed) setNotice(cameraAlwaysAllowTip()); // it had to ask: how to make that the last time
        if (!ok) setProblem((current) => current ?? (saved > 0
          ? 'Turn it back on to keep recording.'
          : 'Turn on Record timelapse to use the camera.'));
      });
    return () => {
      cancelled = true;
      stopCamera(); // leaving the timer screen turns the camera off
    };
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps -- once per session, when the timer opens

  // Leaving the tab. Phones stop the camera when the page is hidden; turn it back on when you return.
  useEffect(() => {
    if (!recording) return;
    async function visibility() {
      if (!isVisible()) {
        if (isComputer()) return; // keeps recording in the background (webRecorder.ts)
        // remembered in storage, so it still counts if the tab is closed while you're away
        if (!pausedNow.current) noteAway(sessionId);
        tellAway();
        return;
      }
      queueMicrotask(settleAway);
      if (pausedNow.current) return; // the camera is off while paused: resuming turns it on
      // give the phone a moment to hand the camera back (it unmutes by itself when it can)
      await new Promise((resolve) => setTimeout(resolve, 1200));
      if (!isVisible()) return;
      if (!cameraLive()) {
        try {
          if (await startCamera('resume')) return;
        } catch { /* stop recording when the camera cannot resume */ }
        setOn(false);
        setNotice(undefined);
        setProblem('The camera turned off while you were away. Turn it back on to keep recording.');
      }
    }

    // desktop browsers ask "Leave site?" (phones usually close without asking; the photos are saved anyway)
    function beforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = '';
    }

    const stopWatching = onVisibilityChange(() => void visibility());
    if (Platform.OS === 'web') window.addEventListener('beforeunload', beforeUnload);
    return () => {
      stopWatching();
      if (Platform.OS === 'web') window.removeEventListener('beforeunload', beforeUnload);
    };
  }, [recording, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Pausing the session turns the camera off (the light goes out, nothing records); resuming turns it
  // back on. Ending doesn't: the camera stays on until the recap.
  const cameraOff = paused && !ending;
  useEffect(() => {
    if (!on) return;
    if (cameraOff) {
      stopCamera();
      return;
    }
    if (cameraLive()) return;
    let cancelled = false;
    queueMicrotask(async () => {
      if (cancelled) return;
      const ok = await turnOn('manual', () => cancelled);
      if (!ok && !cancelled) setOn(false); // says why under the switch
    });
    return () => {
      cancelled = true;
    };
  }, [on, cameraOff]);

  // The camera stopped while you're looking (another app took it, the phone interrupted it): try once more
  useEffect(() => {
    if (!recording || cameraOff || live || starting || !isVisible()) return;
    const retry = setTimeout(async () => {
      if (cameraLive()) return;
      try {
        if (await startCamera('resume')) return;
      } catch { /* stop recording when the camera cannot resume */ }
      setOn(false);
      setProblem('The camera stopped. Turn it back on to keep recording.');
    }, 1000);
    return () => clearTimeout(retry);
  }, [recording, cameraOff, live, starting]);

  // More than one camera (a laptop's own and an iPhone through Continuity Camera, or a webcam):
  // say which one is recording and let you pick. The pick is remembered on this device.
  const [cameras, setCameras] = useState<CameraChoice[]>([]);
  const [choosingCamera, setChoosingCamera] = useState(false);
  useEffect(() => {
    if (!live) return;
    let stopped = false;
    const load = () => listCameras().then((list) => { if (!stopped) setCameras(list); });
    load();
    navigator.mediaDevices?.addEventListener?.('devicechange', load);
    return () => {
      stopped = true;
      navigator.mediaDevices?.removeEventListener?.('devicechange', load);
    };
  }, [live]);
  const cameraNow = live ? currentCameraId() : null;
  const cameraName = cameras.find((c) => c.id === cameraNow)?.label;
  async function chooseCamera(id: string) {
    setProblem(undefined);
    await attempt(async () => {
      await switchCamera(id);
    }, (e) => {
      setProblem(cameraErrorMessage(e));
    });
  }

  useWakeLock(recording && !cameraOff); // paused: the screen can turn off
  // Tells this browser's other tabs that this one is recording the session (so they don't start too)
  useEffect(() => (recording ? holdRecording(sessionId) : undefined), [recording, sessionId]);
  // profile links don't open while recording: leaving the timer would pause it (recording.ts)
  useEffect(() => {
    noteRecording(recording);
    return () => noteRecording(false);
  }, [recording]);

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
          {/* recording somewhere else: the card below has "Continue here", so no switch */}
          {(recording || !handoff.remote) && (
            <GlassSwitch
              value={recording}
              onValueChange={(v) => {
                if (v) turnOn('manual');
                else turnOff();
              }}
              disabled={starting}
              accessibilityLabel="Record timelapse"
            />
          )}
        </View>
        {handoff.error && (
          <RevealText key={handoff.error} size={13} color={colors.error}>{handoff.error}</RevealText>
        )}
        {handoff.status ? (
          <View style={styles.inlineStart}>
            <ActivityIndicator size="small" color={colors.sage} />
            <AppText size={13} color={colors.mutedStrong} style={{ flexShrink: 1 }}>
              {handoff.status.text}{handoff.status.percent !== undefined ? ` ${handoff.status.percent}%` : ''}
            </AppText>
          </View>
        ) : handoff.notice && !problem ? (
          <RevealText key={handoff.notice} size={13} color={colors.mutedStrong}>{handoff.notice}</RevealText>
        ) : null}
        {problem || (on && storageFull) ? (
          <AppText size={13} color={colors.error}>
            {problem ?? 'Out of space, so the timelapse stopped. What you have so far is saved.'}
          </AppText>
        ) : notice || recording ? (
          <AppText size={13} color={colors.mutedStrong}>
            {notice ?? (cameraOff
              ? 'Paused. The camera is off until you resume.'
              : isComputer()
              ? 'Keeps recording in the background as long as this tab stays open.'
              : Platform.OS === 'web'
              ? 'Keep this tab open and on screen to record.'
              : 'Keep dormant open and on screen to record.')}
          </AppText>
        ) : null}
        {recording && cameras.length > 1 && (
          <Pressable onPress={() => setChoosingCamera(true)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Camera: ${cameraName ?? 'unknown'}. Change camera.`} style={{ alignSelf: 'flex-start' }}>
            <AppText size={13} color={colors.mutedStrong}>
              {`Camera: ${cameraName ?? 'this one'} · `}
              <AppText size={13} weight="semibold" color={colors.forest}>Change</AppText>
            </AppText>
          </Pressable>
        )}
        <OptionSheet
          visible={choosingCamera}
          title="Camera"
          options={cameras.map((c) => ({ value: c.id, label: c.label }))}
          selected={cameraNow ?? ''}
          onSelect={(id) => void chooseCamera(id)}
          onClose={() => setChoosingCamera(false)}
        />
      </View>
      {!recording && handoff.remote && (
        // recording on your other device: its live picture, and "Continue here"
        <View style={styles.previewRow}>
          <View style={styles.remoteTile}>
            {handoff.remote.image ? (
              <Image source={{ uri: handoff.remote.image }} style={{ width: '100%', height: '100%' }} accessibilityLabel={`What ${remoteCard(handoff.remote).where} is recording`} />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="videocam-outline" size={26} color="rgba(255,255,255,0.7)" />
              </View>
            )}
            <View style={styles.liveBadge}>
              <View style={[styles.liveDot, handoff.remote.gone && { backgroundColor: colors.gray }]} />
              <AppText weight="semibold" size={12} color={colors.white}>{handoff.remote.where === 'tab' ? 'Other tab' : handoff.remote.name}</AppText>
            </View>
          </View>
          <View style={{ gap: 8, flexShrink: 1 }}>
            <AppText weight="semibold" size={15}>{remoteCard(handoff.remote).title}</AppText>
            <AppText size={13} color={colors.mutedStrong}>{remoteCard(handoff.remote).body}</AppText>
            <Squishy onPress={() => void handoff.takeOver()} disabled={starting} style={styles.full} accessibilityRole="button" accessibilityLabel={remoteCard(handoff.remote).label}>
              <Ionicons name="videocam-outline" size={18} color={colors.forest} />
              <AppText weight="semibold" size={15}>{remoteCard(handoff.remote).button}</AppText>
            </Squishy>
          </View>
        </View>
      )}
      {recording && (
        <View style={styles.previewRow}>
          <Pressable ref={tile} onPress={openBig} accessibilityRole="button" accessibilityLabel="See the camera full screen">
            {zoomFrom ? <View style={styles.tilePlaceholder} /> : <TimelapseCamera sessionId={sessionId} paused={paused} />}
          </Pressable>
          <View style={{ gap: 8, alignSelf: 'flex-start', flexShrink: 1 }}>
            <Squishy onPress={openBig} style={styles.full} accessibilityRole="button" accessibilityLabel="Full screen">
              <Ionicons name="expand-outline" size={18} color={colors.forest} />
              <AppText weight="semibold" size={15}>
                Full screen
              </AppText>
            </Squishy>
            {!isComputer() && (
              <AppText size={12} color={colors.mutedStrong}>
                Dims after 5 seconds
              </AppText>
            )}
          </View>
          {zoomFrom && (
            <TimelapseViewer
              from={zoomFrom}
              sessionId={sessionId}
              paused={paused}
              clock={clock}
              closing={closing}
              onRequestClose={() => setClosing(true)}
              onClosed={closeViewer}
              onTogglePause={onTogglePause}
              onEnd={onEnd}
              ending={ending}
            />
          )}
        </View>
      )}
    </View>
  );
}

function lockedInHere(sessionId: string) {
  return attemptSync(() => { return localStorage.getItem('dormant.lockedInHere') === sessionId; }, () => { return true; });
}

// "this phone", "this computer": for the Continue here card
function deviceNoun() {
  if (Platform.OS === 'ios') return Platform.isPad ? 'iPad' : 'phone';
  const ua = navigator.userAgent;
  if (/iPhone|iPod|Android.*Mobile/.test(ua)) return 'phone';
  if (/iPad|Android/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'tablet';
  return 'computer';
}

// The card about the timelapse recording somewhere else: your other device, another browser on this
// computer, or another tab of this browser (that one shares this tab's photos, so nothing moves)
function remoteCard(remote: RemoteRecorder) {
  if (remote.where === 'tab') return {
    where: 'your other tab',
    title: 'Recording in your other tab',
    body: 'This timelapse is recording in another tab. You can move it here.',
    button: 'Record here instead',
    label: 'Record the timelapse in this tab instead',
  };
  if (remote.where === 'window') return {
    where: 'your other browser',
    title: 'Recording on this computer',
    body: 'Your timelapse is recording in another browser. You can move it here.',
    button: 'Record here instead',
    label: 'Record the timelapse in this browser instead',
  };
  if (remote.gone) return {
    where: `your ${remote.name}`,
    title: `Your ${remote.name} stopped recording`,
    body: `It sent its timelapse so far. Carry it on from this ${deviceNoun()}.`,
    button: 'Continue here',
    label: `Continue the timelapse on this ${deviceNoun()}`,
  };
  return {
    where: `your ${remote.name}`,
    title: `Recording on your ${remote.name}`,
    body: `Your ${remote.name} is recording it. You can move it to this ${deviceNoun()}.`,
    button: 'Continue here',
    label: `Continue the timelapse on this ${deviceNoun()}`,
  };
}

// Best-effort heads-up when you leave the tab mid-recording. Browsers only show it if notifications
// were allowed (the focus-block alerts ask), and phones often don't at all; the notice on return covers that.
function tellAway() {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  attemptSync(() => {
    new Notification('Your timelapse paused', { body: 'Come back to dormant to keep recording.', icon: '/icons/icon-192.png', tag: 'dormant-timelapse' });
  }, () => {
    // Chrome on Android only shows notifications from a service worker
  });
}

// Keeps the screen on while recording (a locked phone can't take photos). The browser lets go of
// it whenever the tab is hidden, so ask again each time you come back.
function useWakeLock(active: boolean) {
  useEffect(() => {
    // the iOS app: keep the screen on while recording (iOS's own, not the browser's)
    if (active && Platform.OS !== 'web') {
      activateKeepAwakeAsync('timelapse').catch(() => {});
      return () => { deactivateKeepAwake('timelapse').catch(() => {}); };
    }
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
  inlineStart: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  remoteTile: { width: 132, height: 176, ...squircle(12), overflow: 'hidden', backgroundColor: '#000' },
  liveBadge: { position: 'absolute', left: 6, bottom: 6, height: 18, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 9, backgroundColor: 'rgba(0,0,0,0.5)' },
  liveDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.error },
  tilePlaceholder: { width: 132, height: 176, ...squircle(12), backgroundColor: colors.pine },
}));
