import { AccessibilityInfo, Animated, Easing, NativeScrollEvent, NativeSyntheticEvent, Platform } from 'react-native';

// Lets scrolling screens shrink the floating tab bar: scroll down → compact, scroll up → full size.
// 0 = full size, 1 = compact. The TabBar animates from this value.
export const tabBarCompact = new Animated.Value(0);

// Space to leave at the bottom of tab screens so the last item can scroll above the floating bar
// (and the "Studying at …" bar above it while a session runs: 44 + 8 gap)
export const TAB_BAR_SPACE = 172;

let lastY = 0;
let compact = false;

// Reduce Motion: the browser's setting, or in the iOS app the phone's (read once, then kept up to date)
let nativeReduceMotion = false;
if (Platform.OS !== 'web') {
  AccessibilityInfo.isReduceMotionEnabled().then((on) => { nativeReduceMotion = on; }, () => {});
  AccessibilityInfo.addEventListener('reduceMotionChanged', (on) => { nativeReduceMotion = on; });
}
const reduceMotion = () =>
  Platform.OS === 'web' ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : nativeReduceMotion;

function setCompact(next: boolean) {
  if (next === compact) return;
  compact = next;
  if (reduceMotion()) {
    tabBarCompact.setValue(next ? 1 : 0);
    return;
  }
  Animated.timing(tabBarCompact, {
    toValue: next ? 1 : 0, duration: 160, easing: Easing.out(Easing.cubic), useNativeDriver: true,
  }).start();
}

// Pass to a ScrollView/FlatList: onScroll={onScrollForTabBar} scrollEventThrottle={16}
export function onScrollForTabBar(e: NativeSyntheticEvent<NativeScrollEvent>) {
  const y = e.nativeEvent.contentOffset.y;
  const dy = y - lastY;
  lastY = y;
  if (y < 40) setCompact(false); // near the top: always full size
  else if (dy > 6) setCompact(true); // scrolling down
  else if (dy < -6) setCompact(false); // scrolling up
}

// Switching tabs starts the bar at full size again
export function expandTabBar() {
  lastY = 0;
  setCompact(false);
}
