import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { makeStyles, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Fragment, ReactNode, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

export type Option<T> = { value: T; label: string; sub?: string };

type Props<T> = {
  visible: boolean;
  title: string;
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void; // the sheet closes itself after a pick
  onClose: () => void;
  footer?: ReactNode; // under the list, in the same scroll (e.g. Lock in's "add your own spot")
};

// A bottom sheet with a list of choices; the current one has a check.
// Used by Profile settings, the Friends tab banner and the Lock in spot picker.
export function OptionSheet<T>({ visible, title, options, selected, onSelect, onClose, footer }: Props<T>) {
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
      <ScrollView style={{ maxHeight: footer ? 560 : 420 }} bounces={false} keyboardShouldPersistTaps="handled">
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
                aria-checked={on}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <AppText weight={on ? 'semibold' : 'medium'} size={17}>
                    {o.label}
                  </AppText>
                  {o.sub && (
                    <AppText size={13} color={colors.mutedStrong}>
                      {o.sub}
                    </AppText>
                  )}
                </View>
                {on && <Ionicons name="checkmark" size={22} color={colors.sage} />}
              </Pressable>
            </Fragment>
          );
        })}
        {footer && <View style={styles.footer}>{footer}</View>}
      </ScrollView>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: colors.line },
  footer: { marginTop: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
}));
