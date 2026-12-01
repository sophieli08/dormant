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
        const color = focused ? colors.white : colors.forest;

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
            style={[styles.tab, { paddingBottom: Math.max(insets.bottom, 10) }, focused && styles.active]}
          >
            <Ionicons name={focused ? activeIcon : inactiveIcon} size={26} color={color} />
            <AppText weight="semibold" size={12} color={color}>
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
    justifyContent: 'space-around',
    paddingTop: 5,
    backgroundColor: colors.white,
    borderTopWidth: 0.5,
    borderTopColor: colors.border,
  },
  tab: {
    width: 86,
    alignItems: 'center',
    gap: 2,
    paddingTop: 10,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
  },
  active: { backgroundColor: colors.forest },
});