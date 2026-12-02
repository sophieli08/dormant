import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SquircleImage } from '@/components/SquircleImage';
import { ExportGifButton } from '@/components/timelapse/ExportGifButton';
import { ShareTimelapse } from '@/components/timelapse/ShareTimelapse';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { deleteSession, getSession, updateSession } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { fullDayLabel, sessionHours, timeLabel } from '@/lib/format';
import { deleteTimelapse, listFrames } from '@/lib/timelapse';
import { useApi } from '@/lib/useApi';
import type { StudySession } from '@/types';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';

// "Recent Session – Tangen Hall" in Figma: one finished session, with notes you can edit.
export default function SessionDetail() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: loaded, error, reload } = useApi(() => getSession(id), [id]);
  const [saved, setSaved] = useState<StudySession>(); // the latest version after you save edits
  const session = saved ?? loaded;

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <Pressable onPress={() => router.back()} hitSlop={12} style={{ alignSelf: 'flex-start' }} accessibilityRole="button" accessibilityLabel="Back">
        <Ionicons name="arrow-back" size={28} color={colors.forest} />
      </Pressable>

      {session ? (
        <Details session={session} onSaved={setSaved} />
      ) : error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 80 }} />
      )}
    </Screen>
  );
}

function Details({ session, onSaved }: { session: StudySession; onSaved: (s: StudySession) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error>();
  const [frames] = useState(() => listFrames(session.id)); // timelapse photos, if any
  const [project, setProject] = useState(session.project ?? '');
  const [tag, setTag] = useState(session.projectTag ?? '');
  const [notes, setNotes] = useState(session.notes ?? '');
  const changed =
    editing &&
    (project.trim() !== (session.project ?? '') ||
      tag.trim() !== (session.projectTag ?? '') ||
      notes.trim() !== (session.notes ?? ''));

  // Leaving (back arrow or swipe) with unsaved edits: ask first
  usePreventRemove(changed, ({ repeat }) => {
    confirm('Discard your changes?', undefined, 'Discard').then((ok) => {
      if (ok) repeat();
    });
  });

  function startEditing() {
    setProject(session.project ?? '');
    setTag(session.projectTag ?? '');
    setNotes(session.notes ?? '');
    setSaveError(undefined);
    setEditing(true);
  }

  function cancel() {
    setSaveError(undefined);
    setEditing(false);
  }

  const [deleting, setDeleting] = useState(false);

  async function handleDelete() {
    const ok = await confirm(
      'Delete this session?',
      `${sessionHours(session)} hours at ${session.spot.name} will be removed from your stats. This can’t be undone.`,
      'Delete',
    );
    if (!ok) return;
    setDeleting(true);
    setSaveError(undefined);
    try {
      await deleteSession(session.id);
      if (frames.length) deleteTimelapse(session.id);
      router.back(); // Sessions refreshes its list when it's shown again
    } catch (e) {
      setSaveError(e as Error);
      setDeleting(false);
    }
  }

  async function save() {
    setSaving(true);
    setSaveError(undefined);
    try {
      onSaved(await updateSession(session.id, { project: project.trim(), projectTag: tag.trim(), notes: notes.trim() }));
      setEditing(false);
    } catch (e) {
      setSaveError(e as Error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <SquircleImage source={session.spot.image} style={styles.photo} />

      <View style={{ gap: 6 }}>
        <AppText weight="bold" size={34}>
          {session.spot.name}
        </AppText>
        <View style={styles.inline}>
          <Ionicons name="calendar-outline" size={22} color={colors.forest} />
          <AppText weight="medium">{fullDayLabel(session.startedAt)}</AppText>
        </View>
      </View>

      {/* Time | Project card */}
      <View style={styles.card}>
        <View style={styles.half}>
          <Ionicons name="time-outline" size={36} color={colors.forest} />
          <View style={{ flex: 1 }}>
            <AppText weight="bold" size={22}>
              {sessionHours(session)} hours
            </AppText>
            {session.endedAt && (
              <AppText weight="medium" size={14} numberOfLines={1} adjustsFontSizeToFit>
                {timeLabel(session.startedAt)} - {timeLabel(session.endedAt)}
              </AppText>
            )}
          </View>
        </View>
        <View style={styles.cardDivider} />
        <View style={styles.half}>
          <MaterialCommunityIcons name="bullseye-arrow" size={34} color={colors.forest} />
          <View style={{ flex: 1 }}>
            {editing ? (
              <>
                <TextInput value={project} onChangeText={setProject} placeholder="Project" placeholderTextColor={colors.sage} style={[styles.input, { fontFamily: fonts.bold, fontSize: textSize(20) }]} />
                <TextInput value={tag} onChangeText={setTag} placeholder="Tag" placeholderTextColor={colors.sage} style={styles.input} />
              </>
            ) : (
              <>
                <AppText weight="bold" size={22} numberOfLines={1}>
                  {session.project || 'No project'}
                </AppText>
                {!!session.projectTag && (
                  <AppText weight="medium" size={14} numberOfLines={1}>
                    {session.projectTag}
                  </AppText>
                )}
              </>
            )}
          </View>
        </View>
      </View>

      {frames.length > 0 && (
        <>
          <AppText weight="bold" size={24}>
            Timelapse
          </AppText>
          <TimelapsePlayer frames={frames} />
          <ShareTimelapse sessionId={session.id} frames={frames} shared={session.sharedFrames} />
          <ExportGifButton frames={frames} />
        </>
      )}

      {/* Notes */}
      <AppText weight="bold" size={24}>
        Session Notes
      </AppText>
      <View style={styles.notes}>
        {editing ? (
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="What did you get done? What's next?"
            placeholderTextColor={colors.sage}
            multiline
            autoFocus
            style={[styles.input, { flex: 1, textAlignVertical: 'top' }]}
          />
        ) : (
          <AppText style={{ flex: 1 }} color={session.notes ? colors.forest : colors.mutedStrong}>
            {session.notes || 'No notes yet. Tap Edit Session to add some.'}
          </AppText>
        )}
      </View>

      <ErrorMessage error={saveError} />
      {editing ? (
        <>
          <Button big title="Save Changes" icon="checkmark" onPress={save} loading={saving} />
          <Button outline title="Cancel" onPress={cancel} disabled={saving} />
        </>
      ) : (
        <>
          <Button big outline title="Edit Session" icon="pencil-outline" onPress={startEditing} />
          <Pressable
            onPress={handleDelete}
            disabled={deleting}
            hitSlop={8}
            accessibilityRole="button"
            style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}
          >
            {deleting ? (
              <ActivityIndicator color={colors.error} />
            ) : (
              <>
                <Ionicons name="trash-outline" size={18} color={colors.error} />
                <AppText weight="semibold" color={colors.error}>
                  Delete session
                </AppText>
              </>
            )}
          </Pressable>
        </>
      )}
    </>
  );
}

const useStyles = makeStyles((colors) => ({
  photo: { width: '100%', height: 185 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    ...squircle(radius.input),
    backgroundColor: colors.sageTint,
  },
  half: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 },
  cardDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.line },
  notes: {
    minHeight: 150,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    ...squircle(radius.input),
    backgroundColor: colors.notes,
  },
  input: { fontFamily: fonts.regular, fontSize: textSize(16), color: colors.forest, paddingVertical: 2 },
}));