import { AppText } from '@/components/AppText';
import { makeStyles, useColors } from '@/constants/theme';
import { getSettings } from '@/lib/settings';
import { timelapseSupported } from '@/lib/timelapse';
import { useCameraPermissions } from 'expo-camera';
import { useKeepAwake } from 'expo-keep-awake';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Linking, Pressable, Switch, View } from 'react-native';
import { TimelapseCamera } from './TimelapseCamera';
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
    <View style={styles.row}>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={styles.inline}>
          <AppText weight="semibold" size={18}>
            Record timelapse
          </AppText>
          <Switch
            value={on}
            onValueChange={toggle}
            disabled={!!blocked}
            trackColor={{ true: colors.sage, false: colors.gray }}
            thumbColor={colors.white}
          />
        </View>
        {blocked ? (
          <AppText size={13} color={colors.error} onPress={() => Linking.openSettings()}>
            Allow camera access in Settings to record a timelapse. Tap to open Settings.
          </AppText>
        ) : (
          <AppText size={13} color={colors.sage}>
            {on ? 'Tap the preview to watch yourself. Keep Dormant open to record.' : 'Photos stay on your phone.'}
          </AppText>
        )}
      </View>
      {on && (
        <>
          <StayAwake />
          {/* Only one camera at a time: while the big view is open, the tile shows an empty box */}
          <Pressable ref={tile} onPress={openBig} accessibilityRole="button" accessibilityLabel="Watch yourself full screen">
            {zoomFrom ? (
              <View style={styles.tilePlaceholder} />
            ) : (
              <TimelapseCamera sessionId={sessionId} paused={paused} everyMs={EVERY_MS} />
            )}
          </Pressable>
          {zoomFrom && (
            <TimelapseViewer
              from={zoomFrom}
              sessionId={sessionId}
              paused={paused}
              everyMs={EVERY_MS}
              elapsedMs={elapsedMs}
              closing={closing}
              onRequestClose={() => setClosing(true)}
              onClosed={() => {
                setZoomFrom(undefined);
                setClosing(false);
              }}
            />
          )}
        </>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  tilePlaceholder: { width: 96, height: 128, borderRadius: 12, borderCurve: 'continuous', backgroundColor: colors.pine },
}));
