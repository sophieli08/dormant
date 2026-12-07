import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName, profileHref } from '@/components/PersonLink';
import { PillButton } from '@/components/PillButton';
import { makeStyles, useColors } from '@/constants/theme';
import { acceptFriendRequest, answerJoinRequest, joinTaggedSession, removeFriend, removeMyTag, respondToGroup } from '@/lib/api';
import { formatMinutes } from '@/lib/format';
import { refreshNotifications } from '@/lib/notifications';
import { slide } from '@/lib/slide';
import type { Notification } from '@/types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { attempt } from '@/lib/attempt';

// What happened, after the name: "commented on your timelapse", "reacted 🔥 to your timelapse"...
function whatHappened(note: Notification) {
  const post = note.post;
  const theirs = post?.ownerId === note.author.id;
  const where = !post ? 'a timelapse' : post.isYours ? 'your timelapse' : theirs ? 'their timelapse' : `${post.ownerName.split(' ')[0]}’s timelapse`;
  switch (note.kind) {
    case 'reply': return 'replied to your comment';
    case 'comment_like': return 'liked your comment';
    case 'reaction': return `reacted ${note.emoji ?? ''} to ${where}`;
    case 'also': return theirs ? `replied on ${where}` : `also commented on ${where}`;
    case 'friend_request': return 'sent you a friend request';
    case 'now_friends': return 'is now your friend';
    case 'friend_accepted': return 'accepted your friend request';
    case 'joined': return 'joined dormant';
    case 'tagged': return `tagged you working together${note.body ? ` at ${note.body}` : ''}`;
    case 'group_invite': return `invited you to ${note.body ?? 'a group'}`;
    case 'group_request': return `asked to join ${note.body ?? 'your group'}`;
    case 'spot_pitch': return `pitched ${note.body ?? 'a spot'} for everyone’s list`;
    default: return `commented on ${where}`;
  }
}

const isFriendNote = (note: Notification) =>
  note.kind === 'friend_request' || note.kind === 'now_friends' || note.kind === 'friend_accepted' || note.kind === 'joined';

/** One notification. A post's opens the post (sliding in, scrolled to the comment); a friend
 *  request has Accept / Delete right there, and opens their profile. */
