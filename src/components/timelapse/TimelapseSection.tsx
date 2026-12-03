import { AppText } from '@/components/AppText';
import { AppSwitch } from '@/components/AppSwitch';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { getSettings, updateSettings, useSettings } from '@/lib/settings';
import { DEFAULT_LENS, lensOptions } from '@/lib/lenses';
import { timelapseSupported } from '@/lib/timelapse';
import { LensInfo, useCameraPermissions } from 'expo-camera';
import { useKeepAwake } from 'expo-keep-awake';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View } from 'react-native';
import { Squishy } from '@/components/Squishy';
import { TimelapseCamera } from './TimelapseCamera';
import { LensPicker } from './LensPicker';
import { Rect, TimelapseViewer } from './TimelapseViewer';

type Props = { sessionId: string; paused: boolean; elapsedMs: number };

const EVERY_MS = 3000; // one photo every 3 seconds (fixed: that's how Dormant timelapses work)

// The "Record timelapse" switch on the Study Session screen (+ the camera when it's on).
export function TimelapseSection({ sessionId, paused, elapsedMs }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [permission, requestPermission] = useCameraPermissions();
  const [on, setOn] = useState(false); // off by default: the camera only runs when you ask
  const tile = useRef<ComponentRef<typeof Pressable>>(null);
  const [zoomFrom, setZoomFrom] = useState<Rect>(); // set = the full-screen view is open
  const [closing, setClosing] = useState(false);
  // Which camera and lens: remembered for next time
  const { timelapseCamera: facing, timelapseLens } = useSettings();
  const [lensInfo, setLensInfo] = useState<LensInfo[]>([]); // what the camera on now has
  const lenses = lensOptions(lensInfo);
  // Until the camera says which lenses it has, ask for the saved one (an unknown lens is ignored),
  // so flipping doesn't switch to 1× and then back to your lens a moment later.
  const lens = timelapseLens && (lensInfo.length === 0 || lenses.some((l) => l.id === timelapseLens)) ? timelapseLens : DEFAULT_LENS;
  const flip = () => {
    setLensInfo([]); // the other camera reports its own lenses
    updateSettings({ timelapseCamera: facing === 'front' ? 'back' : 'front' });
  };
  const pickLens = (id: string) => updateSettings({ timelapseLens: id });

  // Profile → Timelapse "On": start recording by itself, but only right after you lock in
  // (coming back to the timer later shouldn't turn it back on if you switched it off).
  const startedFresh = useRef(elapsedMs < 60_000);
  useEffect(() => {
    if (!startedFresh.current || !permission || !timelapseSupported || !getSettings().timelapse) return;
    startedFresh.current = false; // once
    toggle(true);
  }, [permission]); // eslint-disable-line react-hooks/exhaustive-deps

  // Tap the small preview: find where it is on screen, then open the full-screen view from there
  function openBig() {
    tile.current?.measureInWindow((x, y, width, height) => {
      setClosing(false);
      setZoomFrom({ x, y, width, height });
    });
  }

  if (!timelapseSupported) return null; // phone only

  const blocked = permission && !permission.granted && !permission.canAskAgain;

  async function toggle(value: boolean) {
    if (value && !permission?.granted) {
      const result = await requestPermission(); // shows the iPhone/Android permission pop-up once
      if (!result.granted) return;
    }
    setOn(value);
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <View style={styles.inline}>
          <AppText weight="semibold" size={18} style={{ flexShrink: 1 }}>
            Record timelapse
          </AppText>
          <AppSwitch value={on} onValueChange={toggle} disabled={!!blocked} accessibilityLabel="Record timelapse" />
        </View>
        {blocked ? (
          <AppText size={13} color={colors.error} onPress={() => Linking.openSettings()}>
            Allow camera access in Settings to record a timelapse. Tap to open Settings.
          </AppText>
        ) : (
          <AppText size={13} color={colors.sage}>
            {on ? 'Tap the preview to see it full screen. Keep Dormant open to record.' : 'Photos stay on your phone.'}
          </AppText>
        )}
      </View>
      {on && (
        <View style={styles.previewRow}>
          <StayAwake />
          {/* Only one camera at a time: while the big view is open, the tile shows an empty box */}
          <Pressable ref={tile} onPress={openBig} accessibilityRole="button" accessibilityLabel="See the camera full screen">
            {zoomFrom ? (
              <View style={styles.tilePlaceholder} />
            ) : (
              <TimelapseCamera
                key={facing} // a fresh camera for the other side: switching one in place flickers
                sessionId={sessionId}
                paused={paused}
                everyMs={EVERY_MS}
                facing={facing}
                lens={lens}
                onLenses={setLensInfo}
              />
            )}
          </Pressable>
          {/* pinned to the top, so the button doesn't move when the lens picker comes and goes */}
          <View style={{ gap: 10, alignItems: 'flex-start', alignSelf: 'flex-start' }}>
            <Squishy onPress={flip} style={styles.flip} accessibilityRole="button" accessibilityLabel="Flip camera">
              <Ionicons name="camera-reverse-outline" size={20} color={colors.forest} />
              <AppText weight="semibold" size={15}>
                Flip camera
              </AppText>
            </Squishy>
            <LensPicker options={lenses} value={lens} onChange={pickLens} />
          </View>
          {zoomFrom && (
            <TimelapseViewer
              from={zoomFrom}
              sessionId={sessionId}
              paused={paused}
              everyMs={EVERY_MS}
              facing={facing}
              onFlip={flip}
              lenses={lenses}
              lens={lens}
              onLensInfo={setLensInfo}
              onPickLens={pickLens}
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

// Keeps the screen from turning off while it's on screen (a locked phone can't take photos)
function StayAwake() {
  useKeepAwake();
  return null;
}

const useStyles = makeStyles((colors) => ({
  previewRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  flip: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, height: 38, backgroundColor: colors.surface, ...squircle(19) },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tilePlaceholder: { width: 96, height: 128, borderRadius: 12, borderCurve: 'continuous', backgroundColor: colors.pine },
}));
