import { AppText } from '@/components/AppText';
import { heroNumber, makeStyles, useColors } from '@/constants/theme';
import { formatClock } from '@/lib/format';
import { useEffect, useRef, useState } from 'react';
import { Modal, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import Reanimated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { GlassButton } from '@/components/GlassButton';
import type { Lens } from '@/lib/lenses';
import type { LensInfo } from 'expo-camera';
import { LensPicker } from './LensPicker';
import { TimelapseCamera } from './TimelapseCamera';

export type Rect = { x: number; y: number; width: number; height: number };

// Fast start, gentle stop, no overshoot (close to iOS's own zoom curve)
const ZOOM_EASING = Easing.bezier(0.2, 0.9, 0.2, 1);

const DIM_AFTER_MS = 5000;   // no touches for 5 s → dim the screen
type Props = {
  from: Rect;                 // where the small preview is: the view zooms out of it and back into it
  sessionId: string;
  paused: boolean;
  everyMs: number;
  facing: 'front' | 'back';
  onFlip?: () => void;        // switch between the front and back camera (unset: no flip button, as on the website)
  lenses: Lens[];             // iPhone: 0.5×, 1×... (empty = nothing to choose)
  lens: string;
  onLensInfo: (lenses: LensInfo[]) => void;
  onPickLens: (id: string) => void;
  elapsedMs: number;          // the session timer, shown large
  closing: boolean;           // true = play the zoom-back animation
  onRequestClose: () => void; // close button / Android back: parent sets `closing`
  onClosed: () => void;       // zoom-back finished: parent removes the viewer
};

// Full-screen camera that zooms out of the small preview, like a FaceTime tile.
// After 5 s without a touch it goes black except for the timer (saves battery); tap to wake.
export function TimelapseViewer({ from, sessionId, paused, everyMs, facing, onFlip, lenses, lens, onLensInfo, onPickLens, elapsedMs, closing, onRequestClose, onClosed }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const grow = useSharedValue(0); // 0 = shrunk into the tile, 1 = full screen
  const dim = useSharedValue(0);  // 0 = normal, 1 = dimmed
  const [dimmed, setDimmed] = useState(false);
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

  // Dim / wake: fade a black layer over the camera. On iPhones with OLED screens, black pixels are
  // switched off, so this saves battery while the timer on top stays fully bright.
  useEffect(() => {
    dim.set(withTiming(dimmed ? 1 : 0, { duration: dimmed ? 600 : 200 }));
  }, [dimmed, dim]);

  // Start the 5 s countdown when opened
  useEffect(() => {
    idleTimer.current = setTimeout(() => setDimmed(true), DIM_AFTER_MS);
    return () => clearTimeout(idleTimer.current);
  }, []);

  // Any touch wakes the screen and restarts the 5 s countdown
  function wake() {
    clearTimeout(idleTimer.current);
    setDimmed(false);
    if (!closing) idleTimer.current = setTimeout(() => setDimmed(true), DIM_AFTER_MS);
  }

  function close() {
    clearTimeout(idleTimer.current);
    setDimmed(false);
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
  const dimStyle = useAnimatedStyle(() => ({ opacity: dim.get() })); // fully black: only the timer shows
  const clockStyle = useAnimatedStyle(() => ({ opacity: interpolate(grow.get(), [0.7, 1], [0, 1], 'clamp') }));

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={close}>
      <Reanimated.View style={[StyleSheet.absoluteFill, styles.backdrop, backdropStyle]} />
      <Reanimated.View
        style={[styles.frame, { width, height }, frameStyle]}
        // a touch wakes it; on the website a mouse click too (pointer events cover both)
        {...(Platform.OS === 'web' ? { onPointerDown: wake } : { onTouchStart: wake })}
      >
        <TimelapseCamera key={facing} sessionId={sessionId} paused={paused} everyMs={everyMs} facing={facing} lens={lens} onLenses={onLensInfo} large />

        {/* black layer that fades in when dimmed (the camera keeps recording underneath) */}
        <Reanimated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.dim, dimStyle]} />

        {/* the timer: always visible, even when dimmed */}
        <Reanimated.View pointerEvents="none" style={[styles.clockWrap, { top: insets.top + 64 }, clockStyle]}>
          <AppText weight="black" size={56} color={colors.white} style={[styles.clock, heroNumber(56, { timer: true })]}>
            {formatClock(elapsedMs)}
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
        >
          {onFlip ? <GlassButton icon="camera-reverse-outline" label="Flip camera" onPress={onFlip} size={48} /> : <View />}
          <GlassButton icon="contract" label="Back to the small preview" onPress={close} size={48} />
        </Reanimated.View>

        {/* lenses, above the REC badge like the iPhone camera */}
        <Reanimated.View
          style={[styles.lenses, { bottom: insets.bottom + 90 }, chromeStyle]}
          pointerEvents={dimmed ? 'none' : 'box-none'}
        >
          <LensPicker options={lenses} value={lens} onChange={onPickLens} size={40} />
        </Reanimated.View>
      </Reanimated.View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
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
    justifyContent: 'space-between', // flip on the left, close on the right
    paddingHorizontal: 20,
  },
  lenses: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
}));
