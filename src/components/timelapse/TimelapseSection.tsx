import { AppText } from '@/components/AppText';
import { colors } from '@/constants/theme';
import { timelapseSupported } from '@/lib/timelapse';
import { useCameraPermissions } from 'expo-camera';
import { useKeepAwake } from 'expo-keep-awake';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, Switch, View } from 'react-native';
import { TimelapseCamera } from './TimelapseCamera';

type Props = { sessionId: string; paused: boolean };

const INTERVALS = [5, 10, 30]; // seconds between photos the user can choose

// The "Record timelapse" switch on the Study Session screen (+ the camera when it's on).
export function TimelapseSection({ sessionId, paused }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [on, setOn] = useState(false); // off by default: the camera only runs when you ask
  const [everySec, setEverySec] = useState(10);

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
            {on ? 'Keep Dormant open to record.' : 'Photos stay on your phone.'}
          </AppText>
        )}
        {on && (
          <View style={[styles.inline, { justifyContent: 'flex-start', marginTop: 4 }]}>
            <AppText size={13}>Every</AppText>
            {INTERVALS.map((sec) => (
              <Pressable key={sec} onPress={() => setEverySec(sec)} style={[styles.chip, sec === everySec && styles.chipOn]}>
                <AppText weight="semibold" size={13} color={sec === everySec ? colors.white : colors.forest}>
                  {sec}s
                </AppText>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {on && (
        <>
          <StayAwake />
          <TimelapseCamera sessionId={sessionId} paused={paused} everyMs={everySec * 1000} />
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

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inline: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  chip: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999, borderWidth: 1, borderColor: colors.forest },
  chipOn: { backgroundColor: colors.forest },
});
