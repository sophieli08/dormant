import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { addPostComment, deletePostComment, getPostComments } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import type { FeedPost } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';

type Props = { post: FeedPost; visible: boolean; onClose: () => void; onChanged: (count: number) => void };

// A post's comments: the thread, and a box to add one. Hold your comment (or any on your own
// post) to delete it.
export function CommentsSheet({ post, visible, onClose, onChanged }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const comments = useApi(() => (visible ? getPostComments(post.session.id, post.author.id) : Promise.resolve(null)), [visible, post.session.id]);
  const [text, setText] = useState('');
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<Error>();
  const list = comments.data ?? [];

  async function send() {
    if (posting || !text.trim()) return;
    setPosting(true);
    setError(undefined);
    try {
      await addPostComment(post.session.id, text);
      setText('');
      comments.reload();
      onChanged(list.length + 1);
    } catch (e) {
      setError(e as Error);
    } finally {
      setPosting(false);
    }
  }

  async function remove(id: string) {
    if (!(await confirm('Delete this comment?', undefined, 'Delete'))) return;
    try {
      await deletePostComment(id);
      comments.reload();
      onChanged(Math.max(0, list.length - 1));
    } catch (e) {
      setError(e as Error);
    }
  }

  const first = post.author.isYou ? 'your' : `${post.author.name.split(' ')[0]}’s`;

  return (
    <BottomSheet visible={visible} title="Comments" onClose={onClose}>
      {/* a fixed height, so the sheet doesn't jump when the comments arrive or one is added */}
      <View style={{ height: Math.round(height * 0.5) }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 12, paddingBottom: 8 }} keyboardShouldPersistTaps="handled">
          {comments.error ? (
            <ErrorMessage error={comments.error} onRetry={comments.reload} />
          ) : !comments.data ? (
            <ActivityIndicator color={colors.forest} style={{ marginVertical: 16 }} />
          ) : list.length === 0 ? (
            <AppText size={14} color={colors.mutedStrong}>
              No comments yet. Say something nice about {first} session.
            </AppText>
          ) : (
            list.map((c) => (
              <Pressable
                key={c.id}
                onLongPress={c.canDelete ? () => remove(c.id) : undefined}
                accessibilityHint={c.canDelete ? 'Hold to delete' : undefined}
                style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}
              >
                <Avatar source={c.author.avatar} size={32} />
                <View style={styles.bubble}>
                  <AppText size={12} color={colors.mutedStrong}>
                    <AppText weight="bold" size={12}>
                      {c.author.name}
                    </AppText>{' '}
                    · {c.ago}
                  </AppText>
                  <AppText size={15}>{c.body}</AppText>
                </View>
              </Pressable>
            ))
          )}
        </ScrollView>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 }}>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Add a comment"
          placeholderTextColor={colors.sage}
          maxLength={280}
          returnKeyType="send"
          onSubmitEditing={send}
          style={styles.input}
        />
        <Squishy onPress={send} disabled={posting || !text.trim()} squish={0.88} accessibilityRole="button" accessibilityLabel="Post comment" style={[styles.send, !text.trim() && { opacity: 0.5 }]}>
          {posting ? <ActivityIndicator color={colors.onPrimary} /> : <Ionicons name="arrow-up" size={20} color={colors.onPrimary} />}
        </Squishy>
      </View>
      <ErrorMessage error={error} />
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  bubble: { flex: 1, gap: 2, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: colors.surface, ...squircle(14) },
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
  send: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, ...squircle(radius.input) },
}));
