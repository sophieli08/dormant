import { ActiveSessionBar } from '@/components/ActiveSessionBar';
import { Glass, glassShadow } from '@/components/Glass';
import { PostingPill } from '@/components/PostingPill';
import { TopBar } from '@/components/TopBar';
import { makeStyles, useColors, useDesktopLayout } from '@/constants/theme';
import { useWatchNotifications } from '@/lib/notifications';
import { useCurrentSession } from '@/lib/currentSession';
import { showLockIn } from '@/lib/lockInRequest';
import { Squishy } from '@/components/Squishy';
import { expandTabBar, tabBarCompact } from '@/lib/tabBarScroll';
import Ionicons from '@/components/Ionicons';
import type { BottomTabBarProps } from 'expo-router/tabs';
import { useEffect } from 'react';
import { Animated, Pressable, View, Platform } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Reanimated, { SharedValue, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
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

// A bouncy spring: overshoots a little, then settles (the "blob" feel)
const SPRING = { damping: 18, stiffness: 200, mass: 0.8 };

// Floating frosted-glass pill. Tap a tab, or slide your finger along the bar:
// the highlight follows your finger, stretching with your speed, and snaps to the nearest tab when you let go.
export function TabBar({ state, descriptors, emitter, navigateToTab, insets }: BottomTabBarProps) {
  const styles = useStyles();
  const count = state.routes.length;
  const x = useSharedValue(state.index * STEP); // where the highlight is (0 = first tab)
  const stretch = useSharedValue(1); // >1 = wider and flatter, like a moving blob
  const dragging = useSharedValue(0); // 1 while your finger is on the bar

  const ignoreClick = useSharedValue(false); // a drag ends with a stray click on the tab it started on
  const active = useCurrentSession(); // the running session, shown as a bar above the tabs
  const desktop = useDesktopLayout(); // wide windows: the tabs go across the top instead (TopBar.tsx)
  // keeps notifications live everywhere (the bell on Home shows the count)
  useWatchNotifications();

  // When the selected tab changes (tap, or switching in code), slide the highlight there with a wobble
  useEffect(() => {
    if (dragging.get() === 1) return;
    x.set(withSpring(state.index * STEP, SPRING));
    stretch.set(withSequence(withTiming(1.15, { duration: 90 }), withSpring(1, SPRING)));
  }, [state.index, x, stretch, dragging]);

  function selectTab(index: number) {
    const route = state.routes[index];
    const focused = state.index === index;
    const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!focused && !event.defaultPrevented) {
      expandTabBar();
      navigateToTab(route.key);
    }
  }

  // The +: back to Home's Lock in card, from anywhere down the feed or on another tab
  function lockIn() {
    const home = state.routes.findIndex((route) => route.name === 'index');
    if (home !== -1 && state.index !== home) selectTab(home);
    expandTabBar();
    showLockIn();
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
      x.set(withSpring(target, { damping: 20, stiffness: 400 })); // follows the finger with a tiny lag
      stretch.set(withSpring(1 + Math.min(Math.abs(e.velocityX) / 4000, 0.2))); // faster = stretchier
    },
    onDeactivate: () => {
      const index = Math.min(Math.max(Math.round(x.get() / STEP), 0), count - 1);
      x.set(withSpring(index * STEP, SPRING));
      stretch.set(withSpring(1, SPRING));
      dragging.set(0);
      scheduleOnRN(selectTab, index); // navigation must run on the normal JavaScript thread
    },
  });

  // The highlight blob
  const blobStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: x.get() },
      { scaleX: stretch.get() * (dragging.get() ? 1.06 : 1) },
      { scaleY: (2 - stretch.get()) * (dragging.get() ? 1.06 : 1) }, // wider → flatter
    ],
  }));

  // Shrink when scrolling down (see src/lib/tabBarScroll.ts)
  const scale = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [1, 0.86] });
  const translateY = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [0, 8] });
  const opacity = tabBarCompact.interpolate({ inputRange: [0, 1], outputRange: [1, 0.9] });

  if (desktop) {
    return (
      <>
        <TopBar
          tabs={state.routes.map((route) => ({ key: route.key, label: descriptors[route.key].options.title ?? route.name }))}
          current={state.index}
          onSelect={selectTab}
          onLockIn={active ? undefined : lockIn}
        />
        {/* what's going on still floats at the bottom: posting a timelapse, the session you're in */}
        <View pointerEvents="box-none" style={[styles.wrap, { bottom: 16 }]}>
          <View style={styles.column}>
            <PostingPill />
            {active && state.routes[state.index].name !== 'index' && <ActiveSessionBar session={active} width={360} />}
          </View>
        </View>
      </>
    );
  }

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom: Math.max(insets.bottom - 14, 6) }]}>
      <Animated.View style={[styles.column, { opacity, transform: [{ translateY }, { scale }] }]}>
        {/* a timelapse posting in the background (you left the recap) */}
        <PostingPill />
        {/* not on Home: Home shows the bigger locked-in card instead */}
        {active && state.routes[state.index].name !== 'index' && (
          <ActiveSessionBar session={active} width={count * TAB_W + (count - 1) * GAP + PAD * 2} />
        )}
        <View style={styles.row}>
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
                      index={index}
                      x={x}
                      icon={focused ? activeIcon : inactiveIcon}
                      focused={focused}
                      label={descriptors[route.key].options.title ?? route.name}
                      onPress={() => {
                        if (!ignoreClick.get()) selectTab(index);
                        ignoreClick.set(false);
                      }}
                    />
                  );
                })}
              </Glass>
            </View>
          </GestureDetector>
          {/* start a session: hidden while one runs (the bar above shows it) */}
          {!active && <LockInButton onPress={lockIn} />}
        </View>
      </Animated.View>
    </View>
  );
}

// The + beside the pill: same glass, same height
function LockInButton({ onPress }: { onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy onPress={onPress} accessibilityRole="button" accessibilityLabel="Start a session" hitSlop={6} glass style={styles.shadow}>
      <Glass style={styles.plus}>
        <Ionicons name="add" size={30} color={colors.forest} />
      </Glass>
    </Squishy>
  );
}

// One tab. Its icon grows as the highlight passes over it.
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
    const distance = Math.abs(x.get() - index * STEP) / STEP; // 0 = highlight right here, 1 = one tab away
    return { transform: [{ scale: 1 + 0.08 * Math.max(0, 1 - distance) }] };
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

const useStyles = makeStyles((colors) => ({
  // pinned to the browser window (fixed), not the app's box: if anything ever makes a page's box
  // taller than the window, the bar still sits at the bottom of the screen, never below it.
  // (The iOS app has no 'fixed': there the tabs' box is the screen, so 'absolute' is the same.)
  wrap: { position: Platform.OS === 'web' ? ('fixed' as 'absolute') : 'absolute', left: 0, right: 0, alignItems: 'center', zIndex: 10 },
  column: { alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  plus: { width: TAB_H + PAD * 2, height: TAB_H + PAD * 2, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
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
