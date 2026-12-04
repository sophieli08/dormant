import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { Button } from '@/components/Button';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { PersonLink } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { makeStyles, size, squircle, useColors } from '@/constants/theme';
import { getMyProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inviteLink, shareInvite } from '@/lib/invite';
import { useApi } from '@/lib/useApi';
import { View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

// "My QR": your code for a friend to scan with their phone's camera (it opens your Add-friend page).
export default function MyQR() {
  const colors = useColors();
  const styles = useStyles();
  const { user } = useAuth();
  const me = useApi(() => getMyProfile(), [], 'my-profile');

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 18 }}>
      <BackButton />
      <AppText weight="bold" size={size.logo}>
        My QR
      </AppText>

      {user && (
        <>
          <View style={styles.codeCard}>
            <PersonLink person={{ id: user.id, name: me.data?.name || user.name, isYou: true }} style={styles.who}>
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
              <QRCode value={inviteLink(user.id)} size={220} color="#183C30" backgroundColor="#FFFFFF" />
            </View>
            <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              Friends scan this with their phone’s camera to add you.
            </AppText>
          </View>
          <Button outline title="Share invite link" icon="share-outline" onPress={() => shareInvite(user.id).catch(() => {})} />
        </>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  codeCard: { alignItems: 'center', gap: 16, padding: 20, ...squircle(22), backgroundColor: colors.surface },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  codeBox: { padding: 14, ...squircle(16), backgroundColor: '#FFFFFF' },
}));
