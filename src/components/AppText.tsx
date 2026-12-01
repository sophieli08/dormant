import { colors, fonts, textSize } from '@/constants/theme';
import { Text, TextProps } from 'react-native';

type Props = TextProps & {
  weight?: keyof typeof fonts; // 'regular' | 'medium' | 'semibold' | 'bold'
  size?: number;
  color?: string;
};

export function AppText({ weight = 'regular', size = 16, color = colors.forest, style, ...rest }: Props) {
  return <Text {...rest} style={[{ fontFamily: fonts[weight], fontSize: textSize(size), color }, style]} />;
}