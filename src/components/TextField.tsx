import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, Ref, useState } from 'react';
import { Pressable, TextInput, TextInputProps, View } from 'react-native';
import { AppText } from './AppText';

// What a ref to a TextField points at (has .focus())
export type TextFieldRef = ComponentRef<typeof TextInput>;

type Props = TextInputProps & {
  icon?: keyof typeof Ionicons.glyphMap;
  secure?: boolean;   // password field: hides text and shows the eye button
  error?: string;     // red message under the field
  ref?: Ref<TextFieldRef>; // lets a form move the cursor here (e.g. Return in the email field → password)
};

export function TextField({ icon, secure = false, error, ...inputProps }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [hidden, setHidden] = useState(true);

  return (
    <View style={{ gap: 6 }}>
      <View {...{ dataSet: { field: error ? 'error' : 'text' } }} style={[styles.box, error ? { borderColor: colors.error } : null]}>
        {icon && <Ionicons name={icon} size={20} color={colors.sage} />}
        <TextInput
          aria-invalid={!!error}
          accessibilityLabel={inputProps.placeholder}
          style={styles.input}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          secureTextEntry={secure && hidden}
          {...inputProps}
        />
        {secure && (
          <Pressable
            onPress={() => setHidden(!hidden)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
          >
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={22} color={colors.sage} />
          </Pressable>
        )}
      </View>
      {error && (
        <AppText size={14} color={colors.error}>
          {error}
        </AppText>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 15,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
    borderWidth: 1,
    borderColor: colors.line,
  },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    fontFamily: fonts.regular,
    fontSize: textSize(18),
    color: colors.forest,
  },
}));