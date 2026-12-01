import { colors, screenPadding } from '@/constants/theme';
import { ReactNode } from 'react';
import { ScrollView, StyleProp, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type Props = {
  children: ReactNode;
  scroll?: boolean;               // true = content can scroll
  style?: StyleProp<ViewStyle>;
};

export function Screen({ children, scroll = false, style }: Props) {
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.cream }} edges={['top']}>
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
    </SafeAreaView>
  );
}