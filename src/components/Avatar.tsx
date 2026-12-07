import { Breathe } from '@/components/Breathe';
import { useColors } from '@/constants/theme';
import { Image, ImageSourcePropType, View } from 'react-native';
import { hasNoPhoto, Initials } from '@/components/Initials';

type Props = {
  source: ImageSourcePropType;
  size?: number;     // 66 on Home, 42 on Friends
  online?: boolean;  // green dot = studying right now
  name?: string;     // no photo: show their initials instead of the default picture
  id?: string;       // picks the initials' color (the same for them everywhere)
};

export function Avatar({ source, size = 66, online = false, name, id }: Props) {
  const colors = useColors();
  const dot = Math.round(size * 0.24);
  return (
    <View style={{ width: size, height: size }}>
      {name && hasNoPhoto(source)
        ? <Initials name={name} colorKey={id ?? name} size={size} />
        : <Image source={source} style={{ width: size, height: size, borderRadius: size / 2 }} />}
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