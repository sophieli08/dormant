import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { CommentsThread } from '@/components/feed/CommentsThread';
import { PostCard } from '@/components/feed/PostCard';
import { BackButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { makeStyles, useColors } from '@/constants/theme';
import { getPost } from '@/lib/api';
import { refreshNotifications } from '@/lib/notifications';
import { slide, useSlideTarget } from '@/lib/slide';
import { useApi } from '@/lib/useApi';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

// One timelapse post on its own page, like opening a post from Instagram's notifications: the
// video (with its reactions) and its comments underneath, with the comment you came for scrolled
// to and tinted. Slides in from the right, like a chat (src/lib/slide.ts).
//   /post/<session id>?comment=<comment id>
export default function PostPage() {
  useSlideTarget();
  const colors = useColors();
  const styles = useStyles();
  const { id, comment } = useLocalSearchParams<{ id: string; comment?: string }>();
  const post = useApi(() => getPost(id), [id], 'post');
  const back = () => slide('back', () => (router.canGoBack() ? router.back() : router.replace('/friends')));
  const p = post.data?.session.id === id ? post.data : undefined;
  const whose = p ? (p.author.isYou ? 'Your timelapse' : `${p.author.name.split(' ')[0]}’s timelapse`) : 'Timelapse';

  return (
    <Screen desktopWidth="detail" style={{ paddingTop: 8, gap: 0 }}>
      <View style={styles.header}>
        <BackButton onPress={back} />
        <AppText weight="bold" size={17} numberOfLines={1} style={{ flex: 1 }}>
          {whose}
        </AppText>
        {p && (
          <AppText size={13} color={colors.mutedStrong}>
            {p.ago}
          </AppText>
        )}
      </View>

      {post.error && !p ? (
        <View style={{ paddingTop: 16 }}>
          <ErrorMessage error={post.error} onRetry={post.reload} />
        </View>
      ) : !p ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 32 }} />
      ) : (
        <CommentsThread
          post={p}
          active
          highlight={comment ?? null}
          onChanged={() => void refreshNotifications()}
          scrollStyle={{ flex: 1 }}
          header={
            <View style={{ paddingTop: 12, gap: 4 }}>
              <PostCard post={p} feedActive commentsBelow />
              <AppText weight="bold" size={17} style={{ marginTop: 12 }}>
                Comments
              </AppText>
            </View>
          }
        />
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: colors.line },
}));
