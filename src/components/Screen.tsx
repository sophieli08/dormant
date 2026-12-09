import { desktopLayout, screenPadding, spacing, useColors, useDesktopLayout } from '@/constants/theme';
import { onScrollForTabBar, TAB_BAR_SPACE } from '@/lib/tabBarScroll';
import { tap } from '@/lib/haptics';
import { useKeyboardInset } from '@/lib/keyboard';
import { attachPullToRefresh } from '@/lib/webPullToRefresh';
import { ComponentRef, ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ActivityIndicator, Platform, RefreshControl, ScrollView, StyleProp, View, ViewStyle } from 'react-native';
import Reanimated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  scroll?: boolean;        // true = content can scroll
  tab?: boolean;           // true on the 4 tab screens: room for the floating tab bar + shrink it on scroll
  transparent?: boolean;   // true = no cream background (to show something behind, like the waves)
  style?: StyleProp<ViewStyle>;
  onRefresh?: () => void;  // scroll screens: pull down to reload (see usePullToRefresh)
  refreshing?: boolean;
  desktopWidth?: 'form' | 'detail' | 'wide';
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>; // scroll screens: to scroll it from the page (e.g. to a section)
};

const REFRESH_GAP = 36;
const SPINNER_SIZE = 14;
const PULL_SETTLE = { duration: 170, easing: Easing.out(Easing.cubic) };

export function Screen({ children, scroll = false, tab = false, transparent = false, style, onRefresh, refreshing = false, desktopWidth = 'detail', scrollRef }: Props) {
  const colors = useColors();
  const desktop = useDesktopLayout();
  const desktopFrame: ViewStyle | undefined = desktop
    ? { width: '100%', maxWidth: desktopLayout[desktopWidth], alignSelf: 'center', gap: desktopLayout.gap }
    : undefined;
  const scrollView = useRef<ComponentRef<typeof ScrollView>>(null);
  // iPhone app: a screen with a text box at the bottom (a chat, a post's comments) stops above the
  // keyboard (the website does this in keyboard.ts). The bottom edge already keeps clear of the home bar.
  const keyboard = useKeyboardInset();
  const insets = useSafeAreaInsets();
  const keyboardGap = Platform.OS === 'web' ? 0 : Math.max(0, keyboard - (tab ? 0 : insets.bottom));
  const pull = useSharedValue(0);
  const [pulling, setPulling] = useState(false);
  const refresh = useRef({ onRefresh, refreshing });
  const canPull = scroll && !!onRefresh;
  // The website draws its own pull-to-refresh (webPullToRefresh.ts); the iOS app uses iOS's own
  const webPull = canPull && Platform.OS === 'web';
  const nativePull = canPull && Platform.OS !== 'web';

  useLayoutEffect(() => {
    refresh.current = { onRefresh, refreshing };
  }, [onRefresh, refreshing]);

  useLayoutEffect(() => {
    pull.set(withTiming(webPull && refreshing ? REFRESH_GAP : 0, PULL_SETTLE));
  }, [webPull, pull, refreshing]);

  useEffect(() => {
    if (!webPull) return;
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
  }, [webPull, pull]);

  // The page moves down by its position, not a transform: in Safari, a transform puts the page on
  // its own layer while it moves, and the liquid-glass blur behind the Open/Focus switch and the
  // profile ring then smears over the buttons themselves.
  const pullStyle = useAnimatedStyle(() => ({ top: pull.get() }));
  const spinnerStyle = useAnimatedStyle(() => ({
    opacity: interpolate(pull.get(), [6, 22], [0, 1], 'clamp'),
    transform: [{ translateY: Math.max(0, (pull.get() - SPINNER_SIZE) / 2) }],
  }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: transparent ? 'transparent' : colors.cream }} edges={tab ? ['top'] : ['top', 'bottom']}>
      {/* tab screens: the floating tab bar keeps clear of the home bar itself; other screens (a
          chat's message box, a form's button) stop above it */}
      <View {...{ dataSet: { motion: 'page' } }} style={[{ flex: 1 }, desktop && { paddingTop: 16 }, webPull && { overflow: 'hidden' }]}>
        {scroll ? (
          <Reanimated.ScrollView
            ref={(node: ComponentRef<typeof ScrollView> | null) => {
              scrollView.current = node;
              if (scrollRef) scrollRef.current = node;
            }}
            style={pullStyle}
            contentContainerStyle={[{ paddingHorizontal: screenPadding, paddingBottom: tab ? TAB_BAR_SPACE : spacing.group, gap: spacing.section }, style, desktopFrame]}
            onScroll={tab ? onScrollForTabBar : undefined}
            scrollEventThrottle={16}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            automaticallyAdjustKeyboardInsets // iPhone app: scrolls what you're typing into view above the keyboard
            refreshControl={nativePull ? (
              <RefreshControl
                refreshing={refreshing}
                onRefresh={() => {
                  tap(); // a light buzz as it starts reloading
                  onRefresh?.();
                }}
                tintColor={colors.forest}
              />
            ) : undefined}
          >
            {children}
          </Reanimated.ScrollView>
        ) : (
          <View style={[{ flex: 1, paddingHorizontal: screenPadding, gap: spacing.section }, style, desktopFrame, keyboardGap > 0 && { marginBottom: keyboardGap }]}>{children}</View>
        )}
        {webPull && (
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
      </View>
    </SafeAreaView>
  );
}
