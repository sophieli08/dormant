import type React from 'react';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { makeStyles, useColors } from '@/constants/theme';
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
  return (
    <View style={{ gap: 20 }}>
      <View style={styles.circle}>
        <Ionicons name={icon} size={icon === 'checkmark-sharp' ? 110 : 84} color={colors.forest} />
      </View>
      <AppText weight="bold" size={30} style={styles.center}>
        {title}
      </AppText>
      <AppText size={18} color={colors.sage} style={[styles.center, { marginBottom: 20 }]}>
        {message}
      </AppText>
      <Button title={buttonTitle} onPress={onPress} />
      {children}
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  circle: {
    alignSelf: 'center',
    width: 170,
    height: 170,
    borderRadius: 85,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.sageLight,
    marginBottom: 20,
  },
  center: { textAlign: 'center' },
}));
