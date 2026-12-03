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
  // With a retry, the "Tap to try again" replaces the message's own "try again" ending, so
  // "Couldn't load X. Try again." reads "Couldn't load X. Tap to try again."
  const message = onRetry ? error.message.replace(/(\s+and)?\s*try again\.?\s*$/i, '').replace(/[.\s]+$/, '') : error.message;
  return (
    <Pressable onPress={onRetry} disabled={!onRetry} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 }}>
      <Ionicons name="alert-circle-outline" size={18} color={colors.error} />
      <AppText color={colors.error} style={{ flexShrink: 1, textAlign: 'center' }}>
        {message}
        {onRetry ? '. Tap to try again.' : ''}
      </AppText>
    </Pressable>
  );
}
