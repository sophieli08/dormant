import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import { OptionSheet } from '@/components/OptionSheet';
import { Squishy } from '@/components/Squishy';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getCollegeHouses, getMyDorm, setMyDorm } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { useRefreshOnReturn } from '@/lib/useRefreshOnReturn';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

const HIDDEN_KEY = 'dormant.dormPrompt.hidden';
const OFF_CAMPUS = '(off campus)';

function wasHidden() {
  try {
    return localStorage.getItem(HIDDEN_KEY) === '1';
  } catch {
    return false;
  }
}

// Home: "Which college house do you live in?" for anyone who hasn't set a dorm yet (new accounts,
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
  const [set, setSet] = useState(false); // just picked one: gone right away
  const [error, setError] = useState<Error>();
  useRefreshOnReturn(dorm.reload); // set on Profile meanwhile

  if (hidden || set || dorm.data !== null) return null; // undefined = still loading: nothing yet either

  function hide() {
    try {
      localStorage.setItem(HIDDEN_KEY, '1');
    } catch {}
    setHidden(true);
  }

  async function pick(house: string) {
    if (house === OFF_CAMPUS) return hide();
    setError(undefined);
    setSet(true);
    try {
      await setMyDorm(house);
      dorm.reload();
      onSet?.(); // Home's spots: "My dorm" is one now
    } catch (e) {
      setSet(false);
      setError(e as Error);
    }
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
            Add your college house as a spot
          </AppText>
        </View>
        <Squishy onPress={() => setChoosing(true)} squish={0.9} accessibilityRole="button" accessibilityLabel="Choose your college house" style={styles.add}>
          <AppText weight="bold" size={15} color={colors.onPrimary}>
            Choose
          </AppText>
        </Squishy>
        <Pressable onPress={hide} hitSlop={10} accessibilityRole="button" accessibilityLabel="Don’t show this again" style={styles.close}>
          <Ionicons name="close" size={16} color={colors.mutedStrong} />
        </Pressable>
      </View>
      <ErrorMessage error={error} />

      <OptionSheet
        visible={choosing}
        title="Your college house"
        options={[
          ...(houses.data ?? []).map((h) => ({ value: h.name, label: h.name, sub: h.firstYear ? 'First-year house' : undefined })),
          { value: OFF_CAMPUS, label: 'I don’t live in a college house' },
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
  add: { height: 36, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, ...squircle(10) },
  close: { position: 'absolute', top: 8, right: 8 },
}));
