import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SearchBar } from '@/components/SearchBar';
import { concentric, makeStyles, size, squircle, useColors } from '@/constants/theme';
import {
  acceptFriendRequest,
  getFriendRequests,
  getFriends,
  removeFriend,
  searchUsers,
  sendFriendRequest,
} from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import { useDebounce } from '@/lib/useDebounce';
import type { FriendStatus } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Fragment, ReactNode, useState } from 'react';
import { ActivityIndicator, ImageSourcePropType, Pressable, View } from 'react-native';

// One row: a search result, a request, or a friend
type Person = { id: string; name: string; avatar: ImageSourcePropType; detail: string; status: FriendStatus };

const CARD_RADIUS = 20;
const CARD_PADDING = 14;

// Find classmates by name and add them; answer friend requests; see your friends.
export default function AddFriends() {
  const colors = useColors();
  const [search, setSearch] = useState('');
  const query = useDebounce(search.trim());
  const searching = query.length >= 2;
  const results = useApi(async (): Promise<Person[]> => (await searchUsers(query)).map((u) => ({ ...u, detail: '' })), [query]);
  const requests = useApi(async (): Promise<Person[]> =>
    (await getFriendRequests()).map((r) => ({ ...r, detail: `Asked ${r.ago}`, status: 'incoming' })),
  );
  const friends = useApi(async (): Promise<Person[]> =>
    (await getFriends()).map((f) => ({
      id: f.id,
      name: f.name,
      avatar: f.avatar,
      status: 'friends',
      detail: f.studyingAt ? `Studying at ${f.studyingAt}` : '',
    })),
  );
  const [busyId, setBusyId] = useState<string>(); // the row whose button is working
  const [actionError, setActionError] = useState<Error>();

  // Run an add/accept/decline/remove, then refresh every list (someone can move from Requests to Friends)
  async function act(p: Person, action: (id: string) => Promise<void>) {
    if (busyId) return;
    setBusyId(p.id);
    setActionError(undefined);
    try {
      await action(p.id);
      results.reload();
      requests.reload();
      friends.reload();
    } catch (e) {
      setActionError(e as Error);
    } finally {
      setBusyId(undefined);
    }
  }

  async function confirmThen(p: Person, title: string, okText: string, action: (id: string) => Promise<void>) {
    if (await confirm(title, undefined, okText)) act(p, action);
  }

  // The button(s) on the right of a row, depending on where you and they stand
  function actions(p: Person): ReactNode {
    const busy = busyId === p.id;
    switch (p.status) {
      case 'none':
        return <Pill title="Add" icon="person-add" primary busy={busy} onPress={() => act(p, sendFriendRequest)} />;
      case 'requested':
        return (
          <Pill
            title="Requested"
            busy={busy}
            onPress={() => confirmThen(p, `Cancel your request to ${firstName(p)}?`, 'Cancel request', removeFriend)}
          />
        );
      case 'incoming':
        return (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <IconPill
              icon="close"
              label={`Decline ${p.name}`}
              disabled={busy}
              onPress={() => act(p, removeFriend)}
            />
            <Pill title="Accept" primary busy={busy} onPress={() => act(p, acceptFriendRequest)} />
          </View>
        );
      case 'friends':
        return (
          <Pill
            title="Friends"
            icon="checkmark"
            busy={busy}
            onPress={() => confirmThen(p, `Remove ${firstName(p)} as a friend?`, 'Remove', removeFriend)}
          />
        );
    }
  }

  return (
    <Screen scroll style={{ paddingTop: 8, gap: 14 }}>
      <Pressable
        onPress={() => router.back()}
        hitSlop={12}
        style={{ alignSelf: 'flex-start' }}
        accessibilityRole="button"
        accessibilityLabel="Back"
      >
        <Ionicons name="arrow-back" size={28} color={colors.forest} />
      </Pressable>

      <AppText weight="bold" size={size.logo}>
        Add friends
      </AppText>
      <SearchBar value={search} onChangeText={setSearch} placeholder="Search by name" />
      <ErrorMessage error={actionError} />

      {searching ? (
        // Search results
        <Card title="Results">
          {results.error ? (
            <ErrorMessage error={results.error} onRetry={results.reload} />
          ) : !results.data ? (
            <ActivityIndicator color={colors.forest} style={{ marginVertical: 12 }} />
          ) : results.data.length === 0 ? (
            <AppText color={colors.mutedStrong}>
              No one found for “{query}”.
            </AppText>
          ) : (
            <PeopleList people={results.data} actions={actions} />
          )}
        </Card>
      ) : (
        <>
          {/* Requests waiting for you (only when there are some) */}
          <ErrorMessage error={requests.error} onRetry={requests.reload} />
          {!!requests.data?.length && (
            <Card title="Friend requests" count={requests.data.length}>
              <PeopleList people={requests.data} actions={actions} />
            </Card>
          )}

          {/* Your friends */}
          <Card title="Your friends" count={friends.data?.length}>
            {friends.error ? (
              <ErrorMessage error={friends.error} onRetry={friends.reload} />
            ) : !friends.data ? (
              <ActivityIndicator color={colors.forest} style={{ marginVertical: 12 }} />
            ) : friends.data.length === 0 ? (
              <AppText color={colors.mutedStrong}>
                No friends yet. Search for classmates above to see when they’re studying.
              </AppText>
            ) : (
              <PeopleList people={friends.data} actions={actions} />
            )}
          </Card>
        </>
      )}
    </Screen>
  );
}

function firstName(p: Person) {
  return p.name.split(' ')[0];
}

// White card with a title and an optional count: "Friend requests 2"
function Card({ title, count, children }: { title: string; count?: number; children: ReactNode }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={styles.card}>
      <AppText weight="bold" size={18} style={{ marginBottom: 4 }}>
        {title}
        {count !== undefined && count > 0 && (
          <AppText weight="bold" size={18} color={colors.sage}>
            {' '}
            {count}
          </AppText>
        )}
      </AppText>
      {children}
    </View>
  );
}

function PeopleList({ people, actions }: { people: Person[]; actions: (p: Person) => ReactNode }) {
  const colors = useColors();
  const styles = useStyles();
  return people.map((p, i) => (
    <Fragment key={p.id}>
      {i > 0 && <View style={[styles.divider, { marginLeft: 58 }]} />}
      <View style={styles.row}>
        <Avatar source={p.avatar} size={44} />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={16} numberOfLines={1}>
            {p.name}
          </AppText>
          {!!p.detail && (
            <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>
              {p.detail}
            </AppText>
          )}
        </View>
        {actions(p)}
      </View>
    </Fragment>
  ));
}

// Small rounded button: "Add" (dark), "Requested" / "Friends" (light)
function Pill({
  title,
  icon,
  primary = false,
  busy = false,
  onPress,
}: {
  title: string;
  icon?: keyof typeof Ionicons.glyphMap;
  primary?: boolean;
  busy?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const fg = primary ? colors.onPrimary : colors.forest;
  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={({ pressed }) => [styles.pill, primary && { backgroundColor: colors.primary }, pressed && { opacity: 0.8 }]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={15} color={fg} />}
          <AppText weight="semibold" size={14} color={fg}>
            {title}
          </AppText>
        </>
      )}
    </Pressable>
  );
}

function IconPill({
  icon,
  label,
  disabled,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.pill, { paddingHorizontal: 0, width: 34 }, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name={icon} size={18} color={colors.forest} />
    </Pressable>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 4, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
  pill: {
    height: 34,
    minWidth: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
    ...squircle(concentric(CARD_RADIUS, CARD_PADDING) + 4),
    backgroundColor: colors.ink(0.06),
  },
}));
