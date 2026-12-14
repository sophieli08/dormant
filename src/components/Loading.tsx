import { useColors } from '@/constants/theme';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

// The spinner while a screen or a section loads, in the same place everywhere.
//   <Loading />         a whole screen: a little way down from the title
//   <Loading section /> a list inside a screen (friends, comments, more sessions)
// It waits a moment before showing, so a quick load never flashes a spinner.
export function Loading({ section = false }: { section?: boolean }) {
  const colors = useColors();
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setShown(true), 250);
    return () => clearTimeout(timer);
  }, []);
  return (
    <View style={{ height: 24, marginVertical: section ? 12 : 40, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Loading">
      {shown && <ActivityIndicator color={colors.forest} />}
    </View>
  );
}
