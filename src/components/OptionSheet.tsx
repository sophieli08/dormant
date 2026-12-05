import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { makeStyles, useColors } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import { Fragment, ReactNode, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

// heading: a small label above this option that starts a new group ("Or always start at")
// removable: shows a trash button on the row (onRemove)
export type Option<T> = { value: T; label: string; sub?: string; heading?: string; removable?: boolean };

type Props<T> = {
  visible: boolean;
  title: string;
  options: Option<T>[];
  selected: T;
  onSelect: (value: T) => void; // the sheet closes itself after a pick
  onClose: () => void;
  footer?: ReactNode; // under the list, in the same scroll (e.g. Lock in's "add your own spot")
  onRemove?: (value: T) => void; // the trash on a removable option (e.g. a spot you added)
};

// A bottom sheet with a list of choices; the current one has a check.
// Used by Profile settings, the Friends tab banner and the Lock in spot picker.
export function OptionSheet<T>({ visible, title, options, selected, onSelect, onClose, footer, onRemove }: Props<T>) {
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
              {o.heading ? (
                <AppText size={13} weight="semibold" color={colors.mutedStrong} style={[styles.heading, i > 0 && styles.headingRule]}>
                  {o.heading}
                </AppText>
              ) : (
                i > 0 && <View style={styles.divider} />
              )}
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
                {o.removable && onRemove && (
                  <Pressable onPress={() => onRemove(o.value)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${o.label}`} style={({ pressed }) => [{ padding: 6 }, pressed && { opacity: 0.5 }]}>
                    <Ionicons name="trash-outline" size={20} color={colors.mutedStrong} />
                  </Pressable>
                )}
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
  heading: { paddingTop: 12, paddingBottom: 2 },
  headingRule: { marginTop: 4, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 18 },
  footer: { marginTop: 8, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
}));
