import { fonts, textLeading, textSize, useColors } from '@/constants/theme';
import { Text, TextProps } from 'react-native';

type Props = TextProps & {
  weight?: keyof typeof fonts;
  size?: number;
  color?: string;
};

export function AppText({ weight = 'regular', size = 16, color, style, ...rest }: Props) {
  const colors = useColors();
  const fontSize = textSize(size);
  return <Text {...rest} style={[{ fontFamily: fonts[weight], fontSize, lineHeight: textLeading(fontSize), color: color ?? colors.forest }, style]} />;
}
