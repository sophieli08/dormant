import { timelapseSeconds } from '@/lib/timelapseMedia';
import { AppText } from '@/components/AppText';
import { Heading } from '@/components/Heading';
import { BackButton, goBack } from '@/components/IconButton';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Screen } from '@/components/Screen';
import { SquircleImage } from '@/components/SquircleImage';
import { Squishy } from '@/components/Squishy';
import { TopicChips, TopicSheet } from '@/components/Topics';
import { WorkingWith } from '@/components/WorkingWith';
import { SongPicker } from '@/components/songs/SongPicker';
import { ShareCard } from '@/components/timelapse/ShareCard';
import { ShareTimelapse } from '@/components/timelapse/ShareTimelapse';
import { Caption } from '@/components/feed/Caption';
import { TimelapsePlayer } from '@/components/timelapse/TimelapsePlayer';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { deleteSession, getSession, getSessionSong, setSessionSong, unshareTimelapse, updateSession } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { formatDuration, fullDayLabel, placesLabel, sessionDuration, spotTimes, timeLabel } from '@/lib/format';
import { deleteTimelapse } from '@/lib/timelapse';
import { useTimelapse } from '@/lib/useLocalTimelapse';
import { useApi } from '@/lib/useApi';
import type { StudySession, Topic } from '@/types';
import type { Song } from '@/lib/songs';
import Ionicons from '@/components/Ionicons';
import { useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { attempt } from '@/lib/attempt';

// "Recent Session – Tangen Hall" in Figma: one finished session, with notes you can edit.
export default function SessionDetail() {
  const colors = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: loaded, error, reload } = useApi(() => getSession(id), [id], 'session');
  const [saved, setSaved] = useState<StudySession>(); // the latest version after you save edits
  const session = saved ?? loaded;

  return (
    <Screen scroll style={{ paddingTop: 8 }}>
      <BackButton />

      {session ? (
        <Details key={session.id} session={session} onSaved={setSaved} />
      ) : error ? (
        <ErrorMessage error={error} onRetry={reload} />
      ) : (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 80 }} />
      )}
    </Screen>
  );
}

