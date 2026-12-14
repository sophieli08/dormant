import { ProfilePage } from '@/components/profile/ProfilePage';
import { useLocalSearchParams } from 'expo-router';

export default function ProfileByUsername() {
  const { username } = useLocalSearchParams<{ username: string }>();
  return <ProfilePage value={username} by="username" />;
}
