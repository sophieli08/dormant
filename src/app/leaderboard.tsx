import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { LeaderboardCard } from '@/components/Leaderboard';
import { Screen } from '@/components/Screen';
import { size, useColors } from '@/constants/theme';
import { getLeaderboard, getMyProfile } from '@/lib/api';
import { useLiveSessions } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { View } from 'react-native';

// The full leaderboard: you and all your friends, this week's study hours (from "See all" on Friends).
export default function Leaderboard() {
  const colors = useColors();
  const board = useApi(() => getLeaderboard(), [], 'leaderboard');
  const me = useApi(() => getMyProfile(), [], 'my-profile'); // your real picture for the "You" row
  const refresh = usePullToRefresh([board, me]);
  useLiveSessions(board.reload); // a friend ends a session → hours update by themselves

  const count = board.data?.length;
  return (
    <Screen scroll style={{ paddingTop: 8, gap: 14 }} onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
      <BackButton />
      <View style={{ gap: 2 }}>
        <Heading mobileSize={size.logo}>
          Leaderboard
        </Heading>
        <AppText size={15} color={colors.mutedStrong}>
          {count ? `You and ${count - 1} ${count - 1 === 1 ? 'friend' : 'friends'} · study hours this week` : 'Study hours this week'}
        </AppText>
      </View>
      <LeaderboardCard board={board.data} error={board.error} onRetry={board.reload} myAvatarUrl={me.data?.avatarUrl} />
    </Screen>
  );
}
