// The iOS app's version of haptics.ts: a light tap you feel, from iOS itself.
import * as Haptics from 'expo-haptics';

export function tap() {
  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}
