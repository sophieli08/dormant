import { spotHeading } from '@/lib/format';
import { AppText } from '@/components/AppText';
import { useRecording } from '@/lib/recording';
import type { Friend } from '@/types';
import { Link } from 'expo-router';
import type { ComponentProps } from 'react';

export function FriendSpotLink({ friend, onOpen, children, ...text }: ComponentProps<typeof AppText> & {
  friend: Friend;
  onOpen?: () => void;
}) {
  const recording = useRecording();
  const label = <AppText {...text}>{children ?? spotHeading(friend.studyingAt ?? '')}</AppText>;
  if (!friend.studyingAtId || recording) return label;
  return (
    <Link href={{ pathname: '/spot/[id]', params: { id: friend.studyingAtId } }} asChild onPress={onOpen}>
      {label}
    </Link>
  );
}
