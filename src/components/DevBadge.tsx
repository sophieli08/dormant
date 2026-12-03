import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import { useIsDeveloper } from '@/lib/developers';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

type Props = {
  id: string | undefined; // whose name it's next to: shows nothing unless they're a developer
  size?: number;          // the small mark's size; about the name's text size
  onDark?: boolean;       // on a dark green background (the leaderboard): light mark, dark icon
  label?: boolean;        // profile pages: a pill that says "Dormant developer"
};

// Marks the people who make Dormant (Sophie, Kevin, Ryan), like a verified check: a small round
// mark with </> after their name, or on their profile a pill that spells it out.
// It sits inline, so it works inside a line of text (a name) as well as in a row.
export function DevBadge({ id, size = 16, onDark = false, label = false }: Props) {
  const colors = useColors();
  if (!useIsDeveloper(id)) return null;
  const background = onDark ? colors.white : colors.primary;
  const foreground = onDark ? colors.forest : colors.onPrimary;

  if (label) {
    return (
      <View
        accessibilityRole="text"
        accessibilityLabel="Dormant developer"
        style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start', gap: 5, height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: background }}
      >
        <Ionicons name="code-slash" size={13} color={foreground} aria-hidden />
        <AppText weight="bold" size={12} color={foreground}>
          Dormant developer
        </AppText>
      </View>
    );
  }

  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="Dormant developer"
      style={{
        display: 'inline-flex' as 'flex', // inside a line of text, keep it on the line
        width: size,
        height: size,
        marginLeft: 4,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        ...({ verticalAlign: 'middle' } as object), // web only: line it up with the name's letters
        backgroundColor: background,
      }}
    >
      <Ionicons name="code-slash" size={Math.round(size * 0.62)} color={foreground} aria-hidden />
    </View>
  );
}
