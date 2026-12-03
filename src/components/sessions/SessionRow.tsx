import { AppText } from '@/components/AppText';
import { SquircleImage } from '@/components/SquircleImage';
import { TopicChips } from '@/components/Topics';
import { makeStyles, useColors } from '@/constants/theme';
import { dayLabel, sessionDuration, timeLabel } from '@/lib/format';
import type { StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

// One finished session: photo, spot, "2.1 h · Yesterday". Tap for the details.
// compact: smaller, with the time of day instead of the date (for a list of one day's sessions)
export function SessionRow({ session, compact = false }: { session: StudySession; compact?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const when = compact
    ? `${timeLabel(session.startedAt)}${session.endedAt ? ` – ${timeLabel(session.endedAt)}` : ''}`
    : dayLabel(session.startedAt);
  return (
    <Pressable
      onPress={() => router.push(`/session-detail/${session.id}`)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <SquircleImage source={session.spot.image} r={compact ? 8 : undefined} style={compact ? styles.photoSmall : styles.photo} />
      <View style={{ flex: 1, gap: compact ? 2 : 8 }}>
        <AppText weight="bold" size={compact ? 15 : 16} numberOfLines={compact ? 1 : 2}>
          {session.spot.name}
        </AppText>
        <AppText weight="medium" size={compact ? 13 : 18} color={compact ? colors.mutedStrong : colors.forest}>
          {sessionDuration(session)} · {when}
        </AppText>
        {session.topics.length > 0 && <TopicChips topics={session.topics} size={compact ? 12 : 13} />}
      </View>
      <Ionicons name="chevron-forward" size={compact ? 18 : 22} color={colors.forest} />
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  photo: { width: 100, height: 100 },
  photoSmall: { width: 48, height: 48 },
}));
