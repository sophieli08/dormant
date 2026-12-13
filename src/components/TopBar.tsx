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
import { Link, router, usePathname } from 'expo-router';
import { useCurrentSession } from '@/lib/currentSession';
import { useWatchNotifications } from '@/lib/notifications';
import { showLockIn } from '@/lib/lockInRequest';
import { useAuth } from '@/lib/auth';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';

const tabs = [
  { path: '/', label: 'Home' },
  { path: '/explore', label: 'Explore' },
  { path: '/sessions', label: 'Sessions' },
  { path: '/friends', label: 'Friends' },
] as const;

export function AccountTopBar({ setup }: { setup: boolean }) {
  const styles = useStyles();
  const { signOut } = useAuth();
  return (
    <View style={styles.bar} accessibilityRole="navigation">
      <View style={styles.row}>
        <DormantLogo size={22} />
        <View style={styles.buttons}>
          {setup ? (
            <Pressable onPress={signOut} accessibilityRole="button" style={styles.tab}><AppText>Sign out</AppText></Pressable>
          ) : (
            <>
              <Link href="/login" asChild><Pressable style={styles.tab}><AppText>Log in</AppText></Pressable></Link>
              <Link href="/signup" asChild><Pressable style={styles.tab}><AppText>Sign up</AppText></Pressable></Link>
            </>
          )}
        </View>
      </View>
    </View>
  );
}

export function TopBar() {
  const pathname = usePathname();
  const active = useCurrentSession();
  useWatchNotifications();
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
  }, [pathname, reloadUnread, reloadProfile]);

  return (
    <View style={styles.bar} accessibilityRole="navigation">
      <View style={styles.row}>
        <Link href="/" asChild>
          <Pressable accessibilityLabel="dormant, Home"><DormantLogo size={22} /></Pressable>
        </Link>
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((tab) => (
            <Link href={tab.path} key={tab.path} asChild>
              <Pressable
                accessibilityRole="tab"
                aria-selected={pathname === tab.path}
                accessibilityLabel={tab.label}
              >
                {(state) => (
                  <View style={[styles.tab, pathname === tab.path ? styles.tabOn : 'hovered' in state && state.hovered === true && styles.tabHover]}>
                    <AppText weight={pathname === tab.path ? 'bold' : 'semibold'} size={15} style={pathname === tab.path ? undefined : styles.tabOffText}>
                      {tab.label}
                    </AppText>
                  </View>
                )}
              </Pressable>
            </Link>
          ))}
        </View>
        <View style={styles.buttons}>
          {!active && (
            <GlassButton onPress={() => { router.navigate('/'); showLockIn(); }} label="Start a session" size={44}>
              <Ionicons name="add" size={26} color={colors.forest} />
            </GlassButton>
          )}
          <NotificationsButton size={44} />
          <MessagesButton unread={unread.data ?? 0} size={44} />
          <GlassButton onPress={() => router.navigate('/profile')} label="Your profile" size={46}>
            <ProfilePhoto url={profile.data?.avatarUrl} size={38} />
          </GlassButton>
        </View>
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: {
    height: 68,
    flexShrink: 0,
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
