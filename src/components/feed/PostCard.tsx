import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Squishy } from '@/components/Squishy';
import { TopicChips } from '@/components/Topics';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { learnedDoubleTap } from '@/lib/doubleTapHint';
import { dayLabel, sessionDuration, timeLabel } from '@/lib/format';
import type { FeedPost, SessionMate } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { Fragment, useEffect, useState } from 'react';
import { Animated, Pressable, StyleSheet, View } from 'react-native';
import { CommentsSheet } from './CommentsSheet';
import { FeedTimelapse } from './FeedTimelapse';
import { ReactionBar, useReactions } from './Reactions';

// commentsBelow: the post's own page, which shows the comments under it (no Comments button or sheet)
export function PostCard({ post, localTimelapse, feedActive, commentsBelow }: { post: FeedPost; localTimelapse?: boolean; feedActive: boolean; commentsBelow?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const [commenting, setCommenting] = useState(false);
  const [edited, setEdited] = useState<{ count: number; original: number }>();
  const comments = edited?.original === post.comments ? edited.count : post.comments;
  const s = post.session;
  const shared = !!s.sharedFrames;
  const reactions = useReactions(s.id, post.reactions);
  const [burst, setBurst] = useState(0); // bumps on each double tap: the ❤️ pops over the video

  function doubleTap() {
    if (!shared) return;
    learnedDoubleTap();
    void reactions.add('❤️');
    setBurst((n) => n + 1);
  }

  return (
    <View style={styles.card}>
      {post.author.isYou ? (
        <View style={styles.header}>
          <PersonAvatar id={post.author.id} name={post.author.name} source={post.author.avatar} size={40} isYou plain />
          <Pressable
            onPress={() => router.push({ pathname: '/session-detail/[id]', params: { id: s.id } })}
            accessibilityRole="button"
            accessibilityHint="Opens session details"
            style={styles.details}
          >
            <View style={styles.metadata}>
              <AppText weight="bold" size={16}>{s.spot.name}</AppText>
              <AppText size={13} color={colors.mutedStrong}>
                {sessionDuration(s)} · {dayLabel(s.startedAt)}, {timeLabel(s.startedAt)}
              </AppText>
              <MatesLine mates={s.mates} />
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.sage} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.header}>
          <PersonAvatar id={post.author.id} source={post.author.avatar} name={post.author.name} size={40} />
          <View style={styles.metadata}>
            <PersonName person={post.author} weight="bold" size={16} numberOfLines={1} />
            <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
              {s.spot.name} · {sessionDuration(s)}
            </AppText>
            <MatesLine mates={s.mates} />
          </View>
          <AppText size={12} color={colors.sage}>{post.ago}</AppText>
        </View>
      )}

      {(shared || localTimelapse) && (
        <View>
          <FeedTimelapse post={post} active={feedActive && !commenting} onDoubleTap={shared ? doubleTap : undefined} />
          {burst > 0 && <Burst key={burst} />}
        </View>
      )}
      {shared && <ReactionBar reactions={reactions} />}
      <ErrorMessage error={reactions.error} />
      {s.topics.length > 0 && <TopicChips topics={s.topics} size={13} />}

      {shared && !commentsBelow && (
        <>
          <Squishy onPress={() => setCommenting(true)} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.comments}>
            <Ionicons name="chatbubble-outline" size={18} color={colors.forest} />
            <AppText weight="semibold" size={14}>
              {comments === 0 ? 'Add a comment' : comments === 1 ? '1 comment' : `${comments} comments`}
            </AppText>
          </Squishy>
          <CommentsSheet post={post} visible={commenting} onClose={() => setCommenting(false)} onChanged={(count) => setEdited({ count, original: post.comments })} />
        </>
      )}
    </View>
  );
}

// "with Shaurya & Ryan": the friends they tagged as working with them (each opens their profile)
function MatesLine({ mates }: { mates: SessionMate[] }) {
  const colors = useColors();
  if (mates.length === 0) return null;
  const shown = mates.length > 3 ? mates.slice(0, 2) : mates;
  const more = mates.length - shown.length;
  return (
    <AppText size={13} color={colors.forest} numberOfLines={1}>
      <Ionicons name="people" size={13} color={colors.sage} />
      {' with '}
      {shown.map((m, i) => (
        <Fragment key={m.id}>
          {i > 0 && (i === shown.length - 1 && !more ? ' & ' : ', ')}
          <PersonName person={m} weight="semibold" size={13}>{m.isYou ? 'you' : m.name.split(' ')[0]}</PersonName>
        </Fragment>
      ))}
      {more > 0 && ` + ${more}`}
    </AppText>
  );
}

// A big ❤️ that pops up over the video and fades (double tap)
function Burst() {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([
      Animated.spring(t, { toValue: 1, useNativeDriver: true, speed: 18, bounciness: 14 }),
      Animated.timing(t, { toValue: 2, duration: 350, delay: 250, useNativeDriver: true }),
    ]).start();
  }, [t]);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
      <Animated.Text
        style={{
          fontSize: 96,
          opacity: t.interpolate({ inputRange: [0, 0.2, 1, 2], outputRange: [0, 1, 1, 0] }),
          transform: [{ scale: t.interpolate({ inputRange: [0, 1, 2], outputRange: [0.3, 1, 1.15] }) }],
        }}
      >
        ❤️
      </Animated.Text>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 12, backgroundColor: colors.surface, ...squircle(22) },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metadata: { flex: 1 },
  comments: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
}));
