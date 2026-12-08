import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Squishy } from '@/components/Squishy';
import { TopicChips } from '@/components/Topics';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { dayLabel, placesLabel, sessionDuration, timeLabel } from '@/lib/format';
import type { FeedPost, SessionMate } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { type ComponentRef, Fragment, useEffect, useRef, useState } from 'react';
import { ShareCard } from '@/components/timelapse/ShareCard';
import { SongRow } from '@/components/songs/SongRow';
import { playSong, stopSong } from '@/lib/songPlayer';
import { Pressable, View } from 'react-native';
import { Caption } from './Caption';
import { CommentsSheet } from './CommentsSheet';
import { FeedTimelapse } from './FeedTimelapse';
import type { TapPoint } from '@/components/timelapse/TimelapsePlayer';
import { ReactionBar, useReactions } from './Reactions';
import { ShareToGroupsSheet } from '@/components/groups/GroupSheets';
import { ChatBubble } from '@/components/messages/MessagesButton';

// commentsBelow: the post's own page, which shows the comments under it (no Comments button or sheet)
export function PostCard({ post, localTimelapse, feedActive, commentsBelow }: { post: FeedPost; localTimelapse?: boolean; feedActive: boolean; commentsBelow?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const [commenting, setCommenting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareExpanded, setShareExpanded] = useState(false);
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

  // The session's song plays while its timelapse plays on screen, and stops once you scroll past
  const [showing, setShowing] = useState(false);
  const songUrl = post.song?.preview;
  useEffect(() => {
    if (!songUrl) return;
    if (showing) playSong(songUrl, s.id);
    else stopSong(s.id);
  }, [showing, songUrl, s.id]);
  useEffect(() => () => stopSong(s.id), [s.id]);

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
              <AppText weight="bold" size={16}>{placesLabel(s)}</AppText>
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
              {placesLabel(s)} · {sessionDuration(s)}
            </AppText>
            <MatesLine mates={s.mates} />
          </View>
          <AppText size={12} color={colors.mutedStrong}>{post.ago}</AppText>
        </View>
      )}

      {(shared || localTimelapse) && (
        <View ref={media}>
          <FeedTimelapse post={post} active={feedActive && !commenting} onDoubleTap={shared ? doubleTap : undefined} onShowingChange={setShowing} />
          {hearts.map((h) => (
            <Heart key={h.id} at={h} onDone={() => setHearts((list) => list.filter((x) => x.id !== h.id))} />
          ))}
        </View>
      )}
      {shared && (
        <Caption key={caption ?? ''} sessionId={s.id} caption={caption} editable={post.author.isYou} onSaved={(c) => setCaptioned({ caption: c, original: s.caption })} />
      )}
      {post.song && <SongRow song={post.song} owner={s.id} />}
      {shared && <ReactionBar reactions={reactions} />}
      <ErrorMessage error={reactions.error} />
      {s.topics.length > 0 && <TopicChips topics={s.topics} size={13} />}

      {shared && (!commentsBelow || post.author.isYou) && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18 }}>
          {!commentsBelow && (
            <>
              <Squishy onPress={() => setCommenting(true)} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.comments}>
                <ChatBubble size={18} color={colors.forest} />
                <AppText weight="semibold" size={14}>
                  {comments === 0 ? 'Add a comment' : comments === 1 ? '1 comment' : `${comments} comments`}
                </AppText>
              </Squishy>
              <CommentsSheet post={post} visible={commenting} onClose={() => setCommenting(false)} onChanged={(count) => setEdited({ count, original: post.comments })} />
            </>
          )}
          {post.author.isYou && !commentsBelow && (
            <Squishy onPress={() => setShareExpanded(!shareExpanded)} squish={0.95} hitSlop={6}
              accessibilityRole="button" aria-expanded={shareExpanded} style={styles.comments}>
              <Ionicons name="share-outline" size={18} color={colors.forest} />
              <AppText weight="semibold" size={14}>Save &amp; share</AppText>
            </Squishy>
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
      {post.author.isYou && shared && (commentsBelow || shareExpanded) && (
        <ShareCard key={s.id} session={s} posted />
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

// Runs in the browser's compositor (a CSS animation), not in JavaScript, so it stays smooth while
// the reaction saves and the post redraws: pops up past full size and settles (220 ms), holds,
// then floats up, shrinks and fades (about 0.8 s in all).
const HEART_CSS = `
@keyframes dormant-heart {
  0%   { opacity: 0; transform: rotate(var(--tilt)) scale(.2); }
  14%  { opacity: 1; transform: rotate(var(--tilt)) scale(1.18); }
  26%  { transform: rotate(var(--tilt)) scale(.94); }
  34%  { transform: rotate(var(--tilt)) scale(1); }
  62%  { opacity: 1; transform: translateY(0) rotate(var(--tilt)) scale(1); }
  100% { opacity: 0; transform: translateY(-140px) rotate(var(--tilt)) scale(.6); }
}`;

function Heart({ at, onDone }: { at: HeartAt; onDone: () => void }) {
  return (
    <div
      aria-hidden
      onAnimationEnd={onDone}
      style={{
        position: 'absolute',
        left: at.x - HEART / 2,
        top: at.y - HEART / 2,
        width: HEART,
        height: HEART,
        pointerEvents: 'none',
        ...({ '--tilt': `${at.tilt}deg` } as object), // the CSS animation's tilt (not a React style)
        animation: 'dormant-heart 820ms cubic-bezier(.2,.8,.3,1) both',
        willChange: 'transform, opacity',
      }}
    >
      <style>{HEART_CSS}</style>
      <svg viewBox="0 0 24 24" width={HEART} height={HEART} style={{ overflow: 'visible', filter: 'drop-shadow(0 6px 16px rgba(0,0,0,0.3))' }}>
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
    </div>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 12, backgroundColor: colors.surface, ...squircle(22) },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metadata: { flex: 1 },
  comments: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
}));
