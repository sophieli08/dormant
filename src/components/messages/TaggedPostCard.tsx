import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getPost } from '@/lib/api';
import { placesLabel, sessionDuration } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { router } from 'expo-router';
import { ActivityIndicator, Image, View } from 'react-native';

// A timelapse you were tagged in, inside a chat (the database sends it: 20261204000058), like a
// shared post on Instagram: who posted it, its cover with a play button, where and how long, and who
// they were with. Tap to open the post.
export function TaggedPostCard({ sessionId }: { sessionId: string | null }) {
  const colors = useColors();
  const styles = useStyles();
  const post = useApi(() => (sessionId ? getPost(sessionId) : Promise.resolve(null)), [sessionId], 'post');

  if (!sessionId || post.error || post.data === null) {
    return (
      <View style={[styles.card, styles.gone]}>
        <Ionicons name="videocam-outline" size={20} color={colors.mutedStrong} aria-hidden />
        <AppText size={14} color={colors.mutedStrong}>
          This timelapse was taken down
        </AppText>
      </View>
    );
  }
  if (!post.data) {
    return (
      <View style={[styles.card, styles.loading]}>
        <ActivityIndicator color={colors.forest} />
      </View>
    );
  }

  const p = post.data;
  const s = p.session;
  const others = s.mates.filter((m) => !m.isYou).map((m) => m.name.split(' ')[0]);
  const youre = s.mates.some((m) => m.isYou);
  const withLine = [youre ? 'you' : null, ...others].filter(Boolean).join(', ').replace(/, ([^,]*)$/, ' & $1');
  return (
    <Squishy
      onPress={() => router.push({ pathname: '/post/[id]', params: { id: s.id } })}
      squish={0.97}
      accessibilityRole="button"
      accessibilityLabel={`${p.author.name}’s timelapse at ${placesLabel(s, 'inline')}. Open it.`}
      style={styles.card}
    >
      <View style={styles.author}>
        <PersonAvatar id={p.author.id} username={p.author.username} name={p.author.name} source={p.author.avatar} size={28} isYou={p.author.isYou} plain />
        <AppText weight="semibold" size={14} numberOfLines={1} style={{ flex: 1 }}>
          {p.author.isYou ? 'You' : p.author.name}
        </AppText>
      </View>
      <View style={styles.media}>
        {p.cover && <Image source={{ uri: p.cover }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />}
        <View style={styles.play} pointerEvents="none">
          <Ionicons name="play" size={22} color="#FFFFFF" style={{ marginLeft: 3 }} />
        </View>
      </View>
      <View style={{ gap: 1, paddingHorizontal: 2 }}>
        <AppText weight="semibold" size={14} numberOfLines={1}>
          {placesLabel(s)} · {sessionDuration(s)}
        </AppText>
        {withLine && (
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
            with {withLine}
          </AppText>
        )}
        {s.caption && (
          <AppText size={13} numberOfLines={2} style={{ marginTop: 3 }}>
            {s.caption}
          </AppText>
        )}
      </View>
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { width: 220, maxWidth: '100%', gap: 8, padding: 8, backgroundColor: colors.surface, ...squircle(18) },
  gone: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  loading: { aspectRatio: 3 / 4, alignItems: 'center', justifyContent: 'center' },
  author: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  media: { width: '100%', aspectRatio: 3 / 4, overflow: 'hidden', backgroundColor: colors.pine, alignItems: 'center', justifyContent: 'center', ...squircle(12) },
  play: {
    position: 'absolute', width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(24,28,26,0.35)', backdropFilter: 'blur(12px) saturate(180%)', WebkitBackdropFilter: 'blur(12px) saturate(180%)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.3), inset 0 0 0 0.5px rgba(255,255,255,0.22)',
  } as object,
}));
