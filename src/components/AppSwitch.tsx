import { useColors } from '@/constants/theme';
import { Switch, SwitchProps, View } from 'react-native';

// An on/off switch in the app's colors, in a fixed 51 × 31 box (an iPhone switch's size)
// centered in its row. (The timelapse uses the liquid-glass GlassSwitch instead.)
export function AppSwitch(props: SwitchProps) {
  const colors = useColors();
  return (
    <View style={{ width: 51, height: 31, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Switch trackColor={{ true: colors.sage, false: colors.gray }} thumbColor={colors.white} {...props} />
    </View>
  );
}
