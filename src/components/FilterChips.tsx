import { AppText } from '@/components/AppText';
import { makeStyles, screenPadding, squircle, useColors } from '@/constants/theme';
import { Pressable, ScrollView } from 'react-native';

type Props<T extends string> = {
  options: { value: T; label: string }[];
  selected: T[];
  onChange: (selected: T[]) => void;
};

// A sideways-scrolling row of on/off chips. Several can be on at once.
export function FilterChips<T extends string>({ options, selected, onChange }: Props<T>) {
  const colors = useColors();
  const styles = useStyles();
  function toggle(value: T) {
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);
  }

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ marginHorizontal: -screenPadding, flexGrow: 0, flexShrink: 0 }} // edge to edge; never squeezed by the list below
      contentContainerStyle={{ paddingHorizontal: screenPadding, gap: 8 }}
      keyboardShouldPersistTaps="handled"
    >
      {options.map((o) => {
        const on = selected.includes(o.value);
        return (
          <Pressable
            key={o.value}
            onPress={() => toggle(o.value)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: on }}
            style={[styles.chip, on && styles.on]}
            hitSlop={{ top: 6, bottom: 6 }}
          >
            <AppText weight="semibold" size={15} color={on ? colors.onPrimary : colors.forest}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: { height: 40, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.surface, ...squircle(12) },
  on: { backgroundColor: colors.primary },
}));
