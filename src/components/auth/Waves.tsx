import { Image, StyleSheet, View } from 'react-native';

const wave = require('@/assets/images/wave.png');

// The two dark-green wave shapes in the corners of the Login screen.
// Positions and angles come from the Figma "Waves" layer.
export function Waves() {
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
      <Image source={wave} resizeMode="cover" style={[styles.wave, styles.topRight]} />
      <Image source={wave} resizeMode="cover" style={[styles.wave, styles.bottomLeft]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wave: { position: 'absolute', width: 629, height: 424 },
  topRight: { top: -152, right: -292, transform: [{ rotate: '-115deg' }] },
  bottomLeft: { bottom: -172, left: -260, transform: [{ rotate: '50deg' }] },
});
