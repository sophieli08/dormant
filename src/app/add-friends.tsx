import { Heading } from '@/components/Heading';
import { AppText } from '@/components/AppText';
import { BackButton, IconButton } from '@/components/IconButton';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SearchBar } from '@/components/SearchBar';
import { PillButton } from '@/components/PillButton';
import { Squishy } from '@/components/Squishy';
import { makeStyles, size, spacing, squircle, useColors } from '@/constants/theme';
import {
  acceptFriendRequest,
  amDeveloper,
  getFriendRequests,
  getFriends,
  getMyProfile,
  getPeopleToAdd,
  getSentRequests,
  removeFriend,
  searchUsers,
  sendFriendRequest,
} from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { confirm } from '@/lib/confirm';
import { shareInvite } from '@/lib/invite';
import { useApi } from '@/lib/useApi';
import { useDebounce } from '@/lib/useDebounce';
import type { FriendStatus, PersonToAdd } from '@/types';
import Ionicons from '@/components/Ionicons';
import { router } from 'expo-router';
import { ComponentRef, Fragment, ReactNode, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ImageSourcePropType, Pressable, TextInput, View } from 'react-native';
import { attempt as attemptTo } from '@/lib/attempt'; // `attempt` here is the retry count

// One row: a search result, a request, or a friend
type Person = { id: string; name: string; avatar: ImageSourcePropType; detail: string; status: FriendStatus };

const CARD_RADIUS = 20;
const FRIENDS_SHOWN = 5; // "Your friends" starts folded, so People at Penn is close

const CARD_PADDING = spacing.card;

