import { Loading } from '@/components/Loading';
import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { Face } from '@/components/Initials';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GroupAvatar } from '@/components/groups/GroupAvatar';
import { BackButton } from '@/components/IconButton';
import { Screen } from '@/components/Screen';
import { makeStyles, useColors, size } from '@/constants/theme';
import { getGroupByCode, joinGroupByCode, leaveGroup } from '@/lib/api';
import { listNames } from '@/lib/format';
import { useApi } from '@/lib/useApi';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

const openGroup = (id: string) => router.replace({ pathname: '/group/[id]', params: { id } });

// Opened by a group's invite link or QR code (like a WhatsApp group link): the group's photo and
// name, how many are in it and which of your friends, and Join, or "Ask to join" when the owner
// lets people in one by one.
export default function JoinGroupFromLink() {
  const colors = useColors();
  const styles = useStyles();
  const { code } = useLocalSearchParams<{ code: string }>();
  const group = useApi(() => getGroupByCode(code), [code]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<Error>();
  const g = group.data;

  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/friends'); // opened straight from a link
  }

  async function join() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    await attempt(async () => {
      const result = await joinGroupByCode(code);
      if (result.status === 'member') openGroup(result.groupId);
      else group.reload();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setBusy(false);
    });
  }

  async function cancelRequest() {
    if (!g || busy) return;
    setBusy(true);
    setError(undefined);
    await attempt(async () => {
      await leaveGroup(g.id);
      group.reload();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setBusy(false);
    });
  }

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <BackButton onPress={goBack} />

      {group.error ? (
        <ErrorMessage error={group.error} onRetry={group.reload} />
      ) : g === undefined ? (
        <Loading />
      ) : g === null ? (
        <View style={styles.top}>
          <Heading mobileSize={size.logo} style={{ textAlign: 'center' }}>
            This invite link doesn’t work anymore
          </Heading>
          <AppText color={colors.mutedStrong} style={{ textAlign: 'center' }}>
            Ask whoever sent it for a new one.
          </AppText>
        </View>
      ) : (
        <View style={styles.top}>
          <GroupAvatar group={{ name: g.name, photo: g.photo, members: [] }} size={110} />
          <Heading mobileSize={size.logo} style={{ textAlign: 'center' }}>
            {g.name}
          </Heading>
          <AppText color={colors.mutedStrong} style={{ textAlign: 'center', marginTop: -4 }}>
            Group · {g.memberCount} {g.memberCount === 1 ? 'person' : 'people'}
          </AppText>

          {g.members.length > 0 && (
            <View style={styles.faces} accessibilityLabel={`In it: ${listNames(g.members.map((m) => m.name.split(' ')[0]))}`}>
              {g.members.map((m, i) => (
                <Face key={m.id} source={m.avatar} name={m.name} id={m.id} size={36} style={[styles.face, i > 0 && { marginLeft: -10 }]} />
              ))}
            </View>
          )}
          {g.friendNames.length > 0 && (
            <AppText size={14} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              {listNames(g.friendNames.slice(0, 3))}
              {g.friendNames.length > 3 ? ` and ${g.friendNames.length - 3} more of your friends` : ''} {g.friendNames.length === 1 ? 'is' : 'are'} in it
            </AppText>
          )}

          <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 14 }}>
            {g.myStatus === 'member' ? (
              <Button title="Open group" icon="people" onPress={() => openGroup(g.id)} />
            ) : g.myStatus === 'requested' ? (
              <>
                <AppText weight="semibold" style={{ textAlign: 'center' }}>
                  Request sent. You’re in once the owner accepts.
                </AppText>
                <Button outline title="Cancel request" onPress={cancelRequest} loading={busy} />
              </>
            ) : (
              <>
                <Button
                  title={g.myStatus === 'invited' || g.joinMode === 'open' ? `Join ${g.name}` : 'Ask to join'}
                  icon="people"
                  onPress={join}
                  loading={busy}
                />
                <AppText size={13} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
                  {g.joinMode === 'approve' && g.myStatus !== 'invited' ? 'The owner has to accept you. ' : ''}
                  Everyone in the group can see each other’s study hours.
                </AppText>
              </>
            )}
            <ErrorMessage error={error} />
          </View>
        </View>
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  top: { alignItems: 'center', gap: 10, marginTop: 30 },
  faces: { flexDirection: 'row', marginTop: 4 },
  face: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.cream },
}));
