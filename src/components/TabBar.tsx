import { ActiveSessionBar } from '@/components/ActiveSessionBar';
import { Glass, glassShadow } from '@/components/Glass';
import { makeStyles, useColors } from '@/constants/theme';
import { useCurrentSession } from '@/lib/currentSession';
import { expandTabBar, tabBarCompact } from '@/lib/tabBarScroll';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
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

const SLIDE = { duration: 180, easing: Easing.out(Easing.cubic) };

// Floating frosted-glass pill. Tap a tab, or slide your finger along the bar:
// the highlight follows your finger and settles on release at the nearest tab.
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const styles = useStyles();
  const count = state.routes.length;
  const x = useSharedValue(state.index * STEP); // where the highlight is (0 = first tab)
  const ignoreClick = useSharedValue(false);
  const dragging = useSharedValue(0); // 1 while your finger is on the bar

  const active = useCurrentSession();
  useEffect(() => {
    if (!dragging.get()) x.set(withTiming(state.index * STEP, SLIDE));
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
    onBegin: () => ignoreClick.set(false),
    onActivate: () => {
      ignoreClick.set(true);
      dragging.set(1);
    },
    onUpdate: (e) => {
      const target = Math.min(Math.max(e.x - PAD - TAB_W / 2, 0), (count - 1) * STEP);
      x.set(target);
    },
    onDeactivate: (event) => {
      const index = event.canceled ? state.index : Math.min(Math.max(Math.round(x.get() / STEP), 0), count - 1);
      x.set(withTiming(index * STEP, SLIDE));
      dragging.set(0);
      if (event.canceled) ignoreClick.set(false);
      if (!event.canceled) scheduleOnRN(selectTab, index); // navigation must run on the normal JavaScript thread
    },
  });

  // The highlight blob
  const blobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
  }));

  // Shrink when scrolling down (see src/lib/tabBarScroll.ts)
  const scale = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [1, 0.95] });
  const translateY = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [0, 3] });
  const opacity = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [1, 0.97] });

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
              <Reanimated.View pointerEvents="none" style={[styles.blob, blobStyle]} />
              {state.routes.map((route, index) => {
                const focused = state.index === index;
                const [activeIcon, inactiveIcon] = icons[route.name as keyof typeof icons];
                return (
                  <Tab
                    key={route.key}
                    icon={focused ? activeIcon : inactiveIcon}
                    focused={focused}
                    label={descriptors[route.key].options.title ?? route.name}
                    onPress={() => {
                      // Pointer capture sends a click to the starting tab after a drag.
                      if (!ignoreClick.get()) selectTab(index);
                      ignoreClick.set(false);
                    }}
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

// Keep each icon anchored while the highlight moves.
function Tab({
  icon,
  focused,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  focused: boolean;
  label: string;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityLabel={label}
      aria-selected={focused}
      style={styles.tab}
    >
      <Ionicons name={icon} size={25} color={focused ? colors.forest : colors.mutedStrong} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  column: { alignItems: 'center', gap: 8 },
  shadow: { borderRadius: 999, ...glassShadow },
  pill: {
    flexDirection: 'row',
    gap: GAP,
    padding: PAD,
    borderRadius: TAB_H / 2 + PAD, // concentric with the highlight: (24 + 6) − 6 gap = 24
  },
  blob: {
    position: 'absolute',
    top: PAD,
    left: PAD,
    width: TAB_W,
    height: TAB_H,
    borderRadius: TAB_H / 2,
    backgroundColor: colors.glassHighlight,
  },
  tab: { width: TAB_W, height: TAB_H, alignItems: 'center', justifyContent: 'center' },
}));
