import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { PersonName } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { ShareCard } from '@/components/timelapse/ShareCard';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { desktopLayout, makeStyles, squircle, useColors, useDesktopLayout } from '@/constants/theme';
import { getSession, getSharedTimelapse, getSharedTimelapseInfo } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullDayLabel, placesLabel, sessionDuration, spotHeading } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

// A friend's shared timelapse, opened from Friend activity ("Watch"), or one shared into a group
// chat by someone in the group who isn't your friend (their session itself stays friends-only, so
// what's shown about it comes from the shared timelapse: 20261205000069).
export default function WatchTimelapse() {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const styles = useStyles();
  const { user } = useAuth();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const session = useApi(() => getSession(id).catch(() => null), [id]);
  const shared = useApi(() => (session.data === null ? getSharedTimelapseInfo(id) : Promise.resolve(null)), [id, session.data === null]);
  const links = useApi(() => getSharedTimelapse(id), [id]);
  const s = session.data;
  const other = shared.data; // not a friend's: what the group can see

  return (
    <Screen scroll desktopWidth="form" style={{ paddingTop: 8 }}>
      <BackButton />

      <View style={{ gap: 4 }}>
        <Heading mobileSize={28}>
          {s?.userId && name ? (
            <>
              <PersonName person={{ id: s.userId, username: s.username, name, isYou: s.userId === user?.id }} weight="bold" size={desktop ? desktopLayout.heading : 28}>
                {s.userId === user?.id ? 'Your' : `${name.split(' ')[0]}’s`}
              </PersonName>{' timelapse'}
            </>
          ) : name ? `${name.split(' ')[0]}’s timelapse` : 'Timelapse'}
        </Heading>
        {s?.userId && !name && (
          <PersonName
            person={{ id: s.userId, username: s.username, name: s.userId === user?.id ? 'You' : 'the session owner', isYou: s.userId === user?.id }}
            size={14}
            weight="semibold"
          >
            View profile
          </PersonName>
        )}
        {s && (
          <AppText weight="medium" size={16} color={colors.mutedStrong}>
            {sessionDuration(s)} at {placesLabel(s, 'inline')} · {fullDayLabel(s.startedAt)}
            {s.topics.length ? ` · ${s.topics.map((t) => t.name).join(', ')}` : s.project ? ` · ${s.project}` : ''}
          </AppText>
        )}
        {!s && other && (
          <AppText weight="medium" size={16} color={colors.mutedStrong}>
            {other.duration ? `${other.duration} at ` : ''}
            {spotHeading(other.spot)} · {fullDayLabel(other.startedAt)}
            {other.topics.length ? ` · ${other.topics.map((t) => t.name).join(', ')}` : ''}
          </AppText>
        )}
      </View>

      {links.error ? (
        <ErrorMessage error={links.error} onRetry={links.reload} />
      ) : links.data && !links.loading ? (
        <>
          <TimelapsePlayer media={links.data} />
          <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
            Tap to pause
          </AppText>
          {s && s.userId === user?.id && (
            <ShareCard key={s.id} session={s} sequence={'frames' in links.data ? links.data : undefined} posted />
          )}
        </>
      ) : (
        <View style={styles.placeholder}>
          <ActivityIndicator color={colors.white} accessibilityLabel="Loading timelapse" />
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  placeholder: {
    width: '100%',
    aspectRatio: 3 / 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    ...squircle(16),
    backgroundColor: colors.pine,
  },
}));
