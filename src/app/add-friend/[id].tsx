import { ProfilePage } from '@/components/profile/ProfilePage';
import { useLocalSearchParams } from 'expo-router';

export default function PersonById() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ProfilePage value={id} by="id" />;
}
