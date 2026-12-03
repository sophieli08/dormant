import { Glass, glassShadow } from '@/components/Glass';
import { useColors } from '@/constants/theme';
import { useEffect } from 'react';
import { Pressable, View } from 'react-native';
import Reanimated, { interpolateColor, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

// An on/off switch whose thumb is liquid glass (like iOS 26's): a glass pill that slides over a
// green (on) or gray (off) track and stretches a little while you hold it.
// Same props as AppSwitch's most-used ones.

const TRACK_W = 60;
const TRACK_H = 30;
const PAD = 2;
const THUMB_W = 36;
const THUMB_H = TRACK_H - PAD * 2;
const TRAVEL = TRACK_W - THUMB_W - PAD * 2;

type Props = {
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

export function GlassSwitch({ value, onValueChange, disabled = false, accessibilityLabel }: Props) {
  const colors = useColors();
  const on = useSharedValue(value ? 1 : 0); // 0 = off (left), 1 = on (right)
  const held = useSharedValue(0); // 1 while a finger is on it

  useEffect(() => {
    on.set(withSpring(value ? 1 : 0, { damping: 18, stiffness: 260, mass: 0.6 }));
  }, [value, on]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.get(), [0, 1], [colors.gray, colors.sage]),
  }));
  // held: the thumb grows wider, toward the middle, like squeezing a drop of glass
  const thumbStyle = useAnimatedStyle(() => {
    const grow = held.get() * 8;
    return {
      width: THUMB_W + grow,
      transform: [{ translateX: on.get() * (TRAVEL - grow) }, { scaleY: 1 + held.get() * 0.08 }],
    };
  });

  return (
    <Pressable
      onPress={() => onValueChange(!value)}
      onPressIn={() => held.set(withTiming(1, { duration: 120 }))}
      onPressOut={() => held.set(withTiming(0, { duration: 200 }))}
      disabled={disabled}
      hitSlop={8}
      role="switch"
      aria-checked={value}
      aria-disabled={disabled}
      aria-label={accessibilityLabel}
      style={{ alignSelf: 'center', opacity: disabled ? 0.6 : 1 }}
    >
      <Reanimated.View style={[{ width: TRACK_W, height: TRACK_H, borderRadius: TRACK_H / 2, padding: PAD }, trackStyle]}>
        <Reanimated.View style={[{ height: THUMB_H, borderRadius: THUMB_H / 2 }, glassShadow, thumbStyle]}>
          <Glass style={{ flex: 1, borderRadius: THUMB_H / 2 }}>
            {/* a little extra white, so the thumb reads clearly on the green */}
            <View style={{ flex: 1, backgroundColor: colors.dark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.55)' }} />
          </Glass>
        </Reanimated.View>
      </Reanimated.View>
    </Pressable>
  );
}
