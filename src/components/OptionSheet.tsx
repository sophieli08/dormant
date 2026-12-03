import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { makeStyles, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

export type Option<T> = { value: T; label: string; sub?: string };

type Props<T> = {
  visible: boolean;
  title: string;
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void; // the sheet closes itself after a pick
  onClose: () => void;
};

// A bottom sheet with a list of choices; the current one has a check.
// Used by Profile settings, the Friends tab banner and the Lock in spot picker.
export function OptionSheet<T>({ visible, title, options, selected, onSelect, onClose }: Props<T>) {
  const colors = useColors();
  const styles = useStyles();
  const [picked, setPicked] = useState<T>(selected); // shows the new check right away, while closing
  // each time it opens, start from the current choice
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) setPicked(selected);
  }

  return (
    <BottomSheet visible={visible} title={title} onClose={onClose}>
      <ScrollView style={{ maxHeight: 420 }} bounces={false}>
        {options.map((o, i) => {
          const on = o.value === picked;
          return (
            <Fragment key={String(o.value)}>
              {i > 0 && <View style={styles.divider} />}
              <Pressable
                onPress={() => {
                  setPicked(o.value);
                  onSelect(o.value);
                  onClose();
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              >
                <View style={{ flex: 1 }}>
                  <AppText weight={on ? 'bold' : 'medium'} size="body">
                    {o.label}
                  </AppText>
                  {o.sub && (
                    <AppText size="caption" color={colors.mutedStrong}>
                      {o.sub}
                    </AppText>
                  )}
                </View>
                {on && <Ionicons name="checkmark" size={22} color={colors.sage} />}
              </Pressable>
            </Fragment>
          );
        })}
      </ScrollView>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: colors.line },
}));
