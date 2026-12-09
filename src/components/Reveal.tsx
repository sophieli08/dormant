// Text that comes in instead of just sitting there: when it first appears it rises a little and fades
// in. A heading comes in a word at a time (Heading.tsx); other lines come in whole (RevealText).
// With Reduce Motion on, it's simply there. Only on first appearance, never on later renders.
import { AppText } from '@/components/AppText';
import { Children, useEffect, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

const RISE = 10;          // px it rises from
const DURATION = 460;
const WORD_GAP = 55;      // ms between words
const START = 40;

function useEntrance(delay: number) {
  const calm = useReducedMotion();
  const shown = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (!calm) shown.set(withDelay(delay, withTiming(1, { duration: DURATION, easing: Easing.out(Easing.cubic) })));
  }, [calm, delay, shown]);
  return useAnimatedStyle(() => ({ opacity: shown.get(), transform: [{ translateY: (1 - shown.get()) * RISE }] }));
}

function Rise({ delay, children, style }: { delay: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const entrance = useEntrance(delay);
  return <Animated.View style={[style, entrance]}>{children}</Animated.View>;
}

type TextProps = ComponentProps<typeof AppText>;

/** A line (or paragraph) of text that rises and fades in once. delay: ms before it starts. */
export function RevealText({ delay = START, ...props }: TextProps & { delay?: number }) {
  return (
    <Rise delay={delay}>
      <AppText {...props} />
    </Rise>
  );
}

// The words of plain text children ("Good morning, ", name) or null if there's more than text in them
function wordsOf(children: ReactNode): string[] | null {
  const parts = Children.toArray(children);
  if (!parts.every((p) => typeof p === 'string' || typeof p === 'number')) return null;
  const words = parts.join('').split(/\s+/).filter(Boolean);
  return words.length ? words : null;
}

/** Text that comes in a word at a time (headings). Anything but plain words, or a line limit: whole. */
export function RevealWords({ children, style, numberOfLines, delay = START, ...props }: TextProps & { delay?: number }) {
  const words = numberOfLines ? null : wordsOf(children);
  if (!words) {
    return (
      <Rise delay={delay}>
        <AppText {...props} style={style} numberOfLines={numberOfLines}>{children}</AppText>
      </Rise>
    );
  }
  const label = words.join(' ');
  const align = (StyleSheet.flatten(style) as TextStyle | undefined)?.textAlign;
  const justify = align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start';
  return (
    // one header for screen readers; the words are only drawn
    <View
      accessible
      accessibilityRole={props.accessibilityRole}
      {...({ 'aria-level': (props as { 'aria-level'?: number })['aria-level'] } as object) /* the web reads the heading level */}
      accessibilityLabel={label}
      style={[{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: justify }, style as StyleProp<ViewStyle>]}
    >
      {words.map((word, i) => (
        <Rise key={i} delay={delay + i * WORD_GAP}>
          <AppText {...props} accessibilityRole={undefined} aria-level={undefined} aria-hidden>
            {i < words.length - 1 ? `${word} ` : word}
          </AppText>
        </Rise>
      ))}
    </View>
  );
}

/** Anything that comes in once when it appears: from x/y px away (and scale), fading in, after `delay`
 *  ms. spring: a soft settle (art, cards) instead of an ease. Reduce Motion: simply there. */
export function Enter({ children, delay = 0, x = 0, y = RISE, scale = 1, spring = false, duration = DURATION, style }: {
  children: ReactNode;
  delay?: number;
  x?: number;
  y?: number;
  scale?: number;
  spring?: boolean;
  duration?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const calm = useReducedMotion();
  const shown = useSharedValue(calm ? 1 : 0);
  useEffect(() => {
    if (calm) return;
    shown.set(withDelay(delay, spring
      ? withSpring(1, { damping: 16, stiffness: 140, mass: 0.9 })
      : withTiming(1, { duration, easing: Easing.out(Easing.cubic) })));
  }, [calm, delay, duration, shown, spring]);
  const entrance = useAnimatedStyle(() => {
    const t = shown.get();
    return {
      opacity: Math.min(1, t * 1.4),
      transform: [{ translateX: (1 - t) * x }, { translateY: (1 - t) * y }, { scale: scale + (1 - scale) * t }],
    };
  });
  return <Animated.View style={[style, entrance]}>{children}</Animated.View>;
}