export function NotificationRow({ note }: { note: Notification }) {
  const colors = useColors();
  const styles = useStyles();
  const first = note.author.name.split(' ')[0];
  const what = whatHappened(note);
  const [answering, setAnswering] = useState<'accept' | 'delete'>();
  const [answered, setAnswered] = useState<'accepted' | 'deleted'>();
  const [tagAnswer, setTagAnswer] = useState<'adding' | 'removing' | 'added' | 'removed'>();
  const [answerError, setAnswerError] = useState<string>();
  const [groupAnswer, setGroupAnswer] = useState<'joining' | 'declining' | 'joined' | 'declined'>();

  function open() {
    if (note.kind === 'spot_pitch') {
      router.push('/spot-pitches');
      return;
    }
    if ((note.kind === 'group_invite' || note.kind === 'group_request') && note.groupId) {
      router.push({ pathname: '/group/[id]', params: { id: note.groupId } });
      return;
    }
    if (isFriendNote(note) || !note.sessionId) {
      router.push(profileHref({ id: note.author.id, isYou: false }));
      return;
    }
    const params = note.commentId ? { id: note.sessionId, comment: note.commentId } : { id: note.sessionId };
    slide('forward', () => router.push({ pathname: '/post/[id]', params }));
  }

  async function answer(accept: boolean) {
    setAnswering(accept ? 'accept' : 'delete');
    setAnswerError(undefined);
    await attempt(async () => {
      if (accept) await acceptFriendRequest(note.author.id);
      else await removeFriend(note.author.id);
      setAnswered(accept ? 'accepted' : 'deleted');
      void refreshNotifications();
    }, (e) => {
      setAnswerError((e as Error).message); // say why, and leave the buttons so they can try again
    }, () => {
      setAnswering(undefined);
    });
  }

  // Tagged on a friend's session you weren't timing: add it to your hours, or take yourself off it
  async function answerTag(add: boolean) {
    const tagId = note.tagId;
    if (!tagId) return;
    setTagAnswer(add ? 'adding' : 'removing');
    setAnswerError(undefined);
    await attempt(async () => {
      if (add) await joinTaggedSession(tagId);
      else await removeMyTag(tagId);
      setTagAnswer(add ? 'added' : 'removed');
      void refreshNotifications();
    }, (e) => {
      setTagAnswer(undefined);
      setAnswerError((e as Error).message);
    });
  }

  // Invited to a group: join (then open it) or decline. Someone asked to join yours: let them in, or not.
  async function answerGroup(join: boolean) {
    const groupId = note.groupId;
    if (!groupId) return;
    setGroupAnswer(join ? 'joining' : 'declining');
    setAnswerError(undefined);
    return await attempt(async () => {
      if (note.kind === 'group_request') {
        await answerJoinRequest(groupId, note.author.id, join);
        setGroupAnswer(join ? 'joined' : 'declined');
        void refreshNotifications();
        return;
      }
      await respondToGroup(groupId, join);
      setGroupAnswer(join ? 'joined' : 'declined');
      void refreshNotifications();
      if (join) router.push({ pathname: '/group/[id]', params: { id: groupId } });
    }, (e) => {
      setGroupAnswer(undefined); // leave the buttons, so they can try again
      setAnswerError((e as Error).message);
    });
  }

  if (answered === 'deleted' || tagAnswer === 'removed' || groupAnswer === 'declined') return null;
  const request = note.kind === 'group_request';
  const groupWaiting = (note.kind === 'group_invite' || request) && groupAnswer !== 'joined';
  const waiting = note.kind === 'friend_request' && !answered;
  const tagWaiting = note.kind === 'tagged' && note.claim === 'can_add' && tagAnswer !== 'added';
  // under a tag: how long, and whether it's in your hours
  const tagLine = note.kind !== 'tagged' ? null
    : tagAnswer === 'added' ? `${note.minutes ? `${formatMinutes(note.minutes)} · ` : ''}Added to your hours`
      : note.claim === 'running' ? `You can add it to your hours once ${first}’s done.`
        : note.claim === 'counted' ? `${note.minutes ? `${formatMinutes(note.minutes)} · ` : ''}In your hours too`
          : note.claim === 'elsewhere' ? `${note.minutes ? `${formatMinutes(note.minutes)} · ` : ''}You were timing yourself somewhere else then`
          : note.minutes ? `${formatMinutes(note.minutes)}${note.claim === 'can_add' ? ' · not in your hours yet' : ''}` : null;

  return (
    <Pressable
      onPress={open}
      accessibilityRole="button"
      accessibilityLabel={`${note.unread ? 'New: ' : ''}${first} ${what}${note.body ? `: ${note.body}` : ''}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <View>
        <PersonAvatar id={note.author.id} source={note.author.avatar} name={note.author.name} size={44} />
        {/* a small badge on the picture: a heart for likes, the emoji for reactions */}
        {(note.kind === 'comment_like' || note.kind === 'reaction' || note.kind === 'tagged' || note.kind === 'group_invite' || request) && (
          <View style={styles.kindBadge}>
            {note.kind === 'comment_like' ? <Ionicons name="heart" size={11} color={colors.error} />
              : note.kind === 'tagged' || note.kind === 'group_invite' || request ? <Ionicons name="people" size={11} color={colors.sage} />
                : <AppText size={11}>{note.emoji}</AppText>}
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText size={14}>
          <PersonName person={note.author} weight="bold" size={14}>{first}</PersonName>
          {` ${answered === 'accepted' ? 'is now your friend' : what}${groupAnswer === 'joined' ? (request ? ' · Let in' : ' · Joined') : ''}`}
          <AppText size={13} color={colors.mutedStrong}>{`  ${note.ago.replace(' ago', '')}`}</AppText>
        </AppText>
        {note.body && note.kind !== 'tagged' && note.kind !== 'group_invite' && !request && (
          <AppText size={14} color={colors.mutedStrong} numberOfLines={2}>
            “{note.body}”
          </AppText>
        )}
        {tagLine && (
          <AppText size={13} color={colors.mutedStrong} numberOfLines={2}>
            {tagLine}
          </AppText>
        )}
        {answerError && <AppText size={13} color={colors.error}>{answerError}</AppText>}
      </View>
      {waiting ? (
        <View style={styles.answers}>
          <PillButton tone="primary" onPress={() => answer(true)} disabled={!!answering} accessibilityRole="button" accessibilityLabel={`Accept ${first}’s request`} style={styles.button}>
            <AppText weight="bold" size={13} color={colors.onPrimary}>{answering === 'accept' ? '…' : 'Accept'}</AppText>
          </PillButton>
          <PillButton onPress={() => answer(false)} disabled={!!answering} accessibilityRole="button" accessibilityLabel={`Delete ${first}’s request`} style={styles.button}>
            <AppText weight="bold" size={13}>{answering === 'delete' ? '…' : 'Delete'}</AppText>
          </PillButton>
        </View>
      ) : groupWaiting ? (
        <View style={styles.answers}>
          <PillButton tone="primary" onPress={() => answerGroup(true)} disabled={!!groupAnswer} accessibilityRole="button" accessibilityLabel={request ? `Let ${first} into ${note.body ?? 'the group'}` : `Join ${note.body ?? 'the group'}`} style={styles.button}>
            <AppText weight="bold" size={13} color={colors.onPrimary}>{groupAnswer === 'joining' ? '…' : request ? 'Let in' : 'Join'}</AppText>
          </PillButton>
          <PillButton onPress={() => answerGroup(false)} disabled={!!groupAnswer} accessibilityRole="button" accessibilityLabel={request ? `Don’t let ${first} in` : `Decline ${note.body ?? 'the group'}`} style={styles.button}>
            <AppText weight="bold" size={13}>{groupAnswer === 'declining' ? '…' : request ? 'No' : 'Decline'}</AppText>
          </PillButton>
        </View>
      ) : tagWaiting ? (
        <View style={styles.answers}>
          <PillButton tone="primary" onPress={() => answerTag(true)} disabled={!!tagAnswer} accessibilityRole="button" accessibilityLabel={`Add ${first}’s session to your hours`} style={styles.button}>
            <AppText weight="bold" size={13} color={colors.onPrimary}>{tagAnswer === 'adding' ? '…' : 'Add hours'}</AppText>
          </PillButton>
          <PillButton onPress={() => answerTag(false)} disabled={!!tagAnswer} accessibilityRole="button" accessibilityLabel={`Remove yourself from ${first}’s session`} style={styles.button}>
            <AppText weight="bold" size={13}>{tagAnswer === 'removing' ? '…' : 'Remove'}</AppText>
          </PillButton>
        </View>
      ) : (
        note.unread && <View style={styles.newDot} />
      )}
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  newDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.error },
  kindBadge: {
    position: 'absolute',
    right: -3,
    bottom: -3,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  answers: { flexDirection: 'row', gap: 6 },
  button: { height: 32, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
}));
