import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import { slide } from '@/lib/slide';
import { Href, router } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  size?: number;
  iconSize?: number;
  color?: string;
  disabled?: boolean;
  busy?: boolean;
  onMedia?: boolean;
};

export function IconButton({
  icon, label, onPress, size = 44, iconSize = 22, color, disabled = false, busy = false, onMedia = false,
}: Props) {
  const colors = useColors();
  const foreground = color ?? (onMedia ? '#FFFFFF' : colors.forest);
  return (
    <Squishy
      onPress={onPress}
      disabled={disabled || busy}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-busy={busy}
      squish={0.86}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
        opacity: disabled && !busy ? 0.5 : 1,
      }}
    >
      {busy ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <Ionicons
          name={icon}
          size={iconSize}
          color={foreground}
          aria-hidden
          style={onMedia && { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } }}
        />
      )}
    </Squishy>
  );
}

// Back, or to `fallback` when there's nothing to go back to (the page was reloaded, or opened from a
// link): router.back() alone does nothing then, and the arrow looks broken.
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

// Every back arrow slides the screen off to the right (slide.ts), whatever it then does.
export function BackButton({ onPress, fallback }: { onPress?: () => void; fallback?: Href }) {
  return (
    <View style={{ alignSelf: 'flex-start' }}>
      <IconButton icon="chevron-back" label="Back" onPress={() => slide('back', onPress ?? (() => goBack(fallback)))} />
    </View>
  );
}
