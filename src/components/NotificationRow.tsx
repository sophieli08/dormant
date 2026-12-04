import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName, profileHref } from '@/components/PersonLink';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { acceptFriendRequest, removeFriend } from '@/lib/api';
import { refreshNotifications } from '@/lib/notifications';
import { slide } from '@/lib/slide';
import type { Notification } from '@/types';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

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
    default: return `commented on ${where}`;
  }
}

const isFriendNote = (note: Notification) => note.kind === 'friend_request' || note.kind === 'now_friends' || note.kind === 'friend_accepted';

/** One notification. A post's opens the post (sliding in, scrolled to the comment); a friend
 *  request has Accept / Delete right there, and opens their profile. */
export function NotificationRow({ note }: { note: Notification }) {
  const colors = useColors();
  const styles = useStyles();
  const first = note.author.name.split(' ')[0];
  const what = whatHappened(note);
  const [answering, setAnswering] = useState<'accept' | 'delete'>();
  const [answered, setAnswered] = useState<'accepted' | 'deleted'>();

  function open() {
    if (isFriendNote(note) || !note.sessionId) {
      router.push(profileHref({ id: note.author.id, isYou: false }));
      return;
    }
    const params = note.commentId ? { id: note.sessionId, comment: note.commentId } : { id: note.sessionId };
    slide('forward', () => router.push({ pathname: '/post/[id]', params }));
  }

  async function answer(accept: boolean) {
    setAnswering(accept ? 'accept' : 'delete');
    try {
      if (accept) await acceptFriendRequest(note.author.id);
      else await removeFriend(note.author.id);
      setAnswered(accept ? 'accepted' : 'deleted');
      void refreshNotifications();
    } catch {
      // leave the buttons, so they can try again
    } finally {
      setAnswering(undefined);
    }
  }

  if (answered === 'deleted') return null;
  const waiting = note.kind === 'friend_request' && !answered;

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
        {(note.kind === 'comment_like' || note.kind === 'reaction') && (
          <View style={styles.kindBadge}>
            {note.kind === 'comment_like' ? <Ionicons name="heart" size={11} color={colors.error} /> : <AppText size={11}>{note.emoji}</AppText>}
          </View>
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText size={14}>
          <PersonName person={note.author} weight="bold" size={14}>{first}</PersonName>
          {` ${answered === 'accepted' ? 'is now your friend' : what}`}
          <AppText size={13} color={colors.sage}>{`  ${note.ago.replace(' ago', '')}`}</AppText>
        </AppText>
        {note.body && (
          <AppText size={14} color={colors.mutedStrong} numberOfLines={2}>
            “{note.body}”
          </AppText>
        )}
      </View>
      {waiting ? (
        <View style={styles.answers}>
          <Squishy onPress={() => answer(true)} disabled={!!answering} squish={0.9} accessibilityRole="button" accessibilityLabel={`Accept ${first}’s request`} style={[styles.button, styles.accept]}>
            <AppText weight="bold" size={13} color={colors.onPrimary}>{answering === 'accept' ? '…' : 'Accept'}</AppText>
          </Squishy>
          <Squishy onPress={() => answer(false)} disabled={!!answering} squish={0.9} accessibilityRole="button" accessibilityLabel={`Delete ${first}’s request`} style={[styles.button, styles.decline]}>
            <AppText weight="bold" size={13}>{answering === 'delete' ? '…' : 'Delete'}</AppText>
          </Squishy>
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
  button: { height: 32, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', ...squircle(9) },
  accept: { backgroundColor: colors.primary },
  decline: { backgroundColor: colors.ink(0.08) },
}));
