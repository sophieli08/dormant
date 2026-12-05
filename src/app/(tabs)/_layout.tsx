import { StillStudying } from '@/components/StillStudying';
import { TabBar } from '@/components/TabBar';
import { useColors } from '@/constants/theme';
import { Tabs } from 'expo-router';

export default function TabsLayout() {
  const colors = useColors();
  return (
    <>
      {/* cream behind every tab, so switching tabs never shows the router's default grey */}
      <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.cream } }}>
        <Tabs.Screen name="index" options={{ title: 'Home' }} />
        <Tabs.Screen name="explore" options={{ title: 'Explore' }} />
        <Tabs.Screen name="sessions" options={{ title: 'Sessions' }} />
        <Tabs.Screen name="friends" options={{ title: 'Friends' }} />
      </Tabs>
      <StillStudying />
    </>
  );
}