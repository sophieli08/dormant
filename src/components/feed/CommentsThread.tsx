import { Loading } from '@/components/Loading';
import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { IconButton } from '@/components/IconButton';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { addPostComment, deletePostComment, getPostComments, likeComment } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import type { FeedPost, PostComment } from '@/types';
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { scrollToChild } from '@/lib/scrollIntoView';
import { Pressable, ScrollView, type StyleProp, TextInput, View, type ViewStyle, Platform } from 'react-native';
import { attempt } from '@/lib/attempt';
import { isComputer } from '@/lib/device';
import { blockPerson, PersonSafetySheet, ReportSheet } from '@/components/ReportSheet';

// Just what the comments need from a post
export type CommentsPost = { session: Pick<FeedPost['session'], 'id'>; author: Pick<FeedPost['author'], 'id' | 'name' | 'isYou'> };
type Props = {
  post: CommentsPost;
  active: boolean;                 // load (the sheet: while it's open)
  onChanged?: (count: number) => void;
  header?: ReactNode;              // above the comments, in the same scroll (the post page: the post itself)
  highlight?: string | null;       // a comment to scroll to and flash (opened from a notification)
  scrollStyle?: StyleProp<ViewStyle>; // the sheet: a fixed height; the post page: the rest of the screen
};

const SHOWN_REPLIES = 2; // a longer thread starts folded: "View 3 more replies"

