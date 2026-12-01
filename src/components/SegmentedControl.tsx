import { colors } from '@/constants/theme';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

type Props<T extends string> = {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
};

// The "Week | Month | All" switch. Works with any list of options.
export function SegmentedControl<T extends string>({ options, value, onChange }: Props<T>) {
  return (
    <View style={styles.track}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable key={o.value} onPress={() => onChange(o.value)} style={[styles.option, selected && styles.selected]}>
            <AppText weight="semibold" size={20} color={selected ? colors.white : colors.forest}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    height: 37,
    padding: 1,
    borderRadius: 999,
    backgroundColor: '#D1CEC5',
    borderWidth: 0.5,
    borderColor: colors.forest,
  },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 999 },
  selected: { backgroundColor: colors.forest },
});