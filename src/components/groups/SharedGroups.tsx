import { AppText } from '@/components/AppText';
import Ionicons from '@/components/Ionicons';
import { useColors } from '@/constants/theme';
import { getSharedGroups } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { router } from 'expo-router';
import { Fragment } from 'react';
import { View } from 'react-native';

// On someone's profile: "In bome and CIS 1200 crew with you", each group a link to its page.
// Nothing when you share none.
export function SharedGroups({ userId, center = false }: { userId: string; center?: boolean }) {
  const colors = useColors();
  const groups = useApi(() => getSharedGroups(userId), [userId], 'shared-groups');
  const list = groups.data ?? [];
  if (list.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, justifyContent: center ? 'center' : 'flex-start' }}>
      <Ionicons name="people" size={15} color={colors.mutedStrong} aria-hidden />
      <AppText size={14} color={colors.mutedStrong} style={{ flexShrink: 1, textAlign: center ? 'center' : 'left' }}>
        In{' '}
        {list.map((g, i) => (
          <Fragment key={g.id}>
            {i > 0 && (i === list.length - 1 ? ' and ' : ', ')}
            <AppText
              weight="semibold"
              size={14}
              color={colors.mutedStrong}
              onPress={() => router.push({ pathname: '/group/[id]', params: { id: g.id } })}
              accessibilityRole="link"
            >
              {g.name}
            </AppText>
          </Fragment>
        ))}{' '}
        with you
      </AppText>
    </View>
  );
}
