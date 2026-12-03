import { AppText } from '@/components/AppText';
import { useColors } from '@/constants/theme';
import { focusLine, getFocusScore, type FocusScore } from '@/lib/focus';
import type { StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

// "◎ 92% focused · left the app 3 times" for a finished session (focus.ts).
// Shows nothing for sessions this device didn't track (older ones, or ones from another device).
export function FocusScoreLine({ session, centered = false }: { session: StudySession; centered?: boolean }) {
  const colors = useColors();
  const [score, setScore] = useState<FocusScore | null>(null);
  useEffect(() => {
    getFocusScore(session).then(setScore);
  }, [session]);
  if (!score) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: centered ? 'center' : 'flex-start' }}>
      <Ionicons name="locate-outline" size={18} color={colors.sage} />
      <AppText weight="semibold" size="body" color={colors.sage}>
        {focusLine(score)}
      </AppText>
    </View>
  );
}
