import type React from 'react';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { makeStyles, useColors, useDesktopLayout } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

type Props = {
  title: string;
  message: string;
  buttonTitle: string;
  onPress: () => void;
  icon?: keyof typeof Ionicons.glyphMap; // default: a check mark
  children?: React.ReactNode;           // extra content under the button
};

// Big check mark + title + message + button ("You're All Set!", "Password Reset!")
export function SuccessMessage({ title, message, buttonTitle, onPress, icon = 'checkmark-sharp', children }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const desktop = useDesktopLayout();
  return (
    <View style={{ gap: 20 }}>
      <Ionicons name={icon} size={icon === 'checkmark-sharp' ? 76 : 64} color={colors.forest} style={styles.icon} aria-hidden />
      <AppText weight="bold" size="heading" style={styles.center}>
        {title}
      </AppText>
      <AppText size="body" color={colors.sage} style={[styles.center, { marginBottom: 20 }]}>
        {message}
      </AppText>
      <View style={desktop && { alignSelf: 'center' }}>
        <Button title={buttonTitle} onPress={onPress} />
      </View>
      {children}
    </View>
  );
}

const useStyles = makeStyles(() => ({
  icon: { alignSelf: 'center', marginBottom: 12 },
  center: { textAlign: 'center' },
}));
