import { AppText } from '@/components/AppText';
import { Glass, glassShadow } from '@/components/Glass';
import Ionicons from '@/components/Ionicons';
import { Squishy } from '@/components/Squishy';
import { makeStyles, useColors } from '@/constants/theme';
import { usePostings } from '@/lib/postingStatus';
import { router } from 'expo-router';
import { View } from 'react-native';

const HEIGHT = 36;

// Above the tab bar while a timelapse posts in the background (you left the recap):
// "Posting timelapse · 40%" with a thin bar, or "Timelapse didn't post · Retry", which opens the
// session, where it tries again.
export function PostingPill() {
  const colors = useColors();
  const styles = useStyles();
  const postings = usePostings();
  const posting = postings.find((p) => p.failed) ?? postings[0];
  if (!posting) return null;
  const percent = Math.round(posting.progress * 100);

  return (
    <Squishy
      glass
      onPress={() => router.push({ pathname: '/session-detail/[id]', params: { id: posting.sessionId } })}
      accessibilityRole="button"
      accessibilityLabel={posting.failed ? 'Your timelapse didn’t post. Open it to try again.' : `Posting your timelapse, ${percent}%`}
      squish={0.95}
      style={styles.shadow}
    >
      <Glass style={styles.pill}>
        <Ionicons name={posting.failed ? 'alert-circle-outline' : 'cloud-upload-outline'} size={16} color={posting.failed ? colors.error : colors.forest} />
        <AppText weight="semibold" size={14}>
          {posting.failed ? 'Timelapse didn’t post' : 'Posting timelapse'}
        </AppText>
        <AppText weight="bold" size={14} color={posting.failed ? colors.error : colors.sage} style={{ fontVariant: ['tabular-nums'] }}>
          {posting.failed ? 'Retry' : `${percent}%`}
        </AppText>
        {!posting.failed && (
          <View style={styles.track} pointerEvents="none">
            <View style={[styles.fill, { width: `${percent}%` }]} />
          </View>
        )}
      </Glass>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  shadow: { borderRadius: HEIGHT / 2, ...glassShadow },
  pill: {
    height: HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    borderRadius: HEIGHT / 2,
    overflow: 'hidden',
  },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: colors.ink(0.06) },
  fill: { height: '100%', backgroundColor: colors.sage },
}));
