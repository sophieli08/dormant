import { AppText } from '@/components/AppText';
import { heroNumber, squircle, useColors } from '@/constants/theme';
import { elapsedMs, formatClock, type SessionClock } from '@/lib/format';
import { updateSettings, useSettings, type TimelapseDimming } from '@/lib/settings';
import Ionicons from '@/components/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, useWindowDimensions, View, type ViewStyle } from 'react-native';
import Reanimated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { GlassButton } from '@/components/GlassButton';
import { WorkingNow } from '@/components/WorkingNow';
import { isComputer } from '@/lib/device';
import { TimelapseCamera } from './TimelapseCamera';

export type Rect = { x: number; y: number; width: number; height: number };

// Fast start, gentle stop, no overshoot (close to iOS's own zoom curve)
const ZOOM_EASING = Easing.bezier(0.2, 0.9, 0.2, 1);

// The big timer: only this text draws again every second, not the whole camera view
function Clock({ clock }: { clock: SessionClock }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <>{formatClock(elapsedMs(clock, now))}</>;
}

const DIM_AFTER_MS = 5000;
const DIMMING_OPTIONS: { value: TimelapseDimming; label: string }[] = [
  { value: 'off', label: 'No dimming' },
  { value: 'timer', label: 'Dim, keep timer visible' },
  { value: 'all', label: 'Dim everything' },
];
type Props = {
  from: Rect;                 // where the small preview is: the view zooms out of it and back into it
  sessionId: string;
  paused: boolean;
  clock: SessionClock;        // the session's timer, shown large (it counts by itself)
  closing: boolean;           // true = play the zoom-back animation
  onRequestClose: () => void; // close button / Escape: parent sets `closing`
  onClosed: () => void;       // zoom-back finished: parent removes the viewer
  onTogglePause?: () => void; // the pause / resume button (no controls without these two)
  onEnd?: () => void;         // the big stop button: end the session (it asks first)
  ending?: boolean;
};

const END_SIZE = 76; // the big stop button, like the camera app's record button
const SIDE_SIZE = 52; // pause / resume beside it
const TOP_SIZE = 44; // the two buttons at the top

