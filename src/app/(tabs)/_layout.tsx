import { StillStudying } from '@/components/StillStudying';
import { DesktopTabActivity, TabBar } from '@/components/TabBar';
import { useColors, useDesktopLayout } from '@/constants/theme';
import { Tabs } from 'expo-router';

export default function TabsLayout() {
  const colors = useColors();
  const desktop = useDesktopLayout(); // wide windows: the tabs are a bar across the top, so the pages start below it
  return (
    <>
      {/* cream behind every tab, so switching tabs never shows the router's default grey */}
      <Tabs tabBar={(props) => desktop ? <DesktopTabActivity {...props} /> : <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.cream } }}>
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
        <Tabs.Screen name="sessions" options={{ title: 'Sessions' }} />
        <Tabs.Screen name="friends" options={{ title: 'Friends' }} />
      </Tabs>
      <StillStudying />
    </>
  );
}