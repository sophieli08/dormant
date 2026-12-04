import { Glass } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { glassCorners, makeStyles, radius, squircle, useColors, useDesktopLayout } from '@/constants/theme';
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
  outline?: boolean;    // liquid glass instead of a solid color ("Edit Session", "Done")
  disabled?: boolean;
  loading?: boolean;    // shows a spinner instead of the text
  height?: number;      // override the height (e.g. 62 to match the Open/Focus switch)
};

// The app's main button. Squishes when pressed (see Squishy). Solid dark green, or glass with `outline`.
export function Button({ title, onPress, icon, renderIcon, iconSize, big = false, outline = false, disabled = false, loading = false, height }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const desktop = useDesktopLayout();
  const inactive = disabled || loading;
  const textColor = outline ? colors.forest : colors.onPrimary;
  const shape = [
    styles.button,
    big && styles.big,
    outline && styles.outline,
    desktop && styles.desktop,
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
    <Squishy
      onPress={onPress}
      disabled={inactive}
      glass={outline}
      squish={big ? 0.95 : 0.94} // wide buttons squash a little less, or they look like they're collapsing
      accessibilityRole="button"
      accessibilityLabel={title}
      aria-busy={loading}
      style={[shape, inactive && styles.dim]}
    >
      {outline ? (
        // glass fills the button; the text sits on top
        <>
          <Glass style={[StyleSheet.absoluteFill, styles.outline]}>
            <View />
          </Glass>
          {content}
        </>
      ) : (
        content
      )}
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  button: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.primary,
    ...squircle(radius.input),
  },
  big: { height: 78, ...squircle(16) },
  outline: { backgroundColor: 'transparent', ...glassCorners(16) }, // glass: full roundness (theme.ts)
  desktop: { alignSelf: 'flex-start', height: 'auto', minHeight: 44, minWidth: 120, maxWidth: '100%', paddingHorizontal: 18, paddingVertical: 8, gap: 8 },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, maxWidth: '100%' },
  busy: { alignItems: 'center', justifyContent: 'center' },
  desktopLabel: { flexShrink: 1 },
  dim: { opacity: 0.7 },
}));
