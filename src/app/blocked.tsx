import { AppText } from '@/components/AppText';
import { RevealText } from '@/components/Reveal';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Screen } from '@/components/Screen';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getBlocked, unblockUser, type BlockedPerson } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import { attempt } from '@/lib/attempt';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

// Profile → Blocked: the people you blocked, and Unblock. Unblocking doesn't make you friends again.
export default function Blocked() {
  const colors = useColors();
  const styles = useStyles();
  const blocked = useApi(() => getBlocked(), [], 'blocked-people');
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<Error>();

  async function unblock(p: BlockedPerson) {
    const first = p.name.split(' ')[0] || p.name;
    if (!(await confirm(`Unblock ${first}?`, `${first} will be able to add you again. You won't be friends until one of you adds the other.`, 'Unblock'))) return;
    setBusy(p.id);
    setError(undefined);
    await attempt(async () => {
      await unblockUser(p.id);
      blocked.reload();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setBusy(undefined);
    });
  }

  return (
    <Screen scroll desktopWidth="detail" style={{ paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <BackButton />
        <AppText weight="bold" size={20}>
          Blocked
        </AppText>
      </View>
      <AppText size={14} color={colors.mutedStrong}>
        People you block can’t add you or message you, and you won’t see their comments or their messages in groups you share. They aren’t told.
      </AppText>

      <ErrorMessage error={error} />
      {blocked.error ? (
        <ErrorMessage error={blocked.error} onRetry={blocked.reload} />
      ) : !blocked.data ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 32 }} />
      ) : blocked.data.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, marginTop: 48 }}>
          <Ionicons name="checkmark-circle-outline" size={40} color={colors.sage} />
          <RevealText weight="semibold" size={17}>
            You haven’t blocked anyone
          </RevealText>
          <RevealText delay={160} size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
            To block someone, open their page and tap ⋯.
          </RevealText>
        </View>
      ) : (
        <View style={styles.card}>
          {blocked.data.map((p, i) => (
            <View key={p.id} style={[styles.row, i > 0 && styles.divider]}>
              <PersonAvatar id={p.id} name={p.name} source={p.avatar} size={40} plain />
              <View style={{ flex: 1 }}>
                <AppText weight="semibold" size={16} numberOfLines={1}>{p.name}</AppText>
                {p.username && <AppText size={13} color={colors.mutedStrong}>@{p.username}</AppText>}
              </View>
              <Button outline title="Unblock" onPress={() => unblock(p)} loading={busy === p.id} disabled={!!busy && busy !== p.id} />
            </View>
          ))}
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { paddingHorizontal: 16, backgroundColor: colors.surface, ...squircle(22) },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
}));
