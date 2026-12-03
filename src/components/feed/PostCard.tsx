import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Squishy } from '@/components/Squishy';
import { TopicChips } from '@/components/Topics';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { dayLabel, sessionDuration, timeLabel } from '@/lib/format';
import type { FeedPost } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CommentsSheet } from './CommentsSheet';
import { FeedTimelapse } from './FeedTimelapse';

export function PostCard({ post, localTimelapse, feedActive }: { post: FeedPost; localTimelapse?: boolean; feedActive: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const [commenting, setCommenting] = useState(false);
  const [edited, setEdited] = useState<{ count: number; original: number }>();
  const comments = edited?.original === post.comments ? edited.count : post.comments;
  const s = post.session;
  const shared = !!s.sharedFrames;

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
              <AppText weight="bold" size="body">{s.spot.name}</AppText>
              <AppText size="caption" color={colors.mutedStrong}>
                {sessionDuration(s)} · {dayLabel(s.startedAt)}, {timeLabel(s.startedAt)}
              </AppText>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.sage} />
          </Pressable>
        </View>
      ) : (
        <View style={styles.header}>
          <PersonAvatar id={post.author.id} source={post.author.avatar} name={post.author.name} size={40} />
          <View style={styles.metadata}>
            <PersonName person={post.author} weight="bold" size="body" numberOfLines={1} />
            <AppText size="caption" color={colors.mutedStrong} numberOfLines={1}>
              {s.spot.name} · {sessionDuration(s)}
            </AppText>
          </View>
          <AppText size="caption" color={colors.sage}>{post.ago}</AppText>
        </View>
      )}

      {(shared || localTimelapse) && <FeedTimelapse post={post} active={feedActive && !commenting} />}
      {s.topics.length > 0 && <TopicChips topics={s.topics} />}

      {shared && (
        <>
          <Squishy onPress={() => setCommenting(true)} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.comments}>
            <Ionicons name="chatbubble-outline" size={18} color={colors.forest} />
            <AppText weight="semibold" size="caption">
              {comments === 0 ? 'Add a comment' : comments === 1 ? '1 comment' : `${comments} comments`}
            </AppText>
          </Squishy>
          <CommentsSheet post={post} visible={commenting} onClose={() => setCommenting(false)} onChanged={(count) => setEdited({ count, original: post.comments })} />
        </>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 12, padding: 12, backgroundColor: colors.surface, ...squircle(22) },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  metadata: { flex: 1 },
  comments: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
}));
