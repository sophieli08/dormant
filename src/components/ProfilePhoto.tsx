import { useColors } from '@/constants/theme';
import { Image, View } from 'react-native';

const fallback = require('@/assets/images/profile.png');

// Your profile picture.
//   url = a link   → your photo (a soft circle shows behind it while it downloads)
//   url = null     → no photo set: the default Dormant picture
//   url = undefined → still loading: just the soft circle, so the default picture doesn't flash first
export function ProfilePhoto({ url, size = 50 }: { url?: string | null; size?: number }) {
  const colors = useColors();
  const round = { width: size, height: size, borderRadius: size / 2, backgroundColor: colors.ink(0.08) };

  if (url === undefined) return <View style={round} accessibilityLabel="Your profile picture" />;

  return <Image source={url ? { uri: url } : fallback} style={round} accessibilityLabel="Your profile picture" />;
}
