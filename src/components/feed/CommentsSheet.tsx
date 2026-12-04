import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { IconButton } from '@/components/IconButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { addPostComment, deletePostComment, getPostComments } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import type { FeedPost } from '@/types';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';

// Just what the sheet needs from a post, so the Friends tab's Comments card can open one too
export type CommentsPost = { session: Pick<FeedPost['session'], 'id'>; author: Pick<FeedPost['author'], 'id' | 'name' | 'isYou'> };
type Props = { post: CommentsPost; visible: boolean; onClose: () => void; onChanged?: (count: number) => void };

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
      onChanged?.(list.length + 1);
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
      onChanged?.(Math.max(0, list.length - 1));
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
              <View key={c.id} style={styles.row}>
                <PersonAvatar id={c.author.id} name={c.author.name} source={c.author.avatar} isYou={c.isYou} size={32} plain />
                <View style={styles.bubble}>
                  <AppText size={12} color={colors.mutedStrong}>
                    <PersonName person={{ ...c.author, isYou: c.isYou }} weight="bold" size={12} />{' '}
                    · {c.ago}
                  </AppText>
                  <Pressable onLongPress={c.canDelete ? () => remove(c.id) : undefined} accessibilityHint={c.canDelete ? 'Hold to delete' : undefined}>
                    <AppText size={15}>{c.body}</AppText>
                  </Pressable>
                </View>
              </View>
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
        <IconButton icon="arrow-up" label="Post comment" onPress={send} busy={posting} disabled={!text.trim()} />
      </View>
      <ErrorMessage error={error} />
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start' },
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
}));
