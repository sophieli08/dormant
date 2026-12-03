import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Squishy } from '@/components/Squishy';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { TopicChips } from '@/components/Topics';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getSharedTimelapse } from '@/lib/api';
import { sessionDuration } from '@/lib/format';
import type { FeedPost } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, View } from 'react-native';
import { CommentsSheet } from './CommentsSheet';

// One post in the Feed: who, where and how long, their timelapse (a cover photo; tap ▶ to play it
// right here), what they worked on, and comments.
export function PostCard({ post }: { post: FeedPost }) {
  const colors = useColors();
  const styles = useStyles();
  const [frames, setFrames] = useState<string[]>();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<Error>();
  const [commenting, setCommenting] = useState(false);
  const [comments, setComments] = useState(post.comments);
  const s = post.session;

  async function play() {
    if (frames || loading) return;
    setLoading(true);
    setError(undefined);
    try {
      setFrames(await getSharedTimelapse(s.id));
    } catch (e) {
      setError(e as Error);
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.card}>
      {/* who, where, how long */}
      <View style={styles.header}>
        <PersonAvatar id={post.author.id} source={post.author.avatar} name={post.author.name} size={40} isYou={post.author.isYou} />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={16} numberOfLines={1}>
            {post.author.name}
          </AppText>
          <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
            {s.spot.name} · {sessionDuration(s)}
          </AppText>
        </View>
        <AppText size={12} color={colors.sage}>
          {post.ago}
        </AppText>
      </View>

      {/* the timelapse: cover photo until you tap play */}
      {frames ? (
        <TimelapsePlayer frames={frames} cover={post.cover} />
      ) : (
        <Pressable onPress={play} accessibilityRole="button" accessibilityLabel={`Play ${post.author.isYou ? 'your' : `${post.author.name.split(' ')[0]}'s`} timelapse`} style={styles.cover}>
          {post.cover && <Image source={{ uri: post.cover }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />}
          <View style={styles.playWrap}>
            {loading ? <ActivityIndicator color="#FFFFFF" size="large" /> : <Ionicons name="play-circle" size={72} color="rgba(255,255,255,0.92)" />}
          </View>
        </Pressable>
      )}
      <ErrorMessage error={error} />

      {s.topics.length > 0 && <TopicChips topics={s.topics} size={13} />}

      {/* comments */}
      <Squishy onPress={() => setCommenting(true)} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.comments}>
        <Ionicons name="chatbubble-outline" size={18} color={colors.forest} />
        <AppText weight="semibold" size={14}>
          {comments === 0 ? 'Add a comment' : comments === 1 ? '1 comment' : `${comments} comments`}
        </AppText>
      </Squishy>
      <CommentsSheet post={post} visible={commenting} onClose={() => setCommenting(false)} onChanged={setComments} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 12, backgroundColor: colors.surface, ...squircle(22) },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cover: { width: '100%', aspectRatio: 3 / 4, overflow: 'hidden', backgroundColor: colors.pine, ...squircle(16) },
  playWrap: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  comments: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
}));
