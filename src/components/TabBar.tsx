import { ActiveSessionBar } from '@/components/ActiveSessionBar';
import { Glass, glassShadow } from '@/components/Glass';
import { makeStyles, useColors } from '@/constants/theme';
import { getActiveSession } from '@/lib/api';
import { expandTabBar, tabBarCompact } from '@/lib/tabBarScroll';
import type { StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { SharedValue, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

// Icon for each tab: [when selected (filled), when not selected (outline)]
const icons = {
  index: ['home', 'home-outline'],
  explore: ['search', 'search-outline'],
  sessions: ['stats-chart', 'stats-chart-outline'],
  friends: ['people', 'people-outline'],
} as const;

// Layout of the pill (in points)
const TAB_W = 64; // width of one tab
const TAB_H = 48;
const GAP = 4;
const PAD = 6; // space between the pill's edge and the tabs
const STEP = TAB_W + GAP; // distance from one tab to the next

// A bouncy spring for the icon emphasis when the selected tab changes.
const SPRING = { damping: 18, stiffness: 200, mass: 0.8 };

// Floating tab bar. Tap a tab or slide along it to emphasize the icon under your finger.
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const styles = useStyles();
  const count = state.routes.length;
  const x = useSharedValue(state.index * STEP); // where icon emphasis is (0 = first tab)
  const dragging = useSharedValue(0); // 1 while your finger is on the bar

  // The running session, shown as a bar above the tabs. Checked again when you come back to the tabs
  // (e.g. after starting or ending a session) and when you switch tabs.
  const [active, setActive] = useState<StudySession | null>(null);
  const refreshActive = useCallback(() => {
    getActiveSession()
      .then(setActive)
      .catch(() => {}); // it's an extra: if it fails, just don't show the bar
  }, []);
  useFocusEffect(refreshActive);
  useEffect(refreshActive, [state.index, refreshActive]);

  // Follow the selected tab when it changes by tap or navigation.
  useEffect(() => {
    if (dragging.get() === 1) return;
    x.set(withSpring(state.index * STEP, SPRING));
  }, [state.index, x, dragging]);

  function selectTab(index: number) {
    const route = state.routes[index];
    const focused = state.index === index;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      expandTabBar();
      navigateToTab(route.key);
    }
  }

  // Slide gesture. These functions run on the animation thread ('worklets'), so they're smooth.
  const pan = usePanGesture({
    activeOffsetX: [-6, 6], // a sideways slide of 6pt starts it; shorter touches stay taps
    onActivate: () => {
      dragging.set(1);
    },
    onUpdate: (e) => {
      const target = Math.min(Math.max(e.x - PAD - TAB_W / 2, 0), (count - 1) * STEP);
      x.set(withSpring(target, { damping: 20, stiffness: 400 })); // follows the finger with a tiny lag
    },
    onDeactivate: () => {
      const index = Math.min(Math.max(Math.round(x.get() / STEP), 0), count - 1);
      x.set(withSpring(index * STEP, SPRING));
      dragging.set(0);
      scheduleOnRN(selectTab, index); // navigation must run on the normal JavaScript thread
    },
  });

  // Shrink when scrolling down (see src/lib/tabBarScroll.ts)
  const scale = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] });
  const translateY = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [0, 8] });
  const opacity = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] });

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom - 14, 6) }]}>
      <Animated.View style={[styles.column, { opacity, transform: [{ translateY }, { scale }] }]}>
        {/* not on Home: Home shows the bigger locked-in card instead */}
        {active && state.routes[state.index].name !== 'index' && (
          <ActiveSessionBar session={active} width={count * TAB_W + (count - 1) * GAP + PAD * 2} />
        )}
        <GestureDetector gesture={pan}>
          <View collapsable={false} style={styles.shadow}>
            <Glass style={styles.pill}>
              {state.routes.map((route, index) => {
                const focused = state.index === index;
                const [activeIcon, inactiveIcon] = icons[route.name as keyof typeof icons];
                return (
                  <Tab
                    key={route.key}
                    index={index}
                    x={x}
                    icon={focused ? activeIcon : inactiveIcon}
                    focused={focused}
                    label={descriptors[route.key].options.title ?? route.name}
                    onPress={() => selectTab(index)}
                  />
                );
              })}
            </Glass>
          </View>
        </GestureDetector>
      </Animated.View>
    </View>
  );
}

// The nearest icon grows and brightens as your finger moves across the tabs.
function Tab({
  index,
  x,
  icon,
  focused,
  label,
  onPress,
}: {
  index: number;
  x: SharedValue<number>;
  icon: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const iconStyle = useAnimatedStyle(() => {
    const distance = Math.abs(x.get() - index * STEP) / STEP;
    const emphasis = Math.max(0, 1 - distance);
    return { opacity: 0.7 + 0.3 * emphasis, transform: [{ scale: 1 + 0.12 * emphasis }] };
  });

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      style={styles.tab}
    >
      <Reanimated.View style={iconStyle}>
        <Ionicons name={icon} size={26} color={colors.forest} />
      </Reanimated.View>
    </Pressable>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  column: { alignItems: 'center', gap: 8 },
  shadow: { borderRadius: 999, ...glassShadow },
  pill: {
    flexDirection: 'row',
    gap: GAP,
    padding: PAD,
    borderRadius: TAB_H / 2 + PAD,
  },
  tab: { width: TAB_W, height: TAB_H, alignItems: 'center', justifyContent: 'center' },
}));
