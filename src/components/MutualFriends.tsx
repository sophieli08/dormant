import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { makeStyles, screenPadding, useColors } from '@/constants/theme';
import type { Friend } from '@/types';
import { ScrollView, View } from 'react-native';

// "3 mutual friends": the people you and this person are both friends with, in a row you can
// scroll; tap one to open their profile. Nothing at all when you have none in common.
export function MutualFriends({ friends }: { friends: Friend[] | null | undefined }) {
  const colors = useColors();
  const styles = useStyles();
  if (!friends?.length) return null;

  return (
    <View style={{ gap: 10 }}>
      <AppText weight="semibold" size={15} color={colors.mutedStrong}>
        {friends.length} mutual {friends.length === 1 ? 'friend' : 'friends'}
      </AppText>
      {/* bleeds to the screen edges so the row scrolls under them */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.row}>
        {friends.map((f) => (
          <View key={f.id} style={styles.person}>
            <PersonAvatar id={f.id} username={f.username} source={f.avatar} name={f.name} size={56} />
            <PersonName person={f} size={12} numberOfLines={1} style={styles.name}>
              {f.name.split(' ')[0]}
            </PersonName>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  scroll: { marginHorizontal: -screenPadding },
  row: { paddingHorizontal: screenPadding, gap: 14 },
  person: { alignItems: 'center', gap: 4, width: 60 },
  name: { textAlign: 'center', alignSelf: 'stretch' },
}));
