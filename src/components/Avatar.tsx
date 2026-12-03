import { Breathe } from '@/components/Breathe';
import { useColors } from '@/constants/theme';
import { Image, ImageSourcePropType, View } from 'react-native';

type Props = {
  source: ImageSourcePropType;
  size?: number;     // 66 on Home, 42 on Friends
  online?: boolean;  // green dot = studying right now
};

export function Avatar({ source, size = 66, online = false }: Props) {
  const colors = useColors();
  const dot = Math.round(size * 0.24);
  return (
    <View style={{ width: size, height: size }}>
      <Image source={source} style={{ width: size, height: size, borderRadius: size / 2 }} />
      {online && (
        <Breathe style={{ position: 'absolute', top: 0, right: 0 }}>
        <View
          style={{
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: colors.sage,
            borderWidth: Math.max(1.5, dot / 5),
            borderColor: colors.cream,
          }}
        />
        </Breathe>
      )}
    </View>
  );
}