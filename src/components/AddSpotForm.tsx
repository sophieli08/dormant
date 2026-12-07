import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { GlassSwitch } from '@/components/GlassSwitch';
import { PillButton } from '@/components/PillButton';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { addMySpot } from '@/lib/api';
import { getMyLocation } from '@/lib/location';
import type { LatLng } from '@/lib/spots';
import { useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { attempt } from '@/lib/attempt';

type Props = {
  here?: LatLng | null; // the spot goes where you are now, on its own (not inside a nearby building)
  placeholder?: string;
  onAdded: (spotId: string) => void;
};

// "Have a study spot that isn't here?": add it just for yourself (only you see it), and pitch it to
// the Dormant team to add for everyone. Used in "Where in Hill?" and the Lock in spot list. It's
// placed where you are, so Lock in suggests it the next time you're there.
export function AddSpotForm({ here, placeholder = 'Name it, e.g. 3rd floor lounge', onAdded }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [name, setName] = useState('');
  const [pitch, setPitch] = useState(true);
  const [note, setNote] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<Error>();
  const [pitched, setPitched] = useState(false);

  async function add() {
    if (adding || !name.trim()) return;
    setAdding(true);
    setError(undefined);
    await attempt(async () => {
      // where you are isn't known yet: ask now (you just tapped Add), so the spot gets a distance
      // ("0.2 mi away") and Lock in suggests it next time you're here
      const where = here ?? (await getMyLocation('manual'));
      const id = await addMySpot({ name, here: where, pitch, note });
      setPitched(pitch);
      setName('');
      setNote('');
      onAdded(id);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setAdding(false);
    });
  }

  return (
    <View style={{ gap: 10 }}>
      <View style={{ gap: 2 }}>
        <AppText weight="semibold" size={15}>
          Have a study spot that isn’t here?
        </AppText>
        <AppText size={13} color={colors.mutedStrong}>
          Add it for yourself, or pitch it to us for everyone.
          {here ? ' It’s pinned where you are now, so it’ll come up next time you’re here.' : ' Turn on location so it comes up when you’re here.'}
        </AppText>
      </View>

      <View style={styles.newRow}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={placeholder}
          placeholderTextColor={colors.placeholder}
          maxLength={40}
          returnKeyType="done"
          onSubmitEditing={add}
          autoCapitalize="words"
          accessibilityLabel="Spot name"
          style={styles.input}
        />
        <PillButton tone="primary"
          onPress={add}
          disabled={adding || !name.trim()}
          accessibilityRole="button"
          accessibilityLabel="Add spot"
          style={[styles.addButton, !name.trim() && { opacity: 0.5 }]}
        >
          {adding ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <AppText weight="bold" size={15} color={colors.onPrimary}>
              Add
            </AppText>
          )}
        </PillButton>
      </View>

      <View style={styles.pitchRow}>
        <AppText size={14} style={{ flex: 1 }}>
          Pitch it to the dormant team
        </AppText>
        <GlassSwitch value={pitch} onValueChange={setPitch} accessibilityLabel="Pitch it to the dormant team" />
      </View>
      {pitch && (
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Why it’s good (optional): quiet, outlets, open late…"
          placeholderTextColor={colors.placeholder}
          maxLength={300}
          accessibilityLabel="Why it’s a good spot"
          style={[styles.input, { flex: undefined }]}
        />
      )}
      {pitched && !error && (
        <AppText size={13} color={colors.mutedStrong}>
          Thanks! We’ll take a look.
        </AppText>
      )}
      <ErrorMessage error={error} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  newRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  pitchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
  input: {
    flex: 1,
    minHeight: 44,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
  addButton: { height: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
}));
