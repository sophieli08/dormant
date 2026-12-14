import { Squishy } from '@/components/Squishy';
import { makeStyles, useColors } from '@/constants/theme';
import { ComponentProps, ReactNode } from 'react';
import { ActivityIndicator, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type Props = Omit<ComponentProps<typeof Squishy>, 'glass' | 'style' | 'children'> & {
  tone?: 'primary' | 'plain' | 'danger'; // primary: dark green (white text); danger: red; plain: a light tint
  style?: StyleProp<ViewStyle>; // size and layout: height, padding, flex, flexDirection, gap...
  children: ReactNode;
  loading?: boolean; // a spinner over the label (kept in place, so the button keeps its width)
};

// Every button in the app: a pill of solid color that squishes when you press it, like the
// buttons around it (no glass, no rim).
//   primary: the main action (Lock in, Add friends, Join, Send): dark green
//   danger:  deleting or ending something: red
//   plain:   everything else (Decline, Show more, Cancel): a light tint
export function PillButton({ tone = 'plain', style, children, squish = 0.94, loading = false, disabled, ...rest }: Props) {
  const styles = useStyles();
  const colors = useColors();
  // Busy: the label stays in layout (invisible, in the pill's own row/column arrangement) so the
  // button keeps its size, with a spinner over it.
  const flat = StyleSheet.flatten(style) ?? {};
  const arrangement: ViewStyle = { flexDirection: flat.flexDirection, alignItems: flat.alignItems, justifyContent: flat.justifyContent, gap: flat.gap };
  return (
    <Squishy squish={squish} disabled={disabled || loading} {...rest} aria-busy={loading} style={[styles.pill, styles[tone], style]}>
      {loading ? <View style={[arrangement, { opacity: 0 }]} aria-hidden>{children}</View> : children}
      {loading && (
        <View style={[StyleSheet.absoluteFill, styles.busy]}>
          <ActivityIndicator color={tone === 'plain' ? colors.forest : colors.onPrimary} />
        </View>
      )}
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  // fully round ends, whatever the height (and plain round corners, not squircle ones)
  pill: { borderRadius: 999, cornerShape: 'round', overflow: 'hidden' } as ViewStyle,
  primary: { backgroundColor: colors.primary },
  danger: { backgroundColor: colors.error },
  plain: { backgroundColor: colors.ink(0.07) },
  busy: { alignItems: 'center', justifyContent: 'center' },
}));
