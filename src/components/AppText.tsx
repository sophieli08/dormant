import { fonts, textSize, useColors } from '@/constants/theme';
import { Text, TextProps } from 'react-native';

type Props = TextProps & {
  weight?: keyof typeof fonts; // 'regular' | 'medium' | 'semibold' | 'bold' | 'black' (big numbers)
  size?: number;
  color?: string;
};

export function AppText({ weight = 'regular', size = 16, color, style, ...rest }: Props) {
  const colors = useColors();
  return <Text {...rest} style={[{ fontFamily: fonts[weight], fontSize: textSize(size), color: color ?? colors.forest }, style]} />;
}