// The session's song, after posting too: add one, change it or take it off. Saves right away.
function SessionSong({ sessionId, partSeconds }: { sessionId: string; partSeconds: number }) {
  const [song, setSong] = useState<Song | null>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();

  useEffect(() => {
    let live = true;
    getSessionSong(sessionId).then((s) => live && setSong(s), () => live && setSong(null));
    return () => {
      live = false;
    };
  }, [sessionId]);

  async function change(next: Song | null) {
    const before = song ?? null;
    setSong(next); // show it straight away; put the old one back if saving fails
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      await setSessionSong(sessionId, next);
    }, (e) => {
      setSong(before);
      setError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  if (song === undefined) return null; // loading
  return (
    <>
      <SongPicker song={song} onChange={change} disabled={saving} autoplay partSeconds={partSeconds} />
      <ErrorMessage error={error} />
    </>
  );
}

function Details({ session, onSaved }: { session: StudySession; onSaved: (s: StudySession) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [postedHere, setPostedHere] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<Error>();
  const { sequence, media, clear } = useTimelapse(session.id, !!session.sharedFrames);
  const [notes, setNotes] = useState(session.notes ?? '');
  const changed = editing && notes.trim() !== (session.notes ?? '');
  // the topic saves as soon as you pick it (like on the timer)
  const [pickingTopic, setPickingTopic] = useState(false);
  const [savingTopic, setSavingTopic] = useState(false);

  async function chooseTopics(topics: Topic[]) {
    setSavingTopic(true);
    setSaveError(undefined);
    await attempt(async () => {
      onSaved(await updateSession(session.id, { topicIds: topics.map((t) => t.id) }));
    }, (e) => {
      setSaveError(e as Error);
    }, () => {
      setSavingTopic(false);
    });
  }

  // Leaving (back arrow or swipe) with unsaved edits: ask first
  usePreventRemove(changed, ({ repeat }) => {
    confirm('Discard your changes?', undefined, 'Discard').then((ok) => {
      if (ok) repeat();
    });
  });

  function startEditing() {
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
      `${sessionDuration(session)} at ${session.spot.name} will be removed from your stats. This can’t be undone.`,
      'Delete',
    );
    if (!ok) return;
    setDeleting(true);
    setSaveError(undefined);
    await attempt(async () => {
      await deleteSession(session.id);
      if (sequence) await deleteTimelapse(session.id);
      goBack(); // Sessions refreshes its list when it's shown again
    }, (e) => {
      setSaveError(e as Error);
      setDeleting(false);
    });
  }

  // the only way to take a timelapse off your friends' feed: delete it
  async function removeTimelapse() {
    if (!(await confirm('Delete this timelapse?', 'It’ll come off your friends’ feed too.', 'Delete'))) return;
    setSaveError(undefined);
    await attempt(async () => {
      await unshareTimelapse(session.id);
      await deleteTimelapse(session.id);
      clear();
    }, (e) => {
      setSaveError(e as Error);
    });
  }

  async function save() {
    setSaving(true);
    setSaveError(undefined);
    await attempt(async () => {
      onSaved(await updateSession(session.id, { notes: notes.trim() }));
      setEditing(false);
    }, (e) => {
      setSaveError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  return (
    <>
      <SquircleImage source={session.spot.image} style={styles.photo} />

      <View style={{ gap: 6 }}>
        <Heading mobileSize={34}>
          {placesLabel(session)}
        </Heading>
        {/* moved partway: how long at each place */}
        {spotTimes(session).length > 1 && (
          <View style={styles.inline}>
            <Ionicons name="location-outline" size={22} color={colors.forest} />
            <AppText weight="medium" style={{ flexShrink: 1 }}>
              {spotTimes(session).map((p) => `${formatDuration(p.minutes)} at ${p.name}`).join(', then ')}
            </AppText>
          </View>
        )}
        <View style={styles.inline}>
          <Ionicons name="calendar-outline" size={22} color={colors.forest} />
          <AppText weight="medium">{fullDayLabel(session.startedAt)}</AppText>
        </View>
      </View>

      {/* Time | Topic card */}
      <View style={styles.card}>
        <View style={styles.half}>
          <Ionicons name="time-outline" size={36} color={colors.forest} />
          <View style={{ flex: 1 }}>
            <AppText weight="bold" size={22}>
              {sessionDuration(session)}
            </AppText>
            {session.endedAt && (
              <AppText weight="medium" size={14} numberOfLines={1} adjustsFontSizeToFit>
                {timeLabel(session.startedAt)}-{timeLabel(session.endedAt)}
              </AppText>
            )}
          </View>
        </View>
        <View style={styles.cardDivider} />
        {/* tap to change the topic */}
        <Squishy
          onPress={() => setPickingTopic(true)}
          squish={0.96}
          accessibilityRole="button"
          accessibilityLabel={session.topics.length ? `Topics: ${session.topics.map((t) => t.name).join(', ')}. Change them.` : 'Add a topic'}
          style={styles.half}
        >
          {/* the book stands in until there's a topic; then the chips say it */}
          {session.topics.length === 0 && <Ionicons name="book-outline" size={36} color={colors.forest} />}
          <View style={{ flex: 1, gap: 2 }}>
            {session.topics.length > 0 ? (
              <TopicChips topics={session.topics} size={14} />
            ) : session.project ? (
              // sessions from before topics: the text that was typed
              <AppText weight="bold" size={18} numberOfLines={2}>
                {session.project}
              </AppText>
            ) : (
              <AppText weight="semibold" size={16} color={colors.mutedStrong}>
                Add a topic
              </AppText>
            )}
          </View>
          {savingTopic && <ActivityIndicator color={colors.forest} />}
        </Squishy>
      </View>
      <TopicSheet visible={pickingTopic} selected={session.topics} onDone={chooseTopics} onClose={() => setPickingTopic(false)} />
      <WorkingWith session={session} onChange={onSaved} />

      {media && (
        <>
          <Heading level={2} mobileSize={24}>
            Timelapse
          </Heading>
          <TimelapsePlayer media={media} />
          <Caption form editable sessionId={session.id} caption={session.caption} onSaved={(caption) => onSaved({ ...session, caption })} />
        </>
      )}
      <SessionSong sessionId={session.id} partSeconds={timelapseSeconds(media, session)} />
      {media && (
        <>
          <ShareTimelapse sessionId={session.id} sequence={sequence} shared={session.sharedFrames} onPosted={() => setPostedHere(true)} />
          <ShareCard session={session} sequence={'frames' in media ? media : undefined} posted={postedHere || !!session.sharedFrames} />
          <Button outline title="Delete timelapse" icon="trash-outline" onPress={removeTimelapse} />
        </>
      )}

      {/* Notes */}
      <Heading level={2} mobileSize={24}>
        Notes
      </Heading>
      <View style={styles.notes}>
        {editing ? (
          <TextInput
            value={notes}
            onChangeText={setNotes}
            placeholder="What did you get done? What’s next?"
            placeholderTextColor={colors.placeholder}
            multiline
            autoFocus
            style={[styles.input, { flex: 1, textAlignVertical: 'top' }]}
          />
        ) : (
          <AppText style={{ flex: 1 }} color={session.notes ? colors.forest : colors.mutedStrong}>
            {session.notes || 'No notes yet. Tap Edit session to add some.'}
          </AppText>
        )}
      </View>

      <ErrorMessage error={saveError} />
      {editing ? (
        <>
          <Button title="Save changes" icon="checkmark" onPress={save} loading={saving} />
          <Button outline title="Cancel" onPress={cancel} disabled={saving} />
        </>
      ) : (
        <>
          <Button big outline title="Edit session" icon="pencil-outline" onPress={startEditing} />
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
    backgroundColor: colors.surface,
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