// A post's comments (in the feed's Comments sheet, and on a post's own page), like Instagram's: each comment has a heart (with a count, and "♥ by Ryan" when
// the person who posted liked it) and Reply. Replies sit under their comment, indented along a
// thread line; a reply to another reply in the thread says who it answers. Hold your comment (or any on your
// own post) to delete it; deleting a comment deletes its replies.
export function CommentsThread({ post, active, onChanged, header, highlight, scrollStyle }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const comments = useApi(() => (active ? getPostComments(post.session.id, post.author.id) : Promise.resolve(null)), [active, post.session.id]);
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<Error>();
  const [replyingTo, setReplyingTo] = useState<PostComment>();
  const [opened, setOpened] = useState<Set<string>>(new Set()); // threads unfolded
  const [liked, setLiked] = useState<Record<string, boolean>>({}); // your taps since the last load
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const rows = useRef(new Map<string, ComponentRef<typeof View>>()); // the iOS app scrolls to one by its view
  const list = comments.data ?? [];
  const top = list.filter((c) => !c.parentId);
  const repliesTo = (id: string) => list.filter((c) => c.parentId === id);
  const creator = post.author.isYou ? null : post.author.name.split(' ')[0];

  // Opened from a notification: unfold its thread, scroll to it, and tint it for a moment
  const target = highlight ? list.find((c) => c.id === highlight) : undefined;
  const [flash, setFlash] = useState(true);
  useEffect(() => {
    if (!target) return;
    const frame = requestAnimationFrame(() => {
      if (Platform.OS === 'web') document.getElementById(`comment-${target.id}`)?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      else scrollToChild(scroller.current, rows.current.get(target.id) ?? null, 'center');
    });
    const timer = setTimeout(() => setFlash(false), 2200);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [target]);

  async function send() {
    if (posting || !text.trim()) return;
    setPosting(true);
    setError(undefined);
    await attempt(async () => {
      await addPostComment(post.session.id, text, replyingTo?.id);
      if (replyingTo) setOpened((s) => new Set(s).add(replyingTo.parentId ?? replyingTo.id));
      setText('');
      setReplyingTo(undefined);
      setLiked({});
      comments.reload();
      onChanged?.(list.length + 1);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setPosting(false);
    });
  }

  // hold someone else's comment: report it or block them (and delete it, on your own post)
  const [menuFor, setMenuFor] = useState<PostComment | null>(null);
  const [reporting, setReporting] = useState<PostComment | null>(null);
  const [shownMenu, setShownMenu] = useState<PostComment | null>(null); // still shown while it slides away
  if (menuFor && menuFor !== shownMenu) setShownMenu(menuFor);
  const menuComment = menuFor ?? shownMenu;

  function hold(c: PostComment) {
    if (c.isYou) return remove(c);
    setMenuFor(c);
  }

  async function remove(c: PostComment) {
    const replies = c.parentId ? 0 : repliesTo(c.id).length;
    if (!(await confirm(replies ? 'Delete this comment and its replies?' : 'Delete this comment?', undefined, 'Delete'))) return;
    await attempt(async () => {
      await deletePostComment(c.id);
      setLiked({});
      comments.reload();
      onChanged?.(Math.max(0, list.length - 1 - replies));
    }, (e) => {
      setError(e as Error);
    });
  }

  async function toggleLike(c: PostComment) {
    const now = !(liked[c.id] ?? c.likedByMe);
    setLiked((l) => ({ ...l, [c.id]: now }));
    await attempt(async () => {
      await likeComment(c.id, now);
    }, (e) => {
      setLiked((l) => ({ ...l, [c.id]: !now }));
      setError(e as Error);
    });
  }

  function reply(c: PostComment) {
    setReplyingTo(c);
    input.current?.focus();
  }

  const onComputer = isComputer();
  function row(c: PostComment, isReply: boolean) {
    const mine = liked[c.id] ?? c.likedByMe;
    const likes = c.likes + (mine === c.likedByMe ? 0 : mine ? 1 : -1);
    // "♥ by Ryan": the poster liked it (your own like counts too once you tap, on your own post it's just the red heart)
    const byCreator = creator && c.likedByCreator;
    return (
      <View
        key={c.id}
        ref={(node) => {
          if (node) rows.current.set(c.id, node);
          else rows.current.delete(c.id);
        }}
        nativeID={`comment-${c.id}`} style={[styles.row, flash && c.id === highlight && styles.flash]}>
        <PersonAvatar id={c.author.id} username={c.author.username} name={c.author.name} source={c.author.avatar} isYou={c.isYou} size={isReply ? 26 : 34} plain />
        <Pressable
          onLongPress={() => hold(c)}
          accessibilityHint={c.isYou ? 'Hold to delete' : c.canDelete ? 'Hold to delete or report' : 'Hold to report'}
          style={{ flex: 1, gap: 3 }}
        >
          <AppText size={13} color={colors.mutedStrong}>
            <PersonName person={{ ...c.author, isYou: c.isYou }} weight="bold" size={13} /> · {c.ago}
          </AppText>
          {c.replyTo && (
            <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
              Replying to {c.replyTo.name === 'You' ? 'you' : c.replyTo.name}
            </AppText>
          )}
          <AppText size={15}>{c.body}</AppText>
          <View style={styles.actions}>
            {likes > 0 && (
              <AppText weight="semibold" size={12} color={colors.mutedStrong}>
                {likes === 1 ? '1 like' : `${likes} likes`}
              </AppText>
            )}
            <Pressable onPress={() => reply(c)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Reply to ${c.author.name}`}>
              <AppText weight="semibold" size={12} color={colors.mutedStrong}>
                Reply
              </AppText>
            </Pressable>
            {/* on a phone you hold the comment; a mouse or keyboard gets a button */}
            {c.canDelete && onComputer && (
              <Pressable onPress={() => remove(c)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Delete comment">
                <AppText weight="semibold" size={12} color={colors.mutedStrong}>
                  Delete
                </AppText>
              </Pressable>
            )}
            {byCreator && (
              <View style={styles.byCreator}>
                <Ionicons name="heart" size={11} color={colors.error} />
                <AppText size={12} color={colors.mutedStrong}>
                  by {creator}
                </AppText>
              </View>
            )}
          </View>
        </Pressable>
        <Pressable onPress={() => toggleLike(c)} hitSlop={10} accessibilityRole="button" accessibilityState={{ selected: mine }} accessibilityLabel={mine ? 'Unlike comment' : 'Like comment'} style={styles.heart}>
          <Ionicons name={mine ? 'heart' : 'heart-outline'} size={isReply ? 15 : 17} color={mine ? colors.error : colors.mutedStrong} />
        </Pressable>
      </View>
    );
  }

  return (
    <>
      {menuComment && (
        <PersonSafetySheet
          visible={!!menuFor}
          name={menuComment.author.name}
          title="Comment"
          blocked={false}
          reportLabel="Report this comment"
          onDelete={menuComment.canDelete ? () => remove(menuComment) : undefined}
          deleteLabel="Delete comment"
          onReport={() => setReporting(menuComment)}
          onBlock={() => {
            blockPerson(menuComment.author.id, menuComment.author.name).then((done) => done && comments.reload(), (e) => setError(e as Error));
          }}
          onUnblock={() => {}}
          onClose={() => setMenuFor(null)}
        />
      )}
      <ReportSheet
        target={reporting ? { kind: 'comment', userId: reporting.author.id, name: reporting.author.name, itemId: reporting.id, snapshot: reporting.body } : null}
        onClose={() => setReporting(null)}
        onBlocked={() => comments.reload()}
      />
      <View style={scrollStyle}>
        <ScrollView ref={scroller} style={{ flex: 1 }} contentContainerStyle={{ gap: 16, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
          {header}
          {comments.error ? (
            <ErrorMessage error={comments.error} onRetry={comments.reload} />
          ) : !comments.data ? (
            <Loading section />
          ) : top.length === 0 ? (
            <AppText size={14} color={colors.mutedStrong}>
              No comments yet. Say something about {post.author.isYou ? 'your' : `${post.author.name.split(' ')[0]}’s`} session.
            </AppText>
          ) : (
            top.map((c) => {
              const replies = repliesTo(c.id);
              const open = opened.has(c.id) || replies.length <= SHOWN_REPLIES || replies.some((r) => r.id === highlight);
              const shown = open ? replies : replies.slice(0, SHOWN_REPLIES);
              return (
                <View key={c.id} style={{ gap: 10 }}>
                  {row(c, false)}
                  {replies.length > 0 && (
                    // the thread: indented under the comment, along a line from its picture
                    <View style={styles.thread}>
                      {shown.map((r) => row(r, true))}
                      {!open && (
                        <Pressable onPress={() => setOpened((s) => new Set(s).add(c.id))} hitSlop={6} accessibilityRole="button">
                          <AppText weight="semibold" size={13} color={colors.mutedStrong}>
                            View {replies.length - SHOWN_REPLIES} more {replies.length - SHOWN_REPLIES === 1 ? 'reply' : 'replies'}
                          </AppText>
                        </Pressable>
                      )}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </ScrollView>
      </View>
      {replyingTo && (
        <View style={styles.replying}>
          <AppText size={13} color={colors.mutedStrong} style={{ flex: 1 }} numberOfLines={1}>
            Replying to <AppText weight="bold" size={13}>{replyingTo.isYou ? 'yourself' : replyingTo.author.name}</AppText> · “{replyingTo.body}”
          </AppText>
          <Pressable onPress={() => setReplyingTo(undefined)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Cancel reply">
            <Ionicons name="close" size={18} color={colors.mutedStrong} />
          </Pressable>
        </View>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
        <TextInput
          ref={input}
          value={text}
          onChangeText={setText}
          placeholder={replyingTo ? `Reply to ${replyingTo.isYou ? 'yourself' : replyingTo.author.name}` : 'Add a comment'}
          placeholderTextColor={colors.placeholder}
          maxLength={280}
          returnKeyType="send"
          onSubmitEditing={send}
          style={styles.input}
        />
        <IconButton icon="arrow-up" label={replyingTo ? 'Post reply' : 'Post comment'} onPress={send} busy={posting} disabled={!text.trim()} />
      </View>
      <ErrorMessage error={error} />
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
  // the comment you came for (from a notification), for a couple of seconds
  flash: { backgroundColor: colors.sageTint, marginHorizontal: -8, paddingHorizontal: 8, paddingVertical: 6, ...squircle(12) },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 2 },
  byCreator: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  heart: { paddingTop: 16, paddingHorizontal: 2, alignItems: 'center' },
  // indented under the comment's picture (34 wide: the line runs down its middle)
  thread: { marginLeft: 16, paddingLeft: 26, gap: 12, borderLeftWidth: 2, borderLeftColor: colors.line },
  replying: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: colors.ink(0.05),
    ...squircle(10),
  },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
}));
