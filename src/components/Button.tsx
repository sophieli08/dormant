import { makeStyles, radius, squircle, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable } from 'react-native';
import { AppText } from './AppText';

type Props = {
  title: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  iconSize?: number;    // default: 48 on big buttons, 22 on normal ones
  big?: boolean;        // the tall "Lock in" / "Start locking in" style
  outline?: boolean;    // see-through with a green border ("Edit Session")
  disabled?: boolean;
  loading?: boolean;    // shows a spinner instead of the text
  height?: number;      // override the height (e.g. 62 to match the Open/Focus switch)
};

export function Button({ title, onPress, icon, iconSize, big = false, outline = false, disabled = false, loading = false, height }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const inactive = disabled || loading;
  const textColor = outline ? colors.forest : colors.onPrimary;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [styles.button, big && styles.big, outline && styles.outline, height !== undefined && { height }, (pressed || inactive) && styles.dim]}
    >
      {loading ? (
        <ActivityIndicator color={textColor} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={iconSize ?? (big ? 48 : 22)} color={textColor} />}
          <AppText weight="bold" size={big ? 30 : 20} color={textColor}>
            {title}
          </AppText>
        </>
      )}
    </Pressable>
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
  // dark mode: the big buttons glow like a lamp
  big: { height: 78, ...squircle(16), ...(colors.dark ? { shadowColor: colors.primary, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 0 } } : null) },
  outline: { backgroundColor: 'transparent', borderWidth: 2, borderColor: colors.forest, ...squircle(16) },
  dim: { opacity: 0.7 },
}));