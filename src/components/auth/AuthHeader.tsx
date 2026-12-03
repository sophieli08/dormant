import { AppText } from '@/components/AppText';
import { Heading } from '@/components/Heading';
import { useColors } from '@/constants/theme';
import { View } from 'react-native';

type Props = { title: string; subtitle: string };

export function AuthHeader({ title, subtitle }: Props) {
  const colors = useColors();
  return (
    <View style={{ alignItems: 'center', gap: 6, marginBottom: 16 }}>
      <Heading style={{ textAlign: 'center' }}>
        {title}
      </Heading>
      <AppText size="body" color={colors.sage} style={{ textAlign: 'center', maxWidth: 280 }}>
        {subtitle}
      </AppText>
    </View>
  );
}
