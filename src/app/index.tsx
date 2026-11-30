import { colors, size } from '@/constants/theme';
import { StyleSheet, Text, View } from 'react-native';

export default function Index() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>dormant</Text>
      <Text style={styles.subtitle}>Ready to lock in?</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.cream,
  },
  title: { fontSize: size.logo, fontWeight: 'bold', color: colors.forest },
  subtitle: { fontSize: size.body, color: colors.sage },
});