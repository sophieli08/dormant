import { AppText } from '@/components/AppText';
import { DormantLogo } from '@/components/DormantMark';
import { GlassButton } from '@/components/GlassButton';
import { MessagesButton } from '@/components/messages/MessagesButton';
import { NotificationsButton } from '@/components/NotificationsButton';
import { ProfilePhoto } from '@/components/ProfilePhoto';
import { desktopLayout, makeStyles, screenPadding, useColors } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import { getMyProfile, getUnreadChats } from '@/lib/api';
import { useLiveMessages } from '@/lib/live';
import { useApi } from '@/lib/useApi';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, View, Platform } from 'react-native';

export const TOP_BAR_H = 68;

type Props = {
  tabs: { key: string; label: string }[];
  current: number;
  onSelect: (index: number) => void;
  onLockIn?: () => void; // the +: start a session (none while one is running)
};

// Computers and wide windows: the tabs as a bar across the top (logo, Home · Explore · Sessions ·
// Friends, then notifications, messages and your photo), the way websites are laid out. Phones keep
// the floating pill at the bottom (TabBar.tsx).
export function TopBar({ tabs, current, onSelect, onLockIn }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const unread = useApi(() => getUnreadChats());
  const profile = useApi(() => getMyProfile());
  const { reload: reloadUnread } = unread;
  const { reload: reloadProfile } = profile;
  useLiveMessages(reloadUnread);
  // switching tabs (back from a chat, a new photo on Profile): fresh counts and photo
  useEffect(() => {
    reloadUnread();
    reloadProfile();
  }, [current, reloadUnread, reloadProfile]);

  return (
    <View style={styles.bar}>
      <View style={styles.row}>
        <Pressable onPress={() => onSelect(0)} accessibilityRole="link" accessibilityLabel="dormant, Home">
          <DormantLogo size={22} />
        </Pressable>
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((tab, i) => (
            <Pressable
              key={tab.key}
              onPress={() => onSelect(i)}
              accessibilityRole="tab"
              aria-selected={i === current}
              accessibilityLabel={tab.label}
              style={({ hovered }: { hovered?: boolean }) => [styles.tab, i === current ? styles.tabOn : hovered && styles.tabHover]}
            >
              <AppText weight={i === current ? 'bold' : 'semibold'} size={15} style={i === current ? undefined : styles.tabOffText}>
                {tab.label}
              </AppText>
            </Pressable>
          ))}
        </View>
        <View style={styles.buttons}>
          {onLockIn && (
            <GlassButton onPress={onLockIn} label="Start a session" size={44}>
              <Ionicons name="add" size={26} color={colors.forest} />
            </GlassButton>
          )}
          <NotificationsButton size={44} />
          <MessagesButton unread={unread.data ?? 0} size={44} />
          <GlassButton onPress={() => router.push('/profile')} label="Your profile" size={46}>
            <ProfilePhoto url={profile.data?.avatarUrl} size={38} />
          </GlassButton>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: {
    position: Platform.OS === 'web' ? ('fixed' as 'absolute') : 'absolute', // the iOS app has no 'fixed'
    top: 0,
    left: 0,
    right: 0,
    height: TOP_BAR_H,
    zIndex: 10,
    backgroundColor: colors.cream,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  row: {
    flex: 1,
    width: '100%',
    maxWidth: desktopLayout.wide, // lines up with the pages (Screen.tsx: the same width, padding inside)
    alignSelf: 'center',
    paddingHorizontal: screenPadding,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
  },
  tabs: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  tab: { height: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center' },
  tabOn: { backgroundColor: colors.sageTint },
  tabHover: { backgroundColor: colors.line },
  tabOffText: { opacity: 0.7 },
  buttons: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 8 },
}));
