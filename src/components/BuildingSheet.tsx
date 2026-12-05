import { AddSpotForm } from '@/components/AddSpotForm';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { makeStyles, useColors } from '@/constants/theme';
import type { LatLng } from '@/lib/spots';
import type { Spot } from '@/types';
import Ionicons from '@/components/Ionicons';
import { Fragment } from 'react';
import { Pressable, ScrollView, View } from 'react-native';

type Props = {
  building: string | null; // open for this building; null = closed
  spots: Spot[];           // the spots in it (everyone's, and yours)
  selected?: string;
  onPick: (spotId: string) => void;   // a spot, or one you just added
  onAdded?: () => void;               // you added or removed a spot: reload the list
  onRemove?: (spot: Spot) => void;    // remove one you added (the trash on its row)
  here?: LatLng | null;               // where you are: a spot you add goes here, on its own
  onClose: () => void;
};

// "Where in Hill College House?": when the nearest spot shares its building with others,
// pick which one you're in. Your dorm comes first; spots you added yourself say "Just you".
// Not listed? Add it just for yourself (and pitch it to the team): it goes where you are, on its
// own, not inside this building. Spots you added have a trash button.
export function BuildingSheet({ building, spots, selected, onPick, onAdded, onRemove, here, onClose }: Props) {
  const colors = useColors();
  const styles = useStyles();

  function pick(id: string) {
    onPick(id);
    onClose();
  }

  // your dorm, then everyone's spots, then the ones you added
  const rank = (s: Spot) => (s.isDorm ? 0 : s.mine ? 2 : 1);
  const sorted = [...spots].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));

  return (
    <BottomSheet visible={!!building} title={`Where in ${building ?? ''}?`} onClose={onClose}>
      <ScrollView style={{ maxHeight: 520 }} bounces={false} keyboardShouldPersistTaps="handled">
        {sorted.map((s, i) => {
          const on = s.id === selected;
          const sub = [s.isDorm ? 'Your dorm' : s.mine ? 'Just you' : null, s.studyingCount > 0 ? `${s.studyingCount} studying` : null, s.isDorm ? null : s.todayHours];
          return (
            <Fragment key={s.id}>
              {i > 0 && <View style={styles.divider} />}
              <Pressable
                onPress={() => pick(s.id)}
                accessibilityRole="radio"
                aria-checked={on}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              >
                <View style={{ flex: 1, minWidth: 0, gap: 4 }}>
                  <AppText weight={on ? 'semibold' : 'medium'} size={17}>
                    {s.name}
                  </AppText>
                  <AppText size={13} color={colors.mutedStrong}>
                    {sub.filter(Boolean).join(' · ')}
                  </AppText>
                </View>
                {on && <Ionicons name="checkmark" size={22} color={colors.sage} />}
                {s.mine && !s.isDorm && onRemove && (
                  <Pressable onPress={() => onRemove(s)} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Remove ${s.name}`} style={({ pressed }) => [{ padding: 6 }, pressed && { opacity: 0.5 }]}>
                    <Ionicons name="trash-outline" size={20} color={colors.mutedStrong} />
                  </Pressable>
                )}
              </Pressable>
            </Fragment>
          );
        })}

        <View style={styles.add}>
          <AddSpotForm
            here={here}
            placeholder={building?.startsWith('Hill') ? 'e.g. Hill 3 Green' : 'e.g. the café next door'}
            onAdded={(id) => {
              onAdded?.();
              pick(id);
            }}
          />
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { height: 1, backgroundColor: colors.line },
  add: { marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: colors.line },
}));
