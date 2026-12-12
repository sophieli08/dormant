import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { OptionSheet } from '@/components/OptionSheet';
import { PillButton } from '@/components/PillButton';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getCollegeHouses, getMyDorm, getMySchool, setMyDorm } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import Ionicons from '@/components/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { attempt, attemptSync } from '@/lib/attempt';

const HIDDEN_KEY = 'dormant.dormPrompt.hidden';
const OFF_CAMPUS = '(off campus)';

function wasHidden() {
  return attemptSync(() => {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  }, () => {
    return false;
  });
}

// Home: "Which college house (Georgia Tech: residence hall) do you live in?" for anyone who hasn't set a dorm yet (new accounts,
// and everyone from before dorms). Picking one makes the "My dorm" spot, like Profile → Dorm.
// "I don't live in a college house" or × hides it on this device; Profile can still set it.
export function DormPrompt({ onSet }: { onSet?: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const dorm = useApi(() => getMyDorm(), [], 'my-dorm');
  const [choosing, setChoosing] = useState(false);
  const none = dorm.data === null; // loaded, and no dorm set
  const houses = useApi(() => (none ? getCollegeHouses() : Promise.resolve(null)), [none], 'college-houses');
  const [hidden, setHidden] = useState(wasHidden);
  const school = useApi(() => getMySchool(), []);
  const word = school.data?.dormWord ?? 'dorm'; // "college house"
  const [set, setSet] = useState(false); // just picked one: gone right away
  const [error, setError] = useState<Error>();
  useRefreshOnReturn(dorm.reload); // set on Profile meanwhile

  if (hidden || set || dorm.data !== null) return null; // undefined = still loading: nothing yet either

  function hide() {
    attemptSync(() => {
      localStorage.setItem(HIDDEN_KEY, '1');
    }, () => {});
    setHidden(true);
  }

  async function pick(house: string) {
    if (house === OFF_CAMPUS) return hide();
    setError(undefined);
    setSet(true);
    await attempt(async () => {
      await setMyDorm(house);
      dorm.reload();
      onSet?.(); // Home's spots: "My dorm" is one now
    }, (e) => {
      setSet(false);
      setError(e as Error);
    });
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.card}>
        <View style={styles.icon}>
          <Ionicons name="bed-outline" size={24} color={colors.forest} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText weight="bold" size={16}>
            Where do you live?
          </AppText>
          <AppText size={13} color={colors.mutedStrong}>
            Add your {word} as a spot
          </AppText>
        </View>
        <PillButton tone="primary" onPress={() => setChoosing(true)} accessibilityRole="button" accessibilityLabel={`Choose your ${word}`} style={styles.add}>
          <AppText weight="bold" size={15} color={colors.onPrimary}>
            Choose
          </AppText>
        </PillButton>
        <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Don’t show this again" style={styles.close}>
          <Ionicons name="close" size={16} color={colors.mutedStrong} />
        </Pressable>
      </View>
      <ErrorMessage error={error} />

      <OptionSheet
        visible={choosing}
        title={`Your ${word}`}
        options={[
          ...(houses.data ?? []).map((h) => ({ value: h.name, label: h.name })),
          { value: OFF_CAMPUS, label: `I don’t live in a ${word}` },
        ]}
        selected=""
        onSelect={pick}
        onClose={() => setChoosing(false)}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    paddingRight: 30,
    backgroundColor: colors.surface,
    ...squircle(20),
  },
  icon: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.cream, ...squircle(11) },
  add: { height: 36, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', top: 8, right: 8 },
}));
