import { AppText } from '@/components/AppText';
import { Heading } from '@/components/Heading';
import { size, useColors } from '@/constants/theme';
import { View } from 'react-native';

type Props = { title: string; subtitle: string };

export function AuthHeader({ title, subtitle }: Props) {
  const colors = useColors();
  return (
    <View style={{ alignItems: 'center', gap: 6, marginBottom: 16 }}>
      <Heading mobileSize={size.logo} style={{ textAlign: 'center' }}>
        {title}
      </Heading>
      <AppText size={18} color={colors.mutedStrong} style={{ textAlign: 'center', maxWidth: 280 }}>
        {subtitle}
      </AppText>
    </View>
  );
}
