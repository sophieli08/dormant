import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GuestChip } from '@/components/plans/GuestChip';
import { PillButton } from '@/components/PillButton';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { createGroup, getFriends, getMyGroups, inviteToGroup, shareToGroups } from '@/lib/api';
import { listNames } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { Group } from '@/types';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import Ionicons from '@/components/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, useWindowDimensions, View } from 'react-native';
import { attempt } from '@/lib/attempt';

const NAME_MAX = 40;

// "New group": a name (you have to give one) and which friends to invite. They join once they
// accept; anyone in the group can invite their own friends later.
export function NewGroupSheet({ visible, onClose, onCreated }: { visible: boolean; onClose: () => void; onCreated: (groupId: string) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error>();

  // each time it opens: start over
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setName('');
      setPicked([]);
      setError(undefined);
    }
  }

  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const ready = !!name.trim();

  async function create() {
    if (sending) return;
    setError(undefined);
    if (!ready) return setError(new Error('Give your group a name'));
    setSending(true);
    await attempt(async () => {
      const id = await createGroup(name, picked);
      onClose();
      onCreated(id);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSending(false);
    });
  }

  return (
    <BottomSheet visible={visible} title="New group" onClose={onClose}>
      <View style={{ gap: 16 }}>
        <View style={{ gap: 8 }}>
          <AppText weight="bold" size={12} color={colors.mutedStrong}>
            Name
          </AppText>
          <TextInput
            value={name}
            onChangeText={(t) => {
              setName(t);
              setError(undefined);
            }}
            placeholder="bome, CIS 1200 crew, 4th floor…"
            placeholderTextColor={colors.placeholder}
            maxLength={NAME_MAX}
            autoFocus
            returnKeyType="done"
            accessibilityLabel="Group name"
            style={styles.input}
          />
        </View>
        <View style={{ gap: 8 }}>
          <AppText weight="bold" size={12} color={colors.mutedStrong}>
            Invite friends · they join when they accept
          </AppText>
          {!friends.data ? (
            friends.error ? (
              <ErrorMessage error={friends.error} onRetry={friends.reload} />
            ) : (
              <ActivityIndicator color={colors.forest} style={{ marginVertical: 24 }} />
            )
          ) : friends.data.length === 0 ? (
            <AppText size={14} color={colors.mutedStrong}>
              No friends to invite yet. You can still make the group and invite people later.
            </AppText>
          ) : (
            <ScrollView style={{ maxHeight: height * 0.36 }} contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              {friends.data.map((f) => (
                <GuestChip key={f.id} friend={f} picked={picked.includes(f.id)} onToggle={() => toggle(f.id)} label={`Invite ${f.name} to the group`} detailed />
              ))}
            </ScrollView>
          )}
        </View>
      </View>
      <ErrorMessage error={error} />
      <PillButton tone="primary" onPress={create} disabled={sending} accessibilityRole="button" style={[styles.send, !ready && { opacity: 0.5 }]}>
        {sending ? (
          <ActivityIndicator color={colors.onPrimary} />
        ) : (
          <>
            <Ionicons name="people" size={20} color={colors.onPrimary} />
            <AppText weight="bold" size={18} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
              {!ready ? 'Name your group' : picked.length ? `Make ${name.trim()} · invite ${picked.length}` : `Make ${name.trim()}`}
            </AppText>
          </>
        )}
      </PillButton>
    </BottomSheet>
  );
}

