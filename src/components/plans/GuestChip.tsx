import { AppText } from '@/components/AppText';
import { Avatar } from '@/components/Avatar';
import { Squishy } from '@/components/Squishy';
import { makeStyles, useColors } from '@/constants/theme';
import type { Friend } from '@/types';
import Ionicons from '@/components/Ionicons';
import { View } from 'react-native';

// A friend you can pick (new group, new plan, invites). The whole chip, photo included, picks them:
// the photo doesn't open their profile here.
// label: what a screen reader says ("Invite Ryan" unless given)
// detailed: their whole name and @username, for telling apart friends who share a first name
export function GuestChip({ friend, picked, onToggle, label, detailed = false }: { friend: Friend; picked: boolean; onToggle: () => void; label?: string; detailed?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  const text = picked ? colors.onPrimary : colors.forest;

  return (
    <Squishy
      onPress={onToggle}
      squish={0.9}
      accessibilityRole="checkbox"
      aria-checked={picked}
      accessibilityLabel={label ?? `Invite ${friend.name}`}
      style={[styles.chip, detailed && styles.detailed, picked && styles.picked]}
    >
      <Avatar source={friend.avatar} size={detailed ? 34 : 26} name={friend.name} id={friend.id} />
      {detailed ? (
        <View style={{ flexShrink: 1 }}>
          <AppText weight="semibold" size={14} color={text} numberOfLines={1}>{friend.name}</AppText>
          {friend.username && (
            <AppText size={12} color={picked ? colors.onPrimary : colors.mutedStrong} numberOfLines={1}>@{friend.username}</AppText>
          )}
        </View>
      ) : (
        <AppText weight="semibold" size={14} color={text}>{friend.name.split(' ')[0]}</AppText>
      )}
      {picked && <Ionicons name="checkmark" size={15} color={text} aria-hidden />}
    </Squishy>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 7, paddingRight: 12, backgroundColor: colors.surface, borderRadius: 999 },
  detailed: { height: 'auto', minHeight: 48, paddingVertical: 6, paddingLeft: 7, paddingRight: 14, maxWidth: '100%' },
  picked: { backgroundColor: colors.primary },
}));
