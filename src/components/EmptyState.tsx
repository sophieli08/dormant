import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import Ionicons from '@/components/Ionicons';
import { makeStyles, useColors } from '@/constants/theme';
import { View } from 'react-native';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body?: string;
  action?: { title: string; onPress: () => void };
};

// A whole screen with nothing on it yet (no notifications, no chats, no sessions, no search results):
// an icon in a ring, a title, a line on what fills it, and sometimes a button to start.
// Empty sections inside a screen use one muted line instead.
export function EmptyState({ icon, title, body, action }: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.empty}>
      <View style={styles.ring}>
        <Ionicons name={icon} size={40} color={colors.forest} aria-hidden />
      </View>
      <AppText weight="bold" size={20} style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body ? (
        <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center', maxWidth: 300 }}>
          {body}
        </AppText>
      ) : null}
      {action && (
        <View style={{ marginTop: 8, minWidth: 200 }}>
          <Button title={action.title} onPress={action.onPress} />
        </View>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  empty: { alignItems: 'center', gap: 8, paddingTop: 48, paddingHorizontal: 12 },
  ring: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: colors.forest,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
}));
