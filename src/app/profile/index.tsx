import { ProfilePage } from '@/components/profile/ProfilePage';
import { useAuth } from '@/lib/auth';

export default function MyProfileRoute() {
  const { user } = useAuth();
  return user && <ProfilePage value={user.id} by="id" />;
}
