import { AppText } from '@/components/AppText';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import type { Friend } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';

export function GuestChip({ friend, picked, onToggle }: { friend: Friend; picked: boolean; onToggle: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const text = picked ? colors.onPrimary : colors.forest;

  return (
    <View style={[styles.chip, picked && styles.picked]}>
      <PersonAvatar id={friend.id} name={friend.name} source={friend.avatar} size={26} plain />
      <Squishy
        onPress={onToggle}
        squish={0.9}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: picked }}
        accessibilityLabel={`Invite ${friend.name}`}
        style={styles.selection}
      >
        <AppText weight="semibold" size="caption" color={text}>{friend.name.split(' ')[0]}</AppText>
        {picked && <Ionicons name="checkmark" size={15} color={text} aria-hidden />}
      </Squishy>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: { flexDirection: 'row', alignItems: 'center', paddingLeft: 6, backgroundColor: colors.surface, ...squircle(20) },
  picked: { backgroundColor: colors.primary },
  selection: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 8, paddingRight: 12 },
}));
