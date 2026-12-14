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
import { Platform, Pressable, View } from 'react-native';
import { Caption } from './Caption';
import { CommentsSheet } from './CommentsSheet';
import { FeedTimelapse } from './FeedTimelapse';
import { Heart, type HeartAt } from './FeedHeart';
import type { TapPoint } from '@/components/timelapse/TimelapsePlayer';
import { ReactionBar, useReactions } from './Reactions';
import { ShareToGroupsSheet } from '@/components/groups/GroupSheets';
import { ChatBubble } from '@/components/messages/MessagesButton';
import { IconButton } from '@/components/IconButton';
import { blockPerson, PersonSafetySheet, ReportSheet } from '@/components/ReportSheet';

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
  // someone else's post: ⋯ to report it or block them (then it's gone from here)
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [blockError, setBlockError] = useState<Error>();
  const blockedInSheet = useRef(false);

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
    const addHeart = (x: number, y: number) =>
      setHearts((list) => [...list.slice(-5), { id: Date.now() + Math.random(), x, y, tilt: Math.random() * 40 - 20 }]);
    if (Platform.OS !== 'web') {
      // the iOS app: the tap is in screen points, and so is where the timelapse is
      media.current?.measureInWindow((left, top) => addHeart(at.pageX - left, at.pageY - top));
      return;
    }
    const box = (media.current as unknown as HTMLElement | null)?.getBoundingClientRect();
    const x = box ? at.pageX - window.scrollX - box.left : 0;
    const y = box ? at.pageY - window.scrollY - box.top : 0;
    addHeart(x, y);
  }

  if (blocked) return null;

  return (
    <View style={styles.card}>
      {post.author.isYou ? (
        <View style={styles.header}>
          <PersonAvatar id={post.author.id} username={post.author.username} name={post.author.name} source={post.author.avatar} size={40} isYou plain />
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
          <PersonAvatar id={post.author.id} username={post.author.username} source={post.author.avatar} name={post.author.name} size={40} />
          <View style={styles.metadata}>
            <PersonName person={post.author} weight="bold" size={16} numberOfLines={1} />
            <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
              {placesLabel(s)} · {sessionDuration(s)}
            </AppText>
            <MatesLine mates={s.mates} />
          </View>
          <AppText size={12} color={colors.mutedStrong}>{post.ago}</AppText>
          <View style={{ marginRight: -10, marginLeft: -6 }}>
            <IconButton icon="ellipsis-horizontal" label="More" size={36} iconSize={18} onPress={() => setMenu(true)} />
          </View>
          <PersonSafetySheet
            visible={menu}
            name={post.author.name}
            title="Timelapse"
            blocked={false}
            reportLabel="Report this timelapse"
            onReport={() => setReporting(true)}
            onBlock={() => {
              blockPerson(post.author.id, post.author.name).then((done) => done && setBlocked(true), (e) => setBlockError(e as Error));
            }}
            onUnblock={() => {}}
            onClose={() => setMenu(false)}
          />
          <ReportSheet
            target={reporting ? { kind: 'post', userId: post.author.id, name: post.author.name, itemId: s.id, snapshot: caption ?? undefined } : null}
            onClose={() => {
              setReporting(false);
              if (blockedInSheet.current) setTimeout(() => setBlocked(true), 350); // once the sheet has slid away
            }}
            onBlocked={() => { blockedInSheet.current = true; }}
          />
        </View>
      )}
      <ErrorMessage error={blockError} />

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

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 12, backgroundColor: colors.surface, ...squircle(22) },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metadata: { flex: 1 },
  comments: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
}));
