import { AppText } from '@/components/AppText';
import { GuestChip } from './GuestChip';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { makeStyles, radius, squircle, useColors } from '@/constants/theme';
import { getFriends, getGroup, inviteToGroup, inviteToPlan } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { listNames } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { Friend, Plan } from '@/types';
import Ionicons from '@/components/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, useWindowDimensions } from 'react-native';

type Props = {
  plan: Plan;
  visible: boolean;
  onClose: () => void;
  onInvited: () => void;
};

// "Invite more": your friends who aren't on the plan yet. Works before the plan and while it's happening.
// On a group's plan, everyone in the group too (friends or not), and inviting friends who aren't in
// the group asks whether to add them to the group as well.
export function InviteSheet({ plan, visible, onClose, onInvited }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const groupId = plan.group?.name ? plan.group.id : null; // you're in the plan's group
  const group = useApi(() => (visible && groupId ? getGroup(groupId).catch(() => null) : Promise.resolve(null)), [visible, groupId]);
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
  const friendIds = new Set((friends.data ?? []).map((f) => f.id));
  const groupMembers: Friend[] = (group.data?.members ?? [])
    .filter((m) => m.status === 'member' && !m.isYou && !friendIds.has(m.id))
    .map((m) => ({ id: m.id, name: m.name, username: m.username, avatar: m.avatar }));
  const list = [...groupMembers, ...(friends.data ?? [])].filter((f) => !onPlan.has(f.id));
  const names = list.filter((f) => picked.includes(f.id)).map((f) => f.name.split(' ')[0]);
  const inGroup = new Set((group.data?.members ?? []).map((m) => m.id)); // members and invites
  const outsideGroup = group.data ? (friends.data ?? []).filter((f) => picked.includes(f.id) && !inGroup.has(f.id)) : [];

  function toggle(id: string) {
    setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  }

  async function send() {
    if (sending || picked.length === 0) return;
    const g = group.data;
    const alsoToGroup = !!g && g.canInvite && outsideGroup.length > 0
      && await confirm(
        `Add ${listNames(outsideGroup.map((f) => f.name.split(' ')[0]))} to ${g.name} too?`,
        'They’re invited to the plan either way. In the group, they’d see everyone’s hours and the group chat once they join.',
        `Add to ${g.name}`,
        'Just the plan',
      );
    setSending(true);
    setError(undefined);
    try {
      await inviteToPlan(plan.id, picked);
      // the plan invite went out: a failed group invite doesn't undo it
      if (alsoToGroup && g) await inviteToGroup(g.id, outsideGroup.map((f) => f.id)).catch(() => {});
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
          {friends.data.length === 0 && groupMembers.length === 0 ? 'Add friends to invite them.' : 'Everyone you could invite is already on this plan.'}
        </AppText>
      ) : (
        <>
          <ScrollView style={{ maxHeight: height * 0.5 }} contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
            {list.map((f) => <GuestChip key={f.id} friend={f} picked={picked.includes(f.id)} onToggle={() => toggle(f.id)} />)}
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
