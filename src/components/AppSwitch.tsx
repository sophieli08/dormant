import { useColors } from '@/constants/theme';
import { Switch, SwitchProps, View } from 'react-native';

// An on/off switch in the app's colors.
// It sits in a fixed 51 × 31 box (the iPhone switch's size) that's centered in its row:
// on iPhone with React Native's new renderer, a bare Switch can report the wrong height
// and end up drawn too high in its row.
export function AppSwitch(props: SwitchProps) {
  const colors = useColors();
  return (
    <View style={{ width: 51, height: 31, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Switch trackColor={{ true: colors.sage, false: colors.gray }} thumbColor={colors.white} {...props} />
    </View>
  );
}
