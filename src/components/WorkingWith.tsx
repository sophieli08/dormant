import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PillButton } from '@/components/PillButton';
import { Squishy } from '@/components/Squishy';
import { GuestChip } from '@/components/plans/GuestChip';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getFriends, setSessionMates } from '@/lib/api';
import { listNames } from '@/lib/plans';
import { useApi } from '@/lib/useApi';
import type { SessionMate, StudySession } from '@/types';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, useWindowDimensions, View } from 'react-native';
import { attempt } from '@/lib/attempt';

const MAX_MATES = 10;

/** "Who are you working with?": tag the friends you're studying with, on the timer or afterwards.
 *  They show on your post ("with Shaurya"), and you on theirs if they were timing too. */
export function WorkingWith({ session, onChange }: { session: StudySession; onChange: (s: StudySession) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [picking, setPicking] = useState(false);
  const mates = session.mates;
  const names = mates.map((m) => m.name.split(' ')[0]);

  return (
    <>
      <Squishy
        onPress={() => setPicking(true)}
        squish={0.97}
        accessibilityRole="button"
        accessibilityLabel={mates.length ? `Working with ${listNames(names)}. Change who you're with.` : 'Tag friends you’re working with'}
        style={styles.card}
      >
        {mates.length > 0 ? <Faces mates={mates} /> : (
          <View style={styles.iconSlot}>
            <Ionicons name="people-outline" size={24} color={colors.sage} />
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <AppText weight="bold" size={16} numberOfLines={1}>
            {mates.length ? `With ${listNames(names)}` : 'Who are you working with?'}
          </AppText>
          <AppText size={14} color={colors.mutedStrong} numberOfLines={1}>
            {mates.length ? 'Tagged on your timelapse' : 'Tag friends studying with you'}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.mutedStrong} />
      </Squishy>
      <MatesSheet session={session} visible={picking} onClose={() => setPicking(false)} onSaved={onChange} />
    </>
  );
}

// Up to 3 overlapping faces
function Faces({ mates }: { mates: SessionMate[] }) {
  const styles = useStyles();
  const shown = mates.slice(0, 3);
  return (
    <View style={{ width: 30 + 18 * (shown.length - 1), height: 34 }}>
      {shown.map((m, i) => (
        <View key={m.id} style={[styles.face, { left: i * 18, zIndex: 3 - i }]}>
          <PersonAvatar id={m.id} name={m.name} source={m.avatar} size={26} plain />
        </View>
      ))}
    </View>
  );
}

// Your friends as chips, the ones studying at the same spot right now first.
function MatesSheet({ session, visible, onClose, onSaved }: { session: StudySession; visible: boolean; onClose: () => void; onSaved: (s: StudySession) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const [picked, setPicked] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();

  // each time it opens: start from who's tagged now
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPicked(session.mates.map((m) => m.id));
      setError(undefined);
    }
  }

  const running = !session.endedAt;
  const here = (f: { studyingAtId?: string }) => running && f.studyingAtId === session.spot.id; // the spot, not its name
  const list = [...(friends.data ?? [])].sort((a, b) => Number(here(b)) - Number(here(a)));
  const hereNames = list.filter(here).map((f) => f.name.split(' ')[0]);
  const current = session.mates.map((m) => m.id);
  const changed = picked.length !== current.length || picked.some((id) => !current.includes(id));

  function toggle(id: string) {
    setError(undefined);
    setPicked((ids) => {
      if (ids.includes(id)) return ids.filter((x) => x !== id);
      if (ids.length >= MAX_MATES) {
        setError(new Error(`Tag at most ${MAX_MATES} friends`));
        return ids;
      }
      return [...ids, id];
    });
  }

  async function save() {
    if (saving) return;
    if (!changed) return onClose();
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      onSaved(await setSessionMates(session.id, picked));
      onClose();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  const pickedNames = list.filter((f) => picked.includes(f.id)).map((f) => f.name.split(' ')[0]);

  return (
    <BottomSheet visible={visible} title="Who are you working with?" onClose={onClose}>
      {!friends.data ? (
        friends.error ? (
          <ErrorMessage error={friends.error} onRetry={friends.reload} />
        ) : (
          <ActivityIndicator color={colors.forest} style={{ marginVertical: 40 }} />
        )
      ) : list.length === 0 ? (
        <AppText size={15} color={colors.mutedStrong} style={{ marginVertical: 16 }}>
          Add friends to tag them.
        </AppText>
      ) : (
        <>
          <AppText size={14} color={colors.mutedStrong}>
            {hereNames.length > 0
              ? `${listNames(hereNames)} ${hereNames.length === 1 ? 'is' : 'are'} at ${session.spot.name} now. `
              : 'They’ll show on your timelapse, and you on theirs. '}
            Only your own timer counts toward your hours.
          </AppText>
          <ScrollView style={{ maxHeight: height * 0.5 }} contentContainerStyle={styles.wrap} showsVerticalScrollIndicator={false}>
            {list.map((f) => (
              <GuestChip key={f.id} friend={f} picked={picked.includes(f.id)} onToggle={() => toggle(f.id)} label={`Tag ${f.name}`} />
            ))}
          </ScrollView>
          <ErrorMessage error={error} />
          <PillButton tone="primary" onPress={save} disabled={saving} accessibilityRole="button" style={styles.save}>
            {saving ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <AppText weight="bold" size={18} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                {!changed ? 'Done' : pickedNames.length ? `With ${listNames(pickedNames)}` : 'Working alone'}
              </AppText>
            )}
          </PillButton>
        </>
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    ...squircle(22),
    backgroundColor: colors.surface,
  },
  iconSlot: { width: 32, alignItems: 'center' },
  face: {
    position: 'absolute',
    top: 2,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: colors.surface, // the card behind (white would glow in dark mode)
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingVertical: 8 },
  save: {
    height: 56,
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
}));
