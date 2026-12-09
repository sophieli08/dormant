import { PillButton } from '@/components/PillButton';
import { makeStyles, useColors, useDesktopLayout } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import type { ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

type Props = {
  title: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  renderIcon?: (size: number, color: string) => ReactNode; // a custom icon instead (e.g. Messages' chat bubble)
  iconSize?: number;    // default: 28 on big buttons, 20 on normal ones
  big?: boolean;        // the tall "Lock in" / "Start locking in" style
  outline?: boolean;    // a light tint instead of dark green ("Edit session", "Done")
  full?: boolean;       // full width on desktop too (forms like Log in), instead of fitting its text
  disabled?: boolean;
  loading?: boolean;    // shows a spinner instead of the text
  height?: number;      // override the height (e.g. 62 to match the Open/Focus switch)
};

// The app's main button: a solid pill (PillButton). Dark green, or a light tint with `outline`.
export function Button({ title, onPress, icon, renderIcon, iconSize, big = false, outline = false, full = false, disabled = false, loading = false, height }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const desktop = useDesktopLayout();
  const inactive = disabled || loading;
  const textColor = outline ? colors.forest : colors.onPrimary;
  const shape = [
    styles.button,
    big && styles.big,
    outline && styles.outline,
    desktop && !full && styles.desktop,
    desktop && big && { minHeight: 50 },
    height !== undefined && { height }, // an explicit height wins, on desktop too (to match a switch beside it)
  ];

  const glyphSize = desktop ? 20 : iconSize ?? (big ? 28 : 20);

  // Keep the label in layout while loading so an auto-width button cannot shrink under the pointer.
  const content = (
    <>
      <View style={[styles.content, loading && { opacity: 0 }]} aria-hidden>
        {renderIcon ? renderIcon(glyphSize, textColor)
          : icon && <Ionicons name={icon} size={glyphSize} color={textColor} aria-hidden />}
        <AppText weight="semibold" size={big ? 22 : 18} color={textColor} style={styles.desktopLabel}>
          {title}
        </AppText>
      </View>
      {loading && <View style={[StyleSheet.absoluteFill, styles.busy]}><ActivityIndicator color={textColor} /></View>}
    </>
  );

  return (
    <PillButton
      tone={outline ? 'plain' : 'primary'}
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={title}
      aria-busy={loading}
      squish={big ? 0.88 : undefined} // the big ones ("Lock in") sink a little deeper, like settling into a chair
      style={[shape, inactive && styles.dim]}
    >
      {content}
    </PillButton>
  );
}

const useStyles = makeStyles((colors) => ({
  button: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  big: { height: 78 },
  outline: {},
  desktop: { alignSelf: 'flex-start', height: 'auto', minHeight: 44, minWidth: 120, maxWidth: '100%', paddingHorizontal: 18, paddingVertical: 8, gap: 8 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%' },
  busy: { alignItems: 'center', justifyContent: 'center' },
  desktopLabel: { flexShrink: 1 },
  dim: { opacity: 0.7 },
}));
