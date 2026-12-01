import { colors, screenPadding } from '@/constants/theme';
import { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleProp, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  scroll?: boolean;        // true = content can scroll
  transparent?: boolean;   // true = no cream background (to show something behind, like the waves)
  style?: StyleProp<ViewStyle>;
};

export function Screen({ children, scroll = false, transparent = false, style }: Props) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: transparent ? 'transparent' : colors.cream }} edges={['top']}>
      {/* pushes content up when the keyboard opens, so inputs aren't hidden */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {scroll ? (
          <ScrollView
            contentContainerStyle={[{ paddingHorizontal: screenPadding, paddingBottom: 24, gap: 16 }, style]}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
        ) : (
          <View style={[{ flex: 1, paddingHorizontal: screenPadding, gap: 16 }, style]}>{children}</View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
