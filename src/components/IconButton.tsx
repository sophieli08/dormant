import { Glass } from '@/components/Glass';
import { Squishy } from '@/components/Squishy';
import { useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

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
      {onMedia && <Glass variant="media" style={[StyleSheet.absoluteFill, { borderRadius: size / 2 }]} />}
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

export function BackButton({ onPress }: { onPress?: () => void }) {
  return (
    <View style={{ alignSelf: 'flex-start' }}>
      <IconButton icon="chevron-back" label="Back" onPress={onPress ?? (() => router.back())} />
    </View>
  );
}
