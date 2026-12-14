import { Heading } from '@/components/Heading';
import { DevBadge } from '@/components/DevBadge';
import { AppText } from '@/components/AppText';
import { BackButton } from '@/components/IconButton';
import { usePersonSafety } from '@/components/ReportSheet';
import { Avatar } from '@/components/Avatar';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { MutualFriends } from '@/components/MutualFriends';
import { SharedGroups } from '@/components/groups/SharedGroups';
import { Screen } from '@/components/Screen';
import { useColors, size } from '@/constants/theme';
import { acceptFriendRequest, getMutualFriends, type PersonProfile, removeFriend, sendFriendRequest } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

// Opened by an invite link or a scanned QR code: who this is, and a button to add them.
export function AddFriendProfile({ person, reload }: { person: PersonProfile; reload: () => void }) {
  const colors = useColors();
  const { id } = person;
  const mutual = useApi(() => getMutualFriends(id), [id], 'mutual'); // helps you tell it's the right person
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<Error>();

  async function act(action: (userId: string) => Promise<void>) {
    setBusy(true);
    setActionError(undefined);
    await attempt(async () => {
      await action(id);
      reload();
    }, (e) => {
      setActionError(e as Error);
    }, () => {
      setBusy(false);
    });
  }

  const first = person.name.split(' ')[0];
  // ⋯: report or block them. Blocked: no Add friend, just Unblock.
  const safety = usePersonSafety(id, person.name, reload);
  const blocked = !!safety.blocked;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/friends'); // opened straight from a link
  }

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackButton onPress={goBack} />
        {safety.button}
      </View>
      {safety.sheets}

      <View style={{ alignItems: 'center', gap: 10, marginTop: 30 }}>
        <Avatar source={person.avatar} size={110} name={person.name} id={person.id} />
        <Heading mobileSize={size.logo} style={{ textAlign: 'center' }}>
          {person.name}
        </Heading>
        <DevBadge id={person.id} label />
        {person.username && (
          <AppText weight="semibold" size={16} color={colors.mutedStrong} style={{ marginTop: -6 }}>
            @{person.username}
          </AppText>
        )}
        <AppText color={colors.mutedStrong} style={{ textAlign: 'center', marginBottom: 10 }}>
          {blocked
            ? `You blocked ${first}. They can’t add you or message you.`
            : person.status === 'requested'
              ? `Waiting for ${first} to accept.`
              : person.status === 'incoming'
                ? `${first} wants to be friends.`
                : `Add ${first} to see when they’re studying.`}
        </AppText>

        {blocked && (
          <View style={{ alignSelf: 'stretch', gap: 10 }}>
            <Button outline title={`Unblock ${first}`} onPress={safety.unblock} />
          </View>
        )}
        {!blocked && (
          <View style={{ alignSelf: 'stretch', gap: 10 }}>
            {person.status === 'none' && <Button title="Add friend" icon="person-add" onPress={() => act(sendFriendRequest)} loading={busy} />}
            {person.status === 'incoming' && (
              <>
                <Button title="Accept" icon="checkmark" onPress={() => act(acceptFriendRequest)} loading={busy} />
                <Button outline title="Decline" onPress={() => act(removeFriend)} disabled={busy} />
              </>
            )}
            {person.status === 'requested' && (
              <Button
                outline
                title="Cancel request"
                onPress={async () => {
                  if (await confirm(`Cancel your request to ${first}?`, undefined, 'Cancel request')) act(removeFriend);
                }}
                disabled={busy}
              />
            )}
          </View>
        )}
        <ErrorMessage error={actionError ?? safety.error} />
        <View style={{ alignSelf: 'stretch', marginTop: 16, gap: 16 }}>
          <SharedGroups userId={id} center />
          <MutualFriends friends={mutual.data} />
        </View>
      </View>
    </Screen>
  );
}
