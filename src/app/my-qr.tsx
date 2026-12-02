import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { Screen } from '@/components/Screen';
import { SegmentedControl } from '@/components/SegmentedControl';
import { makeStyles, size, squircle, useColors } from '@/constants/theme';
import { getMyProfile } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inviteLink, personIdFromLink, shareInvite } from '@/lib/invite';
import { useApi } from '@/lib/useApi';
import Ionicons from '@expo/vector-icons/Ionicons';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Linking, Platform, Pressable, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';

type Tab = 'mine' | 'scan';

// "My QR": show your code for a friend to scan, or scan theirs.
export default function MyQR() {
  const colors = useColors();
  const styles = useStyles();
  const { user } = useAuth();
  const me = useApi(() => getMyProfile());
  const [tab, setTab] = useState<Tab>('mine');

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 18 }}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start' }} accessibilityRole="button" accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={28} color={colors.forest} />
      </Pressable>
      <AppText weight="bold" size={size.logo}>
        My QR
      </AppText>

      {Platform.OS !== 'web' && (
        <SegmentedControl<Tab>
          options={[
            { value: 'mine', label: 'My code' },
            { value: 'scan', label: 'Scan' },
          ]}
          value={tab}
          onChange={setTab}
        />
      )}

      {tab === 'mine' || Platform.OS === 'web' ? (
        user && (
          <>
            <View style={styles.codeCard}>
              <View style={styles.who}>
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
              </View>
              {/* always dark on white, so cameras read it in dark mode too */}
              <View style={styles.codeBox}>
                <QRCode value={inviteLink(user.id)} size={220} color="#183C30" backgroundColor="#FFFFFF" />
              </View>
              <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
                Friends scan this in Dormant (Add friends → My QR → Scan) to add you.
              </AppText>
            </View>
            <Button outline title="Share invite link" icon="share-outline" onPress={() => shareInvite(user.id).catch(() => {})} />
          </>
        )
      ) : (
        <Scanner />
      )}
    </Screen>
  );
}

// Camera that looks for a Dormant QR code and opens that person's page
function Scanner() {
  const colors = useColors();
  const styles = useStyles();
  const [permission, requestPermission] = useCameraPermissions();
  const [notOurs, setNotOurs] = useState(false);
  const handled = useRef(false); // the camera reports the same code many times a second

  if (!permission) return null; // still checking

  if (!permission.granted) {
    return (
      <View style={{ gap: 12 }}>
        <AppText color={colors.mutedStrong}>Dormant needs the camera to scan a friend’s code.</AppText>
        {permission.canAskAgain ? (
          <Button title="Allow camera" icon="camera-outline" onPress={requestPermission} />
        ) : (
          <Button outline title="Open Settings" icon="settings-outline" onPress={() => Linking.openSettings()} />
        )}
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <View style={styles.camera}>
        <CameraView
          style={{ flex: 1 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
          onBarcodeScanned={({ data }) => {
            if (handled.current) return;
            const id = personIdFromLink(data);
            if (!id) return setNotOurs(true);
            handled.current = true;
            router.replace({ pathname: '/add-friend/[id]', params: { id } });
          }}
        />
      </View>
      <AppText size={14} color={notOurs ? colors.error : colors.mutedStrong} style={{ textAlign: 'center' }}>
        {notOurs ? 'That’s not a Dormant code. Point at your friend’s My QR screen.' : 'Point the camera at your friend’s My QR screen.'}
      </AppText>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  codeCard: { alignItems: 'center', gap: 16, padding: 20, ...squircle(22), backgroundColor: colors.surface },
  who: { flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'stretch' },
  codeBox: { padding: 14, ...squircle(16), backgroundColor: '#FFFFFF' },
  camera: { height: 340, overflow: 'hidden', ...squircle(22), backgroundColor: colors.pine },
}));
