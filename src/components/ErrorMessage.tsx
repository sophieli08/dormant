import { useColors } from '@/constants/theme';
import Ionicons from '@/components/Ionicons';
import { Pressable } from 'react-native';
import { AppText } from './AppText';

type Props = {
  error?: Error | string | null; // a string: a message the screen wrote itself (a form's "Wrong password")
  onRetry?: () => void;
  onDark?: boolean; // on a dark green card (the leaderboard): a light red that can be read there
};

// Red "Couldn't load … Tap to try again." Shows nothing when there's no error.
export function ErrorMessage({ error, onRetry, onDark = false }: Props) {
  const colors = useColors();
  const red = onDark ? '#FFD7CF' : colors.error;
  if (!error) return null;
  const text = typeof error === 'string' ? error : error.message;
  // With a retry, the "Tap to try again" replaces the message's own "try again" ending, so
  // "Couldn't load X. Try again." reads "Couldn't load X. Tap to try again."
  const message = onRetry ? text.replace(/(\s+and)?\s*try again\.?\s*$/i, '').replace(/[.\s]+$/, '') : text;
  return (
    <Pressable onPress={onRetry} disabled={!onRetry} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 8 }}>
      <Ionicons name="alert-circle-outline" size={18} color={red} />
      <AppText color={red} style={{ flexShrink: 1, textAlign: 'center' }}>
        {message}
        {onRetry ? '. Tap to try again.' : ''}
      </AppText>
    </Pressable>
  );
}
