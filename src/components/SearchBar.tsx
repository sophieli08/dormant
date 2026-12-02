import { fonts, makeStyles, textSize, useColors } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ComponentRef, Ref } from 'react';
import { Pressable, TextInput, View } from 'react-native';

type Props = {
  value: string;
  onChangeText: (text: string) => void;
  placeholder?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>; // lets a screen put the cursor here
};

// The rounded search box on Explore. Shows an ✕ to clear it once you've typed something.
export function SearchBar({ value, onChangeText, placeholder = 'Search', ref }: Props) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.bar}>
      <Ionicons name="search-outline" size={24} color={colors.brown} />
      <TextInput
        ref={ref}
        style={styles.input}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.brown}
        autoCorrect={false}
        returnKeyType="search"
        clearButtonMode="never"
      />
      {value.length > 0 && (
        <Pressable onPress={() => onChangeText('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
          <Ionicons name="close-circle" size={22} color={colors.brown} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    backgroundColor: colors.field,
    borderRadius: 999, // pill shape
  },
  input: {
    flex: 1,
    height: '100%',
    fontFamily: fonts.regular,
    fontSize: textSize(18),
    color: colors.forest,
  },
}));