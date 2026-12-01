import { colors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from './AppText';

// Icon for each tab: [when selected, when not selected]
const icons = {
  index: ['home', 'home-outline'],
  explore: ['search', 'search-outline'],
  sessions: ['stats-chart', 'stats-chart-outline'],
  friends: ['people', 'people-outline'],
} as const;

export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  return (
    <View style={styles.bar}>
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        const title = descriptors[route.key].options.title;
        const [activeIcon, inactiveIcon] = icons[route.name as keyof typeof icons];

        function onPress() {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            style={[styles.tab, { paddingBottom: Math.max(insets.bottom, 10) }]}
          >
            {/* selected tab: white icon in a dark green rounded box */}
            <View style={[styles.iconBox, focused && styles.iconBoxActive]}>
              <Ionicons name={focused ? activeIcon : inactiveIcon} size={26} color={focused ? colors.white : colors.forest} />
            </View>
            <AppText weight={focused ? 'bold' : 'semibold'} size={13} color={colors.forest}>
              {title}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    backgroundColor: colors.white,
    borderTopWidth: 0.5,
    borderTopColor: colors.line,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4, paddingTop: 8 },
  iconBox: { width: 80, height: 54, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  iconBoxActive: { backgroundColor: colors.forest },
});
