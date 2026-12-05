import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Squishy } from '@/components/Squishy';
import { TopicChips } from '@/components/Topics';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { dayLabel, sessionDuration, timeLabel } from '@/lib/format';
import type { FeedPost, SessionMate } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { type ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';
import { Caption } from './Caption';
import { CommentsSheet } from './CommentsSheet';
import { FeedTimelapse } from './FeedTimelapse';
import type { TapPoint } from '@/components/timelapse/TimelapsePlayer';
import { ReactionBar, useReactions } from './Reactions';
import { ShareToGroupsSheet } from '@/components/groups/GroupSheets';

// commentsBelow: the post's own page, which shows the comments under it (no Comments button or sheet)
export function PostCard({ post, localTimelapse, feedActive, commentsBelow }: { post: FeedPost; localTimelapse?: boolean; feedActive: boolean; commentsBelow?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const [commenting, setCommenting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [edited, setEdited] = useState<{ count: number; original: number }>();
  const comments = edited?.original === post.comments ? edited.count : post.comments;
  const s = post.session;
  const shared = !!s.sharedFrames;
  const reactions = useReactions(s.id, post.reactions);
  // your own caption, as just saved (until the post reloads with it)
  const [captioned, setCaptioned] = useState<{ caption: string | undefined; original: string | undefined }>();
  const caption = captioned && captioned.original === s.caption ? captioned.caption : s.caption;
  const [hearts, setHearts] = useState<HeartAt[]>([]); // one per double tap, where you tapped
  const media = useRef<ComponentRef<typeof View>>(null);

  function doubleTap(at: TapPoint) {
    if (!shared) return;
    void reactions.add('❤️');
    const box = (media.current as unknown as HTMLElement | null)?.getBoundingClientRect();
    const x = box ? at.pageX - window.scrollX - box.left : 0;
    const y = box ? at.pageY - window.scrollY - box.top : 0;
    setHearts((list) => [...list.slice(-5), { id: Date.now() + Math.random(), x, y, tilt: Math.random() * 40 - 20 }]);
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
        <View ref={media}>
          <FeedTimelapse post={post} active={feedActive && !commenting} onDoubleTap={shared ? doubleTap : undefined} />
          {hearts.map((h) => (
            <Heart key={h.id} at={h} onDone={() => setHearts((list) => list.filter((x) => x.id !== h.id))} />
          ))}
        </View>
      )}
      {shared && (
        <Caption key={caption ?? ''} sessionId={s.id} caption={caption} editable={post.author.isYou} onSaved={(c) => setCaptioned({ caption: c, original: s.caption })} />
      )}
      {shared && <ReactionBar reactions={reactions} />}
      <ErrorMessage error={reactions.error} />
      {s.topics.length > 0 && <TopicChips topics={s.topics} size={13} />}

      {shared && (!commentsBelow || post.author.isYou) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 18 }}>
          {!commentsBelow && (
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
          {/* your own: send it into your group chats */}
          {post.author.isYou && s.endedAt && (
            <>
              <Squishy onPress={() => setSharing(true)} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.comments}>
                <Ionicons name="paper-plane-outline" size={18} color={colors.forest} />
                <AppText weight="semibold" size={14}>
                  Send to a group
                </AppText>
              </Squishy>
              <ShareToGroupsSheet sessionId={s.id} visible={sharing} onClose={() => setSharing(false)} />
            </>
          )}
        </View>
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

// Double tap, like Instagram: a red heart pops up right where you tapped, tilted a little, springs
// past full size and settles, then floats up, shrinks and fades away. Several taps, several hearts.
type HeartAt = { id: number; x: number; y: number; tilt: number };
const HEART = 104;

function Heart({ at, onDone }: { at: HeartAt; onDone: () => void }) {
  const [pop] = useState(() => new Animated.Value(0));
  const [away] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.sequence([
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, speed: 24, bounciness: 15 }),
      Animated.delay(280),
      Animated.timing(away, { toValue: 1, duration: 450, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
    ]).start(onDone);
  }, [pop, away]); // eslint-disable-line react-hooks/exhaustive-deps -- once, when it appears
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: at.x - HEART / 2,
        top: at.y - HEART / 2,
        width: HEART,
        height: HEART,
        opacity: Animated.multiply(
          pop.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 1, 1] }),
          away.interpolate({ inputRange: [0, 0.35, 1], outputRange: [1, 1, 0] }),
        ),
        transform: [
          { translateY: away.interpolate({ inputRange: [0, 1], outputRange: [0, -160] }) },
          { rotate: `${at.tilt}deg` },
          { scale: Animated.multiply(
            pop.interpolate({ inputRange: [0, 1], outputRange: [0.15, 1] }),
            away.interpolate({ inputRange: [0, 1], outputRange: [1, 0.6] }),
          ) },
        ],
      }}
    >
      <svg viewBox="0 0 24 24" width={HEART} height={HEART} aria-hidden style={{ overflow: 'visible', filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.3))' }}>
        <defs>
          <linearGradient id={`heart-${at.id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FF2E74" />
            <stop offset="100%" stopColor="#FF3B30" />
          </linearGradient>
        </defs>
        <path
          fill={`url(#heart-${at.id})`}
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
        />
      </svg>
    </Animated.View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 12, backgroundColor: colors.surface, ...squircle(22) },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metadata: { flex: 1 },
  comments: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
}));
