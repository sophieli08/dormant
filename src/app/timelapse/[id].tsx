import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { PersonName } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { desktopLayout, makeStyles, squircle, useColors, useDesktopLayout } from '@/constants/theme';
import { getSession, getSharedTimelapse } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { fullDayLabel, sessionDuration } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, View } from 'react-native';

// A friend's shared timelapse, opened from Friend activity ("Watch").
export default function WatchTimelapse() {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const styles = useStyles();
  const { user } = useAuth();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const session = useApi(() => getSession(id), [id]);
  const links = useApi(() => getSharedTimelapse(id), [id]);
  const [loaded, setLoaded] = useState(0); // photos downloaded so far

  // Download every photo before playing, so it doesn't flicker on a slow connection
  const urls = links.data;
  useEffect(() => {
    if (!urls) return;
    let cancelled = false;
    let count = 0;
    Promise.all(
      urls.map((url) =>
        Image.prefetch(url)
          .catch(() => false) // a missing photo just gets skipped while playing
          .finally(() => {
            if (!cancelled) setLoaded(++count);
          }),
      ),
    );
    return () => {
      cancelled = true;
    };
  }, [urls]);

  const ready = !!urls && loaded >= urls.length;
  const s = session.data;

  return (
    <Screen scroll desktopWidth="form" style={{ paddingTop: 8, gap: 16 }}>
      <BackButton />

      <View style={{ gap: 4 }}>
        <Heading mobileSize={28}>
          {s?.userId && name ? (
            <>
              <PersonName person={{ id: s.userId, name, isYou: s.userId === user?.id }} weight="bold" size={desktop ? desktopLayout.heading : 28}>
                {s.userId === user?.id ? 'Your' : `${name.split(' ')[0]}’s`}
              </PersonName>{' timelapse'}
            </>
          ) : name ? `${name.split(' ')[0]}’s timelapse` : 'Timelapse'}
        </Heading>
        {s?.userId && !name && (
          <PersonName
            person={{ id: s.userId, name: s.userId === user?.id ? 'You' : 'the session owner', isYou: s.userId === user?.id }}
            size={14}
            weight="semibold"
          >
            View profile
          </PersonName>
        )}
        {s && (
          <AppText weight="medium" size={16} color={colors.mutedStrong}>
            {sessionDuration(s)} at {s.spot.name} · {fullDayLabel(s.startedAt)}
            {s.topics.length ? ` · ${s.topics.map((t) => t.name).join(', ')}` : s.project ? ` · ${s.project}` : ''}
          </AppText>
        )}
      </View>

      {links.error ? (
        <ErrorMessage error={links.error} onRetry={links.reload} />
      ) : ready ? (
        <>
          <TimelapsePlayer frames={urls} />
          <AppText size={14} color={colors.sage} style={{ textAlign: 'center' }}>
            Tap to pause
          </AppText>
        </>
      ) : (
        // loading: an empty frame with a progress bar
        <View style={styles.placeholder}>
          <AppText weight="semibold" size={15} color={colors.white}>
            Loading timelapse… {urls ? Math.round((loaded / Math.max(urls.length, 1)) * 100) : 0}%
          </AppText>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${urls ? Math.round((loaded / Math.max(urls.length, 1)) * 100) : 0}%` }]} />
          </View>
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
  track: { width: '60%', height: 6, borderRadius: 3, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.2)' },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.sageLight },
}));
