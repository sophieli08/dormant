import { AppText } from '@/components/AppText';
import { SquircleImage } from '@/components/SquircleImage';
import { TopicChips } from '@/components/Topics';
import { makeStyles, useColors } from '@/constants/theme';
import { dayLabel, placesLabel, sessionDuration, timeLabel } from '@/lib/format';
import type { StudySession } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

// One finished session: photo, spot, "1 hr 20 min · Yesterday", topics. Tap for the details.
// compact: smaller, with the time of day instead of the date (for a list of one day's sessions)
// friendName: it's a friend's session (on their profile). Their details and notes are theirs, so
// it only opens if they shared a timelapse of it (▶ on the right).
export function SessionRow({ session, compact = false, friendName }: { session: StudySession; compact?: boolean; friendName?: string }) {
  const colors = useColors();
  const styles = useStyles();
  const when = compact
    ? `${timeLabel(session.startedAt)}${session.endedAt ? `-${timeLabel(session.endedAt)}` : ''}`
    : dayLabel(session.startedAt);
  const watch = !!friendName && !!session.sharedFrames;
  const opens = !friendName || watch;
  function open() {
    if (watch) router.push({ pathname: '/timelapse/[id]', params: { id: session.id, name: friendName } });
    else router.push(`/session-detail/${session.id}`);
  }
  return (
    <Pressable
      onPress={opens ? open : undefined}
      disabled={!opens}
      accessibilityRole={opens ? 'button' : undefined}
      accessibilityLabel={watch ? `Watch ${friendName}'s timelapse` : undefined}
      style={({ pressed }) => [styles.row, pressed && opens && { opacity: 0.7 }]}
    >
      <SquircleImage source={session.spot.image} r={compact ? 8 : undefined} style={compact ? styles.photoSmall : styles.photo} />
      <View style={{ flex: 1, gap: compact ? 2 : 8 }}>
        <AppText weight="bold" size={compact ? 15 : 16} numberOfLines={compact ? 1 : 2}>
          {placesLabel(session)}
        </AppText>
        <AppText weight="medium" size={compact ? 13 : 18} color={compact ? colors.mutedStrong : colors.forest}>
          {sessionDuration(session)} · {when}
        </AppText>
        {session.topics.length > 0 && <TopicChips topics={session.topics} size={compact ? 12 : 13} />}
      </View>
      {watch ? (
        <Ionicons name="play" size={compact ? 20 : 24} color={colors.forest} />
      ) : (
        !friendName && <Ionicons name="chevron-forward" size={compact ? 18 : 22} color={colors.forest} />
      )}
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  photo: { width: 100, height: 100 },
  photoSmall: { width: 48, height: 48 },
}));
