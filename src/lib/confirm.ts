import { Alert, Platform } from 'react-native';

// Ask "are you sure?" and wait for the answer: `if (await confirm('End session?')) ...`
// Phones get a native pop-up; the browser gets its built-in confirm box.
export function confirm(title: string, message?: string, okText = 'OK'): Promise<boolean> {
  if (Platform.OS === 'web') {
    return Promise.resolve(window.confirm(message ? `${title}\n\n${message}` : title));
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: okText, style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}