// "Invite": your friends who aren't in the group (or invited) yet.
export function InviteToGroupSheet({ group, visible, onClose, onInvited }: { group: Group; visible: boolean; onClose: () => void; onInvited: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<Error>();

  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPicked([]);
      setError(undefined);
    }
  }

  const inGroup = new Set(group.members.map((m) => m.id));
  const list = (friends.data ?? []).filter((f) => !inGroup.has(f.id));
  const names = list.filter((f) => picked.includes(f.id)).map((f) => f.name.split(' ')[0]);
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  async function send() {
    if (sending || picked.length === 0) return;
    setSending(true);
    setError(undefined);
    await attempt(async () => {
      await inviteToGroup(group.id, picked);
      onClose();
      onInvited();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSending(false);
    });
  }

  return (
    <BottomSheet visible={visible} title={`Invite to ${group.name}`} onClose={onClose}>
      {!friends.data ? (
        friends.error ? (
          <ErrorMessage error={friends.error} onRetry={friends.reload} />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ marginVertical: 40 }} />
        )
      ) : list.length === 0 ? (
        <AppText size={15} color={colors.mutedStrong} style={{ marginVertical: 16 }}>
          {friends.data.length === 0 ? 'Add friends to invite them.' : 'All your friends are already in this group.'}
        </AppText>
      ) : (
        <>
          <ScrollView style={{ maxHeight: height * 0.5 }} contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
            {list.map((f) => (
              <GuestChip key={f.id} friend={f} picked={picked.includes(f.id)} onToggle={() => toggle(f.id)} label={`Invite ${f.name} to ${group.name}`} detailed />
            ))}
          </ScrollView>
          <ErrorMessage error={error} />
          <PillButton tone="primary" onPress={send} disabled={sending || picked.length === 0} accessibilityRole="button" style={[styles.send, picked.length === 0 && { opacity: 0.5 }]}>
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
          </PillButton>
        </>
      )}
    </BottomSheet>
  );
}

// "Send to a group": your timelapse as a card in group chats you pick. Everyone in them can watch
// it, friends or not.
export function ShareToGroupsSheet({ sessionId, visible, onClose }: { sessionId: string; visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const groups = useApi(() => (visible ? getMyGroups() : Promise.resolve(null)), [visible]);
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<Error>();

  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPicked([]);
      setSent(null);
      setError(undefined);
    }
  }

  const mine = (groups.data ?? []).filter((g) => g.myStatus === 'member');
  const names = mine.filter((g) => picked.includes(g.id)).map((g) => g.name);
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  async function send() {
    if (sending || picked.length === 0) return;
    setSending(true);
    setError(undefined);
    await attempt(async () => {
      await shareToGroups(sessionId, picked);
      setSent(listNames(names));
      setPicked([]);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSending(false);
    });
  }

  return (
    <BottomSheet visible={visible} title="Send to a group" onClose={onClose}>
      {!groups.data ? (
        groups.error ? (
          <ErrorMessage error={groups.error} onRetry={groups.reload} />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ marginVertical: 40 }} />
        )
      ) : mine.length === 0 ? (
        <AppText size={15} color={colors.mutedStrong} style={{ marginVertical: 16 }}>
          You’re not in any groups yet. Make one from Friends.
        </AppText>
      ) : (
        <>
          <ScrollView style={{ maxHeight: height * 0.5 }} showsVerticalScrollIndicator={false}>
            {mine.map((g) => {
              const on = picked.includes(g.id);
              return (
                <Pressable
                  key={g.id}
                  onPress={() => toggle(g.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={g.name}
                  style={({ pressed }) => [styles.groupRow, pressed && { opacity: 0.6 }]}
                >
                  <GroupAvatar group={g} size={44} />
                  <AppText weight="semibold" size={16} numberOfLines={1} style={{ flex: 1 }}>
                    {g.name}
                  </AppText>
                  <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.primary : colors.mutedStrong} />
                </Pressable>
              );
            })}
          </ScrollView>
          {sent && (
            <AppText size={14} weight="semibold" color={colors.primary}>
              Sent to {sent}
            </AppText>
          )}
          <ErrorMessage error={error} />
          <PillButton tone="primary" onPress={send} disabled={sending || picked.length === 0} accessibilityRole="button" style={[styles.send, picked.length === 0 && { opacity: 0.5 }]}>
            {sending ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons name="paper-plane" size={20} color={colors.onPrimary} />
                <AppText weight="bold" size={18} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {names.length ? `Send to ${listNames(names)}` : 'Pick groups'}
                </AppText>
              </>
            )}
          </PillButton>
        </>
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  groupRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 8 },
  input: {
    height: 48,
    paddingHorizontal: 14,
    fontFamily: fonts.medium,
    fontSize: textSize(17),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
  send: {
    height: 56,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingHorizontal: 16,
  },
}));
