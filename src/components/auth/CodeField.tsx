import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { TextInput } from 'react-native';

type Props = {
  value: string;
  onChangeText: (code: string) => void;
  onDone?: (code: string) => void; // called with the code when the 6th digit is typed
  error?: boolean;
};

// The big "_ _ _ _ _ _" box for the 6-digit code from the email.
// Phones offer to fill the code in from the email or text automatically (one-time-code).
export function CodeField({ value, onChangeText, onDone, error }: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <TextInput
      value={value}
      onChangeText={(text) => {
        const code = text.replace(/\D/g, '').slice(0, 6); // digits only
        onChangeText(code);
        if (code.length === 6) onDone?.(code);
      }}
      placeholder="_ _ _ _ _ _"
      placeholderTextColor={colors.placeholder}
      keyboardType="number-pad"
      inputMode="numeric"
      autoComplete="one-time-code"
      textContentType="oneTimeCode"
      maxLength={6}
      autoFocus
      accessibilityLabel="6-digit code"
      style={[styles.input, error && { borderColor: colors.error }]}
    />
  );
}

const useStyles = makeStyles((colors) => ({
  input: {
    height: 68,
    textAlign: 'center',
    fontFamily: fonts.bold,
    fontSize: textSize(34),
    letterSpacing: 12,
    color: colors.forest,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
    ...squircle(radius.input),
  },
}));
