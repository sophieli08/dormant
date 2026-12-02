import { useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable } from 'react-native';
import { AppText } from './AppText';

type Props = {
  error?: Error;
  onRetry?: () => void;
};

// Red "Couldn't load … Tap to try again." Shows nothing when there's no error.
export function ErrorMessage({ error, onRetry }: Props) {
  const colors = useColors();
  if (!error) return null;
  return (
    <Pressable onPress={onRetry} disabled={!onRetry} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 }}>
      <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
      <AppText color={colors.error} style={{ flexShrink: 1, textAlign: 'center' }}>
        {error.message}
        {onRetry ? '. Tap to try again.' : ''}
      </AppText>
    </Pressable>
  );
}
