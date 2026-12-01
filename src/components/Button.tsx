import { colors, radius } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { AppText } from './AppText';

type Props = {
  title: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  big?: boolean;        // the tall "Lock in" / "Start locking in" style
  disabled?: boolean;
  loading?: boolean;    // shows a spinner instead of the text
};

export function Button({ title, onPress, icon, big = false, disabled = false, loading = false }: Props) {
  const inactive = disabled || loading;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [styles.button, big && styles.big, (pressed || inactive) && styles.dim]}
    >
      {loading ? (
        <ActivityIndicator color={colors.white} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={big ? 48 : 22} color={colors.white} />}
          <AppText weight="bold" size={big ? 30 : 20} color={colors.white}>
            {title}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: colors.forest,
    borderRadius: radius.input,
  },
  big: { height: 78 },
  dim: { opacity: 0.7 },
});