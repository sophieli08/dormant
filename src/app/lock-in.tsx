import { ErrorMessage } from '@/components/ErrorMessage';
import { Heading } from '@/components/Heading';
import { BackButton } from '@/components/IconButton';
import { LockInCard, LockInPlaceholder } from '@/components/LockInCard';
import { Screen } from '@/components/Screen';
import { size } from '@/constants/theme';
import { getActiveSession, getMyProfile, getSpots } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useMyLocation } from '@/lib/useMyLocation';
import { useSettings } from '@/lib/settings';
import { router } from 'expo-router';
import { useEffect } from 'react';

// Start a session (and its timelapse) on a page of its own: the + by the tabs opens it.
// The same form as Home's Lock in card; once it starts, the timer replaces this page.
export default function LockIn() {
  const spots = useApi(() => getSpots());
  const profile = useApi(() => getMyProfile());
  const active = useApi(() => getActiveSession());
  const { suggest } = useSettings();
  const here = useMyLocation(suggest === 'nearest');

  // one is already running (started on another device): go to it
  useEffect(() => {
    if (active.data) router.replace('/session');
  }, [active.data]);

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <BackButton />
      <Heading mobileSize={size.logo}>Lock in</Heading>
      {active.data === null || active.error ? (
        <LockInCard spots={spots.data} profile={profile.data} here={here} onSpotsChanged={spots.reload} replace />
      ) : (
        <LockInPlaceholder />
      )}
      <ErrorMessage error={spots.error ?? active.error} onRetry={() => { spots.reload(); active.reload(); }} />
    </Screen>
  );
}
