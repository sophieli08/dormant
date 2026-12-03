import { fonts, textSize, useColors, type TypeSize } from '@/constants/theme';
import { Text, TextProps } from 'react-native';

type Props = TextProps & {
  weight?: keyof typeof fonts; // 'regular' | 'medium' | 'semibold' | 'bold' | 'black' (big numbers)
  size?: TypeSize | number; // a step of the type scale (theme.ts); a number only for a hero number
  color?: string;
};

export function AppText({ weight = 'regular', size = 'body', color, style, ...rest }: Props) {
  const colors = useColors();
  return <Text {...rest} style={[{ fontFamily: fonts[weight], fontSize: textSize(size), color: color ?? colors.forest }, style]} />;
}