import { desktopLayout, screenPadding, useColors, useDesktopLayout } from '@/constants/theme';
import { onScrollForTabBar, TAB_BAR_SPACE } from '@/lib/tabBarScroll';
import { tap } from '@/lib/haptics';
import { attachPullToRefresh } from '@/lib/webPullToRefresh';
import { useFocusEffect } from 'expo-router';
import { ComponentRef, ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleProp, View, ViewStyle } from 'react-native';
import Reanimated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  scroll?: boolean;        // true = content can scroll
  tab?: boolean;           // true on the 4 tab screens: room for the floating tab bar + shrink it on scroll
  transparent?: boolean;   // true = no cream background (to show something behind, like the waves)
  style?: StyleProp<ViewStyle>;
  onRefresh?: () => void;  // scroll screens: pull down to reload (see usePullToRefresh)
  refreshing?: boolean;
  desktopWidth?: 'form' | 'detail' | 'wide';
};

// Pages settle in during navigation with a quick fade and a small lift, on the same curve as
// the sheets. The splash overlay handles the first reveal on startup.
// It starts most of the way visible, so nothing waits on it and it never looks blank.
const SETTLE = { duration: 340, easing: Easing.bezier(0.32, 0.72, 0, 1) };
const LIFT = 10; // points it rises
const REFRESH_GAP = 36;
const SPINNER_SIZE = 14;
const PULL_SETTLE = { duration: 170, easing: Easing.out(Easing.cubic) };

export function useSettleIn() {
  // starts at the beginning (so the very first frame is already in place, not a flash of the
  // finished page), and goes back there whenever you leave, ready for the next time it's shown
  const p = useSharedValue(0);
  useFocusEffect(
    useCallback(() => {
      p.set(document.getElementById('boot') ? 1 : withTiming(1, SETTLE));
      return () => p.set(0);
    }, [p]),
  );
  return useAnimatedStyle(() => ({
    opacity: interpolate(p.get(), [0, 1], [0.35, 1]),
    transform: [{ translateY: (1 - p.get()) * LIFT }],
  }));
}

export function Screen({ children, scroll = false, tab = false, transparent = false, style, onRefresh, refreshing = false, desktopWidth = 'detail' }: Props) {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const desktopFrame: ViewStyle | undefined = desktop
    ? { width: '100%', maxWidth: desktopLayout[desktopWidth], alignSelf: 'center', gap: desktopLayout.gap }
    : undefined;
  const settle = useSettleIn();
  const scrollView = useRef<ComponentRef<typeof ScrollView>>(null);
  const pull = useSharedValue(0);
  const [pulling, setPulling] = useState(false);
  const refresh = useRef({ onRefresh, refreshing });
  const canPull = scroll && !!onRefresh;

  useLayoutEffect(() => {
    refresh.current = { onRefresh, refreshing };
  }, [onRefresh, refreshing]);

  useLayoutEffect(() => {
    pull.set(withTiming(canPull && refreshing ? REFRESH_GAP : 0, PULL_SETTLE));
  }, [canPull, pull, refreshing]);

  useEffect(() => {
    if (!canPull) return;
    const node: unknown = scrollView.current?.getScrollableNode();
    if (!(node instanceof HTMLElement)) return;
    return attachPullToRefresh(
      node,
      () => !refresh.current.refreshing,
      (distance) => {
        pull.set(distance > 0 ? Math.min(70, distance * 0.55) : withTiming(0, PULL_SETTLE));
        setPulling(distance > 0);
      },
      () => {
        tap(); // a light buzz as it starts reloading
        refresh.current.onRefresh?.();
      },
    );
  }, [canPull, pull]);

  // The page moves down by its position, not a transform: in Safari, a transform puts the page on
  // its own layer while it moves, and the liquid-glass blur behind the Open/Focus switch and the
  // profile ring then smears over the buttons themselves.
  const pullStyle = useAnimatedStyle(() => ({ top: pull.get() }));
  const spinnerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pull.get(), [6, 22], [0, 1], 'clamp'),
    transform: [{ translateY: Math.max(0, (pull.get() - SPINNER_SIZE) / 2) }],
  }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: transparent ? 'transparent' : colors.cream }} edges={['top']}>
      <Reanimated.View style={[{ flex: 1 }, desktop && { paddingTop: 16 }, canPull && { overflow: 'hidden' }, settle]}>
        {scroll ? (
          <Reanimated.ScrollView
            ref={scrollView}
            style={pullStyle}
            contentContainerStyle={[{ paddingHorizontal: screenPadding, paddingBottom: tab ? TAB_BAR_SPACE : 24, gap: 16 }, style, desktopFrame]}
            onScroll={tab ? onScrollForTabBar : undefined}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </Reanimated.ScrollView>
        ) : (
          <View style={[{ flex: 1, paddingHorizontal: screenPadding, gap: 16 }, style, desktopFrame]}>{children}</View>
        )}
        {canPull && (
          <Reanimated.View
            pointerEvents="none"
            aria-hidden={!refreshing}
            style={[{ position: 'absolute', alignSelf: 'center', top: 0 }, spinnerStyle]}
          >
            <ActivityIndicator
              size={SPINNER_SIZE}
              color={colors.forest}
              animating={pulling || refreshing}
              hidesWhenStopped={false}
              accessibilityLabel="Refreshing"
            />
          </Reanimated.View>
        )}
      </Reanimated.View>
    </SafeAreaView>
  );
}
