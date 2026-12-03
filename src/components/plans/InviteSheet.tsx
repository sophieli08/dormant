import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { makeStyles, radius, squircle, useColors } from '@/constants/theme';
import { getFriends, inviteToPlan } from '@/lib/api';
import { listNames } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { Plan } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, useWindowDimensions } from 'react-native';

type Props = {
  plan: Plan;
  visible: boolean;
  onClose: () => void;
  onInvited: () => void;
};

// "Invite more": your friends who aren't on the plan yet. Works before the plan and while it's happening.
export function InviteSheet({ plan, visible, onClose, onInvited }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error>();

  // each time it opens: start over
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPicked([]);
      setError(undefined);
    }
  }

  const onPlan = new Set(plan.people.map((p) => p.id));
  const list = (friends.data ?? []).filter((f) => !onPlan.has(f.id));
  const names = list.filter((f) => picked.includes(f.id)).map((f) => f.name.split(' ')[0]);

  function toggle(id: string) {
    setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function send() {
    if (sending || picked.length === 0) return;
    setSending(true);
    setError(undefined);
    try {
      await inviteToPlan(plan.id, picked);
      onClose();
      onInvited();
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(false);
    }
  }

  return (
    <BottomSheet visible={visible} title="Invite friends" onClose={onClose}>
      {!friends.data ? (
        friends.error ? (
          <ErrorMessage error={friends.error} onRetry={friends.reload} />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ marginVertical: 40 }} />
        )
      ) : list.length === 0 ? (
        <AppText size={15} color={colors.mutedStrong} style={{ marginVertical: 16 }}>
          {friends.data.length === 0 ? 'Add friends to invite them.' : 'All your friends are already on this plan.'}
        </AppText>
      ) : (
        <>
          <ScrollView style={{ maxHeight: height * 0.5 }} contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
            {list.map((f) => {
              const on = picked.includes(f.id);
              return (
                <Squishy
                  key={f.id}
                  onPress={() => toggle(f.id)}
                  squish={0.9}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={f.name}
                  style={[styles.person, on && styles.picked]}
                >
                  <Avatar source={f.avatar} size={26} />
                  <AppText weight="semibold" size={14} color={on ? colors.onPrimary : colors.forest}>
                    {f.name.split(' ')[0]}
                  </AppText>
                  {on && <Ionicons name="checkmark" size={15} color={colors.onPrimary} />}
                </Squishy>
              );
            })}
          </ScrollView>
          <ErrorMessage error={error} />
          <Squishy
            onPress={send}
            disabled={sending || picked.length === 0}
            squish={0.95}
            accessibilityRole="button"
            style={[styles.send, picked.length === 0 && { opacity: 0.5 }]}
          >
            {sending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons name="paper-plane" size={20} color={colors.onPrimary} />
                <AppText weight="bold" size={18} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {names.length ? `Invite ${listNames(names)}` : 'Pick friends to invite'}
                </AppText>
              </>
            )}
          </Squishy>
        </>
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  person: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    paddingLeft: 6,
    paddingRight: 12,
    borderWidth: 1.5,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  picked: { backgroundColor: colors.primary, borderColor: colors.primary },
  send: {
    height: 56,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
    backgroundColor: colors.primary,
    ...squircle(radius.input),
  },
}));
