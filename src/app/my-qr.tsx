import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { GroupQR } from '@/components/groups/GroupLinkCard';
import { PillButton } from '@/components/PillButton';
import { Squishy } from '@/components/Squishy';
import { BackButton } from '@/components/IconButton';
import { Button } from '@/components/Button';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { PersonLink } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { makeStyles, size, spacing, squircle, useColors } from '@/constants/theme';
import { getGroupLink, getMyGroups, getMyProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inviteLink, shareGroupInvite, shareInvite } from '@/lib/invite';
import { useApi } from '@/lib/useApi';
import type { Group } from '@/types';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

// "My QR": your code for a friend to scan with their phone's camera (it opens your Add-friend page),
// and next to it, your groups' codes (they open the group's invite: /join/<code>).
export default function MyQR() {
  const colors = useColors();
  const styles = useStyles();
  const { user } = useAuth();
  const me = useApi(() => getMyProfile(), [], 'my-profile');
  const username = me.data?.username;
  const groups = useApi(getMyGroups, [], 'my-groups');
  const shareable = (groups.data ?? []).filter((g) => g.myStatus === 'member' && g.canInvite);
  const [showing, setShowing] = useState<string | null>(null); // a group's id; null = yours
  const group = shareable.find((g) => g.id === showing);

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <BackButton />
      <AppText weight="bold" size={size.logo}>
        My QR
      </AppText>

      {/* whose code: yours, or one of your groups' */}
      {shareable.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          <Chip label="You" on={!group} onPress={() => setShowing(null)} />
          {shareable.map((g) => (
            <Chip key={g.id} label={g.name} on={group?.id === g.id} onPress={() => setShowing(g.id)} />
          ))}
        </ScrollView>
      )}

      {group ? (
        <GroupCode group={group} />
      ) : me.error ? (
        <ErrorMessage error={me.error} onRetry={me.reload} />
      ) : !username || !user ? (
        <ActivityIndicator color={colors.forest} />
      ) : (
        <>
          <View style={styles.codeCard}>
            <PersonLink person={{ id: user.id, username, name: me.data?.name || user.name, isYou: true }} style={styles.who}>
              <ProfilePhoto url={me.data?.avatarUrl} size={44} />
              <View style={{ flexShrink: 1 }}>
                <AppText weight="bold" size={20} numberOfLines={1}>
                  {me.data?.name || user.name}
                </AppText>
                {me.data?.username && (
                  <AppText weight="semibold" size={14} color={colors.mutedStrong}>
                    @{me.data.username}
                  </AppText>
                )}
              </View>
            </PersonLink>
            {/* always dark on white, so cameras read it in dark mode too */}
            <View style={styles.codeBox}>
              <QRCode value={inviteLink(username)} size={220} color="#183C30" backgroundColor="#FFFFFF" />
            </View>
            <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              Friends scan this with their phone’s camera to add you.
            </AppText>
          </View>
          <Button outline title="Share invite link" icon="share-outline" onPress={() => shareInvite(username).catch(() => {})} />
        </>
      )}
    </Screen>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <PillButton tone={on ? 'primary' : 'plain'} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={styles.chip}>
      <AppText weight="semibold" size={14} color={on ? colors.onPrimary : colors.forest} numberOfLines={1}>
        {label}
      </AppText>
    </PillButton>
  );
}

// A group's code: scanning it opens the group's invite, where they can join (or ask to)
function GroupCode({ group }: { group: Group }) {
  const colors = useColors();
  const styles = useStyles();
  const link = useApi(() => getGroupLink(group.id), [group.id], 'group-link');
  return (
    <>
      <View style={styles.codeCard}>
        <Squishy onPress={() => router.push({ pathname: '/group/[id]', params: { id: group.id } })} squish={0.97} accessibilityRole="link" style={styles.who}>
          <GroupAvatar group={group} size={44} onCard />
          <View style={{ flexShrink: 1 }}>
            <AppText weight="bold" size={20} numberOfLines={1}>
              {group.name}
            </AppText>
            <AppText weight="semibold" size={14} color={colors.mutedStrong}>
              Group · {group.memberCount} {group.memberCount === 1 ? 'person' : 'people'}
            </AppText>
          </View>
        </Squishy>
        {link.data ? (
          <GroupQR code={link.data} size={220} />
        ) : link.error ? (
          <ErrorMessage error={link.error} onRetry={link.reload} />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ height: 248 }} />
        )}
        <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
          {group.joinMode === 'open'
            ? `Scan with a phone’s camera to join ${group.name}.`
            : `Scan with a phone’s camera to ask to join ${group.name}.`}
        </AppText>
      </View>
      {link.data && <Button outline title="Share group link" icon="share-outline" onPress={() => shareGroupInvite(group.name, link.data!).catch(() => {})} />}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: { height: 36, maxWidth: 200, justifyContent: 'center', paddingHorizontal: 14 },
  codeCard: { alignItems: 'center', gap: 16, padding: spacing.card, ...squircle(22), backgroundColor: colors.surface },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  codeBox: { padding: 14, ...squircle(16), backgroundColor: '#FFFFFF' },
}));
