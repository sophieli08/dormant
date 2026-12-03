import { AppText } from '@/components/AppText';
import { screenPadding, useColors } from '@/constants/theme';
import { onScrollForTabBar, TAB_BAR_SPACE } from '@/lib/tabBarScroll';
import { attachPullToRefresh, REFRESH_DISTANCE } from '@/lib/webPullToRefresh';
import { useFocusEffect } from 'expo-router';
import { ComponentRef, ReactNode, useCallback, useEffect, useRef, useState } from 'react';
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
};

// Pages settle in during navigation with a quick fade and a small lift, on the same curve as
// the sheets. The splash overlay handles the first reveal on startup.
// It starts most of the way visible, so nothing waits on it and it never looks blank.
const SETTLE = { duration: 340, easing: Easing.bezier(0.32, 0.72, 0, 1) };
const LIFT = 10; // points it rises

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

export function Screen({ children, scroll = false, tab = false, transparent = false, style, onRefresh, refreshing = false }: Props) {
  const colors = useColors();
  const settle = useSettleIn();
  const scrollView = useRef<ComponentRef<typeof ScrollView>>(null);
  const [pull, setPull] = useState(0);
  const refresh = useRef({ onRefresh, refreshing });
  const canPull = scroll && !!onRefresh;

  useEffect(() => {
    refresh.current = { onRefresh, refreshing };
  }, [onRefresh, refreshing]);

  useEffect(() => {
    if (!canPull) return;
    const node: unknown = scrollView.current?.getScrollableNode();
    if (!(node instanceof HTMLElement)) return;
    return attachPullToRefresh(node, () => !refresh.current.refreshing, setPull, () => refresh.current.onRefresh?.());
  }, [canPull]);

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: transparent ? 'transparent' : colors.cream }} edges={['top']}>
      <Reanimated.View style={[{ flex: 1 }, settle]}>
        {scroll ? (
          <ScrollView
            ref={scrollView}
            contentContainerStyle={[{ paddingHorizontal: screenPadding, paddingBottom: tab ? TAB_BAR_SPACE : 24, gap: 16 }, style]}
            onScroll={tab ? onScrollForTabBar : undefined}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1, paddingHorizontal: screenPadding, gap: 16 }, style]}>{children}</View>
        )}
        {canPull && (refreshing || pull >= 12) && (
          <View
            pointerEvents="none"
            accessibilityLiveRegion="polite"
            style={{
              position: 'absolute', alignSelf: 'center', top: refreshing ? 8 : Math.min(8, pull / 2 - 24),
              flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 7,
              borderRadius: 20, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line,
            }}
          >
            {refreshing && <ActivityIndicator size="small" color={colors.forest} />}
            <AppText size={13} weight="semibold">
              {refreshing ? 'Refreshing…' : pull >= REFRESH_DISTANCE ? 'Release to refresh' : 'Pull to refresh'}
            </AppText>
          </View>
        )}
      </Reanimated.View>
    </SafeAreaView>
  );
}
