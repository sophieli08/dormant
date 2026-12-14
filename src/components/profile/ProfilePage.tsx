import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import { ProfilePlaceholder } from '@/components/ProfilePlaceholder';
import { Screen } from '@/components/Screen';
import { getPerson } from '@/lib/api';
import { usernameHref } from '@/lib/profileLink';
import { useApi } from '@/lib/useApi';
import { Redirect } from 'expo-router';
import { AddFriendProfile } from './AddFriendProfile';
import { FriendProfile } from './FriendProfile';
import MyProfile from './MyProfile';

export function ProfilePage({ value, by }: { value: string; by: 'id' | 'username' }) {
  const { data: person, error, reload, loading } = useApi(() => getPerson(value, by), [value, by]);
  if (error || !person) {
    return (
      <Screen style={{ paddingTop: 8 }}>
        <BackButton />
        {error ? <ErrorMessage error={error} onRetry={reload} /> : <ProfilePlaceholder avatarSize={84} />}
      </Screen>
    );
  }

  if (person.username && (by === 'id' || value !== person.username)) {
    return <Redirect href={usernameHref(person.username)} />;
  }
  if (person.isYou) return <MyProfile />;
  if (person.status === 'friends') return <FriendProfile key={person.id} person={person} reload={reload} loading={loading} />;
  return <AddFriendProfile key={person.id} person={person} reload={reload} />;
}
