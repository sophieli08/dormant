import { Image } from 'react-native';

const fallback = require('@/assets/images/profile.png');

// Your profile picture, or the default Dormant one if you haven't set one.
export function ProfilePhoto({ url, size = 50 }: { url?: string | null; size?: number }) {
  return (
    <Image
      source={url ? { uri: url } : fallback}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      accessibilityLabel="Your profile picture"
    />
  );
}
