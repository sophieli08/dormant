import { Loading } from '@/components/Loading';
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
import { acceptFriendRequest, getMutualFriends, getPerson, removeFriend, sendFriendRequest } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

// Opened by an invite link or a scanned QR code: who this is, and a button to add them.
export default function AddFriendFromLink() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: person, error, reload } = useApi(() => getPerson(id), [id], 'person');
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

  const first = person?.name.split(' ')[0] ?? '';
  // ⋯: report or block them. Blocked: no Add friend, just Unblock.
  const safety = usePersonSafety(id, person?.name ?? 'this person', reload);
  const blocked = !!safety.blocked;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/friends'); // opened straight from a link
  }

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <BackButton onPress={goBack} />
        {person && !person.isYou && safety.button}
      </View>
      {safety.sheets}

      {error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : !person ? (
        <Loading />
      ) : (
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
            {person.isYou
              ? 'This is your own link. Send it to a friend so they can add you.'
              : blocked
                ? `You blocked ${first}. They can’t add you or message you.`
                : person.status === 'friends'
                ? `You and ${first} are friends.`
                : person.status === 'requested'
                  ? `Waiting for ${first} to accept.`
                  : person.status === 'incoming'
                    ? `${first} wants to be friends.`
                    : `Add ${first} to see when they’re studying.`}
          </AppText>

          {!person.isYou && blocked && (
            <View style={{ alignSelf: 'stretch', gap: 10 }}>
              <Button outline title={`Unblock ${first}`} onPress={safety.unblock} />
            </View>
          )}
          {!person.isYou && !blocked && (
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
              {person.status === 'friends' && <Button outline title="Done" onPress={goBack} />}
            </View>
          )}
          <ErrorMessage error={actionError ?? safety.error} />
          {!person.isYou && (
            <View style={{ alignSelf: 'stretch', marginTop: 16, gap: 16 }}>
              <SharedGroups userId={id} center />
              <MutualFriends friends={mutual.data} />
            </View>
          )}
        </View>
      )}
    </Screen>
  );
}