// Full-screen camera that zooms out of the small preview, like a FaceTime tile. Along the bottom,
// like the iPhone camera while it records: a big stop button in the middle (ends the session) and
// pause / resume beside it.
export function TimelapseViewer({ from, sessionId, paused, clock, closing, onRequestClose, onClosed, onTogglePause, onEnd, ending = false }: Props) {
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const grow = useSharedValue(0); // 0 = shrunk into the tile, 1 = full screen
  const dim = useSharedValue(0);  // 0 = normal, 1 = dimmed
  const { timelapseDimming } = useSettings();
  const onComputer = isComputer();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [idle, setIdle] = useState(false);
  // Dimming saves a phone's battery; a computer is plugged in or has plenty, so it never dims there
  const canDim = timelapseDimming !== 'off' && !settingsOpen && !closing && !onComputer;
  const dimmed = canDim && idle;
  const idleTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // Zoom. The camera stays full size the whole time; only a transform (scale + move) animates,
  // so the live picture never has to re-lay itself out.
  useEffect(() => {
    if (closing) {
      grow.set(withTiming(0, { duration: 300, easing: ZOOM_EASING }, (done) => done && scheduleOnRN(onClosed)));
    } else {
      grow.set(withTiming(1, { duration: 380, easing: ZOOM_EASING }));
    }
  }, [closing, grow, onClosed]);

  // The camera keeps recording under the dimming overlay.
  useEffect(() => {
    dim.set(withTiming(dimmed ? 1 : 0, { duration: dimmed ? 600 : 200 }));
  }, [dimmed, dim]);

  useEffect(() => {
    if (!canDim) return;
    idleTimer.current = setTimeout(() => setIdle(true), DIM_AFTER_MS);
    return () => clearTimeout(idleTimer.current);
  }, [canDim]);

  // Any touch wakes the screen and restarts the 5 s countdown
  function wake() {
    clearTimeout(idleTimer.current);
    setIdle(false);
    if (canDim) idleTimer.current = setTimeout(() => setIdle(true), DIM_AFTER_MS);
  }

  function close() {
    clearTimeout(idleTimer.current);
    setIdle(false);
    onRequestClose();
  }

  // Start: the full-screen view shrunk to the tile's height and centred on the tile
  const startScale = from.height / height;
  const startX = from.x + from.width / 2 - width / 2;
  const startY = from.y + from.height / 2 - height / 2;

  const frameStyle = useAnimatedStyle(() => {
    const p = grow.get();
    const scale = interpolate(p, [0, 1], [startScale, 1]);
    return {
      opacity: interpolate(p, [0, 0.12], [0, 1], 'clamp'),
      // corners: about 12pt on screen when small (12 ÷ scale before scaling), the phone's corners when big
      borderRadius: interpolate(p, [0, 1], [12 / startScale, 44]),
      transform: [{ translateX: interpolate(p, [0, 1], [startX, 0]) }, { translateY: interpolate(p, [0, 1], [startY, 0]) }, { scale }],
    };
  });
  const backdropStyle = useAnimatedStyle(() => ({ opacity: grow.get() }));
  const chromeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(grow.get(), [0.7, 1], [0, 1], 'clamp') * (1 - dim.get()),
  }));
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.get() }));
  const clockStyle = useAnimatedStyle(() => ({
    opacity: interpolate(grow.get(), [0.7, 1], [0, 1], 'clamp') * (timelapseDimming === 'all' ? 1 - dim.get() : 1),
  }));

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={settingsOpen ? () => setSettingsOpen(false) : close}>
      <Reanimated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      <Reanimated.View
        style={[styles.frame, { width, height }, frameStyle]}
        onPointerDown={dimmed ? undefined : wake}
      >
        <TimelapseCamera sessionId={sessionId} paused={paused} large badgeTop={insets.top + 24} />

        {/* black layer that fades in when dimmed (the camera keeps recording underneath) */}
        <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dimStyle]} />

        <Reanimated.View pointerEvents="none" aria-hidden={dimmed && timelapseDimming === 'all'} style={[styles.clockWrap, { top: insets.top + 64 }, clockStyle]}>
          <AppText weight="bold" size={56} color={colors.white} style={[styles.clock, heroNumber(56, { timer: true })]}>
            <Clock clock={clock} />
          </AppText>
          {(paused || dimmed) && (
            <AppText weight="medium" size={15} color="rgba(255,255,255,0.8)">
              {paused ? 'Paused' : 'Tap to wake'}
            </AppText>
          )}
        </Reanimated.View>

        {/* buttons and hint: hidden while dimmed */}
        <Reanimated.View
          style={[styles.top, { paddingTop: insets.top + 12 }, chromeStyle]}
          pointerEvents={dimmed ? 'none' : 'box-none'}
          aria-hidden={dimmed}
        >
          {/* glass circles like the pause and stop buttons, with iPhone-style icons: … for options, ⌄ to shrink it back */}
          {onComputer ? <View /> : (
            <GlassButton label="Screen dimming" onPress={() => { setIdle(false); setSettingsOpen(!settingsOpen); }} size={TOP_SIZE}>
              <Ionicons name="ellipsis-horizontal" size={22} color="#FFFFFF" aria-hidden />
            </GlassButton>
          )}
          <GlassButton label="Back to the small preview" onPress={close} size={TOP_SIZE}>
            <Ionicons name="chevron-down" size={22} color="#FFFFFF" style={{ marginTop: 2 }} aria-hidden />
          </GlassButton>
        </Reanimated.View>

        {/* friends studying right now (hidden with the buttons while dimmed) */}
        <Reanimated.View
          style={[styles.working, { bottom: insets.bottom + (onEnd ? 150 : 84) }, chromeStyle]}
          pointerEvents={dimmed ? 'none' : 'box-none'}
          aria-hidden={dimmed}
        >
          <WorkingNow onCamera onOpenProfile={onClosed} />
        </Reanimated.View>
        {/* pause | END | (balance), hidden with the other buttons while dimmed */}
        {onEnd && onTogglePause && (
          <Reanimated.View
            style={[styles.controls, { bottom: insets.bottom + 40 }, chromeStyle]}
            pointerEvents={dimmed ? 'none' : 'box-none'}
            aria-hidden={dimmed}
          >
            <GlassButton onPress={onTogglePause} label={paused ? 'Resume session' : 'Pause session'} size={SIDE_SIZE}>
              <Ionicons name={paused ? 'play' : 'pause'} size={24} color="#FFFFFF" style={paused && { marginLeft: 3 }} aria-hidden />
            </GlassButton>
            <GlassButton onPress={ending ? () => {} : onEnd} label="End session" size={END_SIZE}>
              {ending ? <ActivityIndicator color="#FFFFFF" /> : <View style={[styles.stop, { backgroundColor: colors.error }]} />}
            </GlassButton>
            <View style={{ width: SIDE_SIZE }} />
          </Reanimated.View>
        )}
        {/* an iPhone pull-down menu: frosted dark glass, the tick on the left, thin lines between */}
        {settingsOpen && (
          <>
            <Pressable onPress={() => setSettingsOpen(false)} accessibilityLabel="Close menu" style={StyleSheet.absoluteFill} />
            <View style={[styles.menu, { top: insets.top + 12 + TOP_SIZE + 8 }]} accessibilityRole="radiogroup" accessibilityLabel="Screen dimming">
              <AppText size={13} color="rgba(235,235,245,0.6)" style={styles.menuTitle}>
                Dim the screen after 5 seconds
              </AppText>
              {DIMMING_OPTIONS.map(({ value, label }) => (
                <Pressable
                  key={value}
                  accessibilityRole="radio"
                  aria-checked={timelapseDimming === value}
                  onPress={() => {
                    updateSettings({ timelapseDimming: value });
                    setIdle(false);
                    setSettingsOpen(false);
                  }}
                  style={({ pressed }) => [styles.menuRow, pressed && { backgroundColor: 'rgba(255,255,255,0.1)' }]}
                >
                  <View style={styles.tick}>
                    {timelapseDimming === value && <Ionicons name="checkmark" size={17} color="#FFFFFF" aria-hidden />}
                  </View>
                  <AppText size={17} color="#FFFFFF">{label}</AppText>
                </Pressable>
              ))}
            </View>
          </>
        )}
        {dimmed && <Pressable onPress={wake} accessibilityRole="button" accessibilityLabel="Wake screen" style={StyleSheet.absoluteFill} />}
      </Reanimated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: '#000' },
  frame: { position: 'absolute', left: 0, top: 0, overflow: 'hidden', backgroundColor: '#000', borderCurve: 'continuous' },
  dim: { backgroundColor: '#000' },
  clockWrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  clock: { textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 8 },
  top: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  menu: {
    position: 'absolute',
    left: 20,
    width: 250,
    maxWidth: '90%',
    overflow: 'hidden',
    backgroundColor: 'rgba(40,40,40,0.72)',
    backdropFilter: 'blur(30px) saturate(180%)',
    ...squircle(14),
  } as ViewStyle,
  menuTitle: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 8 },
  menuRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.15)',
  },
  tick: { width: 36, alignItems: 'center' },
  working: { position: 'absolute', left: 20, right: 20, alignItems: 'center' },
  controls: { position: 'absolute', left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 36 },
  // the camera app's red rounded square, in the app's red
  stop: { width: 28, height: 28, borderRadius: 7, borderCurve: 'continuous' },
});
