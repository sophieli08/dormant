import { AppText } from '@/components/AppText';
import { colors, screenPadding, squircle } from '@/constants/theme';
import { Pressable, ScrollView, StyleSheet } from 'react-native';

type Props<T extends string> = {
  options: { value: T; label: string }[];
  selected: T[];
  onChange: (selected: T[]) => void;
};

// A sideways-scrolling row of on/off chips. Several can be on at once.
export function FilterChips<T extends string>({ options, selected, onChange }: Props<T>) {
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
            style={({ pressed }) => [styles.chip, on && styles.on, pressed && { opacity: 0.7 }]}
          >
            <AppText weight="semibold" size={15} color={on ? colors.white : colors.forest}>
              {o.label}
            </AppText>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: { height: 40, paddingHorizontal: 16, justifyContent: 'center', backgroundColor: colors.white, ...squircle(12) },
  on: { backgroundColor: colors.forest },
});