// Find classmates by username and add them; answer friend requests; see your friends. Everyone on
// dormant is at Penn, so People at Penn lists all of them to scroll through and add, like
// Instagram's suggestions (the ones you share friends with first).
export default function AddFriends() {
  const colors = useColors();
  const styles = useStyles();
  const [search, setSearch] = useState('');
  const query = useDebounce(search.trim());
  const searching = query.length >= 2;
  // "@sophie.li" under each name, so two people with the same name are easy to tell apart
  const at = (username?: string | null) => (username ? `@${username}` : '');
  const results = useApi(
    async (): Promise<Person[]> => (await searchUsers(query)).map((u) => ({ ...u, detail: at(u.username) })),
    [query],
  );
  // still typing (the search waits until you pause) or the answer hasn't come back yet
  const waiting = search.trim() !== query || results.loading;
  const requests = useApi(async (): Promise<Person[]> =>
    (await getFriendRequests()).map((r) => ({
      ...r,
      detail: [at(r.username), `asked ${r.ago}`].filter(Boolean).join(' · '),
      status: 'incoming',
    })),
  );
  // requests you sent that are still waiting (tap "Requested" to cancel one)
  const sent = useApi(async (): Promise<Person[]> =>
    (await getSentRequests()).map((r) => ({
      ...r,
      detail: [at(r.username), `sent ${r.ago}`].filter(Boolean).join(' · '),
      status: 'requested',
    })),
  );
  const friends = useApi(async (): Promise<Person[]> =>
    (await getFriends()).map((f) => ({
      id: f.id,
      name: f.name,
      avatar: f.avatar,
      status: 'friends',
      detail: [at(f.username), f.studyingAt ? `studying at ${f.studyingAt}` : ''].filter(Boolean).join(' · '),
    })),
  );
  const people = usePeopleToAdd();
  // the team is friends with everyone automatically, so People at Penn would always be empty for them
  const developer = useApi(() => amDeveloper(), []);
  const [allFriends, setAllFriends] = useState(false);
  const me = useApi(() => getMyProfile()); // to ask for a username if you don't have one
  const [busyId, setBusyId] = useState<string>(); // the row whose button is working
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { user } = useAuth();

  async function invite() {
    if (!user) return;
    setActionError(undefined);
    await attemptTo(async () => {
      await shareInvite(user.id);
    }, () => {
      setActionError(new Error('Couldn’t open sharing. Try again.'));
    });
  }
  const [actionError, setActionError] = useState<Error>();

  // Run an add/accept/decline/remove, then refresh every list (someone can move from Requests to Friends)
  async function act(p: Person, action: (id: string) => Promise<void>) {
    if (busyId) return;
    setBusyId(p.id);
    setActionError(undefined);
    await attemptTo(async () => {
      await action(p.id);
      // People at Penn keeps its place: the row just changes ("Add" ↔ "Requested") instead of reloading
      people.setStatus(p.id, action === sendFriendRequest ? 'requested' : action === acceptFriendRequest ? 'friends' : 'none');
      results.reload();
      requests.reload();
      sent.reload();
      friends.reload();
    }, (e) => {
      setActionError(e as Error);
    }, () => {
      setBusyId(undefined);
    });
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
            <IconButton
              size={34}
              iconSize={18}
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
    <Screen scroll style={{ paddingTop: 8 }}>
      <BackButton />

      <Heading mobileSize={size.logo}>
        Add friends
      </Heading>

      {/* Find friends: Search · My QR · Invite link */}
      <View style={styles.card}>
        <AppText weight="bold" size={18} style={styles.title}>
          Find friends
        </AppText>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Way icon="search" label="Search" onPress={() => searchRef.current?.focus()} />
          <Way icon="qr-code-outline" label="My QR" onPress={() => router.push('/my-qr')} />
          <Way icon="share-outline" label="Invite link" onPress={invite} />
        </View>
      </View>

      {me.data && !me.data.username && (
        <Pressable onPress={() => router.push('/profile')} style={styles.notice} accessibilityRole="button">
          <Ionicons name="at" size={20} color={colors.forest} />
          <AppText size={14} style={{ flex: 1 }}>
            <AppText weight="bold" size={14}>
              Pick a username
            </AppText>{' '}
            so friends can find you. Tap to open Profile.
          </AppText>
        </Pressable>
      )}

      <SearchBar ref={searchRef} value={search} onChangeText={setSearch} placeholder="Search by username" />
      <ErrorMessage error={actionError} />

      {searching ? (
        // Search results
        <Card title="Results">
          {results.error ? (
            <ErrorMessage error={results.error} onRetry={results.reload} />
          ) : !results.data || (waiting && results.data.length === 0) ? (
            // never say "No one found" for an older search while the new one is on its way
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

          {/* Requests you sent that are still waiting (only when there are some) */}
          <ErrorMessage error={sent.error} onRetry={sent.reload} />
          {!!sent.data?.length && (
            <Card title="Sent requests" count={sent.data.length}>
              <PeopleList people={sent.data} actions={actions} />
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
                No friends yet. Search for people you know above.
              </AppText>
            ) : (
              <>
                <PeopleList people={allFriends ? friends.data : friends.data.slice(0, FRIENDS_SHOWN)} actions={actions} />
                {friends.data.length > FRIENDS_SHOWN && (
                  <Squishy onPress={() => setAllFriends(!allFriends)} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.seeAll}>
                    <AppText weight="semibold" size={14} color={colors.forest}>
                      {allFriends ? 'Show less' : `See all ${friends.data.length}`}
                    </AppText>
                    <Ionicons name={allFriends ? 'chevron-up' : 'chevron-down'} size={16} color={colors.forest} />
                  </Squishy>
                )}
              </>
            )}
          </Card>

          {/* Everyone else at Penn, to scroll through and add (not for the team: they're friends with everyone) */}
          {developer.data === false && (
            <Card title="People at Penn" count={people.total}>
              {people.error && !people.list ? (
                <ErrorMessage error={people.error} onRetry={people.retry} />
              ) : !people.list ? (
                <ActivityIndicator color={colors.forest} style={{ marginVertical: 12 }} />
              ) : people.list.length === 0 ? (
                <AppText color={colors.mutedStrong}>
                  You’re friends with everyone here so far. Send your link to more people.
                </AppText>
              ) : (
                <>
                  <PeopleList people={people.list.map(toRow)} actions={actions} />
                  {people.hasMore && <LoadMoreWhenSeen key={people.list.length} error={people.error} onLoad={people.loadMore} />}
                </>
              )}
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

// One way to find friends: an icon and a label.
function Way({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <Squishy
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      squish={0.88}
      style={[{ flex: 1, alignItems: 'center', gap: 6 }]}
    >
      <View style={styles.wayIcon}>
        <Ionicons name={icon} size={24} color={colors.forest} />
      </View>
      <AppText weight="medium" size={14}>
        {label}
      </AppText>
    </Squishy>
  );
}

// "In bome with you" (people in your groups come first), "Friends with Bryan", "Friends with
// Bryan & Evan", "Friends with Bryan, Evan + 3"; or @username
function toRow(p: PersonToAdd): Person {
  const [a, b] = p.mutualNames;
  const together = p.groupNames.length ? `In ${p.groupNames.join(' & ')} with you` : '';
  const mutual = p.mutuals === 0 ? ''
    : p.mutuals === 1 ? `Friends with ${a}`
    : p.mutuals === 2 ? `Friends with ${a} & ${b}`
    : `Friends with ${a}, ${b} + ${p.mutuals - 2}`;
  return { ...p, detail: together || mutual || (p.username ? `@${p.username}` : '') };
}

// People at Penn: a page at a time, the next one loading as you scroll near the end. Rows you
// add or cancel stay put and just change their button.
function usePeopleToAdd() {
  const [list, setList] = useState<PersonToAdd[]>();
  const [total, setTotal] = useState<number>();
  const [error, setError] = useState<Error>();
  const [attempt, setAttempt] = useState(0);
  const loading = useRef(false);
  const hasMore = !!list && total !== undefined && list.length < total;

  useEffect(() => {
    let cancelled = false;
    getPeopleToAdd(0)
      .then((page) => {
        if (cancelled) return;
        setList(page.people);
        setTotal(page.total);
        setError(undefined);
      })
      .catch((e) => !cancelled && setError(e as Error));
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  async function loadMore() {
    if (loading.current || !list) return;
    loading.current = true;
    setError(undefined);
    await attemptTo(async () => {
      // people you've asked since this loaded aren't on the server's list any more (they're in Sent
      // requests), so count only the rest, or the next page would skip someone
      const asked = list.filter((p) => p.status !== 'none').length;
      const page = await getPeopleToAdd(list.length - asked);
      setList((old) => {
        const seen = new Set((old ?? []).map((p) => p.id));
        return [...(old ?? []), ...page.people.filter((p) => !seen.has(p.id))];
      });
      setTotal(page.total + asked);
    }, (e) => {
      setError(e as Error);
    }, () => {
      loading.current = false;
    });
  }

  return {
    list,
    total,
    error,
    hasMore,
    loadMore: () => void loadMore(),
    retry: () => setAttempt((n) => n + 1),
    setStatus: (id: string, status: FriendStatus) =>
      setList((old) => old?.map((p) => (p.id === id ? { ...p, status } : p))),
  };
}

// The spinner at the end of People at Penn: coming into view (or nearly) loads the next page.
// Keyed by how many are loaded, so each page gets a fresh one.
function LoadMoreWhenSeen({ error, onLoad }: { error?: Error; onLoad: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const spot = useRef<ComponentRef<typeof View>>(null);
  const load = useRef(onLoad);
  useEffect(() => {
    load.current = onLoad;
  });
  useEffect(() => {
    const node = spot.current as unknown as Element | null;
    if (!node || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) load.current();
    }, { rootMargin: '600px' });
    watch.observe(node);
    return () => watch.disconnect();
  }, []);
  return (
    <View ref={spot} style={styles.more}>
      {error ? <ErrorMessage error={error} onRetry={onLoad} /> : <ActivityIndicator color={colors.forest} />}
    </View>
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
      <AppText weight="bold" size={18} style={styles.title}>
        {title}
        {count !== undefined && count > 0 && (
          <AppText weight="bold" size={18} color={colors.mutedStrong}>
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
        {/* tap the photo to see their page (their profile if you're friends, otherwise Add friend) */}
        <PersonAvatar id={p.id} source={p.avatar} name={p.name} size={44} />
        <View style={{ flex: 1 }}>
          <PersonName person={p} weight="bold" size={16} numberOfLines={1} />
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
    <PillButton tone={primary ? 'primary' : 'plain'}
      onPress={onPress}
      disabled={busy}
      accessibilityRole="button"
      style={styles.pill}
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
    </PillButton>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 4, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  // the same height and space below as the title rows on Friends and a group's page
  title: { paddingVertical: 4, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    ...squircle(16),
    backgroundColor: colors.surface,
  },
  wayIcon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  divider: { height: 1, backgroundColor: colors.line },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start', paddingTop: 6 },
  more: { height: 56, alignItems: 'center', justifyContent: 'center' },
  pill: {
    height: 34,
    minWidth: 34,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 12,
  },
}));
