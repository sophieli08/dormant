import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { type ComponentRef, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/AppText';

type Props = {
  value: string;
  onChangeText: (code: string) => void;
  onDone?: (code: string) => void; // called with the code when the 6th digit is typed
  error?: boolean;
};

const LENGTH = 6;

// The big "_ _ _ _ _ _" box for the 6-digit code from the email.
// Six fixed slots, filled left to right; the next empty slot is underlined, so it reads like a
// cursor at the start instead of one blinking in the middle of a centered text box.
// The real (invisible) text input sits on top, so typing, pasting and the phone's
// "fill in code from email/text" (one-time-code) all still work.
export function CodeField({ value, onChangeText, onDone, error }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const [focused, setFocused] = useState(true);
  const active = Math.min(value.length, LENGTH - 1); // slot the next digit goes in

  return (
    <Pressable onPress={() => input.current?.focus()} style={[styles.box, error && { borderColor: colors.error }]}>
      {Array.from({ length: LENGTH }, (_, i) => {
        const digit = value[i];
        const current = focused && i === active && value.length < LENGTH;
        return (
          <View key={i} style={styles.slot}>
            <AppText weight="bold" size={34} color={colors.forest}>{digit ?? ' '}</AppText>
            <View style={[styles.dash, { backgroundColor: current ? colors.forest : digit ? 'transparent' : colors.placeholder }]} />
          </View>
        );
      })}
      <TextInput
        ref={input}
        value={value}
        onChangeText={(text) => {
          const code = text.replace(/\D/g, '').slice(0, LENGTH); // digits only
          onChangeText(code);
          if (code.length === LENGTH) onDone?.(code);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        inputMode="numeric"
        autoComplete="one-time-code"
        textContentType="oneTimeCode"
        maxLength={LENGTH}
        autoFocus
        caretHidden
        selectionColor="transparent"
        accessibilityLabel="6-digit code"
        style={styles.hiddenInput}
      />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  box: {
    height: 68,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: 'transparent',
    ...squircle(radius.input),
  },
  slot: {
    width: 30,
    alignItems: 'center',
  },
  dash: {
    width: 18,
    height: 3,
    borderRadius: 2,
    marginTop: -4,
  },
  hiddenInput: {
    ...StyleSheet.absoluteFill,
    opacity: 0.011, // invisible but still focusable and autofill-able (opacity 0 can disable autofill on iOS)
    color: 'transparent',
    fontFamily: fonts.bold,
    fontSize: textSize(16),
  },
}));
