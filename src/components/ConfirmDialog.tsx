import { AppText } from '@/components/AppText';
import { PillButton } from '@/components/PillButton';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { confirmStore } from '@/lib/confirm';
import { useEffect, useSyncExternalStore } from 'react';
import { Modal, Pressable, View, Platform } from 'react-native';

// Words that undo or remove something: the button is red
const DESTRUCTIVE = /^(delete|remove|end|discard|decline|leave|log out|cancel plan|cancel request)/i;

// The app's own "are you sure?" box (lib/confirm.ts): a card over a dimmed screen with Cancel and
// the action. Tapping outside or Escape cancels; Enter confirms.
export function ConfirmDialog() {
  const colors = useColors();
  const styles = useStyles();
  const request = useSyncExternalStore(confirmStore.subscribe, confirmStore.get, () => null);

  useEffect(() => {
    if (!request || Platform.OS !== 'web') return; // the iOS app: buttons (and onRequestClose) only
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') confirmStore.answer(false);
      if (e.key === 'Enter') confirmStore.answer(true);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [request]);

  if (!request) return null;
  const destructive = DESTRUCTIVE.test(request.okText);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={() => confirmStore.answer(false)}>
      <Pressable style={styles.backdrop} onPress={() => confirmStore.answer(false)} accessibilityLabel="Cancel">
        <Pressable style={styles.card} onPress={() => {}} accessibilityRole="alert" aria-modal {...{ role: 'alertdialog', 'aria-label': request.title }}>
          <AppText weight="bold" size={18} style={{ textAlign: 'center' }}>{request.title}</AppText>
          {request.message && (
            <AppText size={15} color={colors.mutedStrong} style={{ textAlign: 'center' }}>{request.message}</AppText>
          )}
          <View style={styles.buttons}>
            {request.cancelText !== '' && ( // notice(): just OK
              <PillButton onPress={() => confirmStore.answer(false)} accessibilityRole="button" style={styles.button}>
                <AppText weight="semibold" size={16}>{request.cancelText}</AppText>
              </PillButton>
            )}
            <PillButton
              tone={destructive ? 'danger' : 'primary'}
              onPress={() => confirmStore.answer(true)}
              accessibilityRole="button"
              style={styles.button}
              {...{ dataSet: { confirm: 'ok' } }}
            >
              <AppText weight="semibold" size={16} color={colors.onPrimary}>{request.okText}</AppText>
            </PillButton>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: 'rgba(0,0,0,0.4)' },
  card: { width: '100%', maxWidth: 360, gap: 10, padding: 20, backgroundColor: colors.surface, ...squircle(24) },
  buttons: { flexDirection: 'row', gap: 10, marginTop: 8 },
  button: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
}));
