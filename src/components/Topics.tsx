import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { createTopic, deleteTopic, getMyTopics, setTopicColor, TOPIC_COLORS } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import type { Topic } from '@/types';
import Ionicons from '@/components/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, TextInput, View } from 'react-native';

// '#4F7CA8' + 0.16 → 'rgba(79,124,168,0.16)': a soft tint of the topic's color
export function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// A topic as a small pill: colored dot + name
function TopicChip({ topic, size = 14, selected = false }: { topic: Topic; size?: number; selected?: boolean }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View
      style={[
        styles.chip,
        { backgroundColor: tint(topic.color, selected ? 0.32 : 0.16), borderColor: selected ? topic.color : 'transparent' },
      ]}
    >
      {selected ? <Ionicons name="checkmark" size={size} color={topic.color} /> : <View style={[styles.dot, { backgroundColor: topic.color }]} />}
      <AppText weight="semibold" size={size} color={colors.forest} numberOfLines={1} style={{ flexShrink: 1 }}>
        {topic.name}
      </AppText>
    </View>
  );
}

// Several topics in a row that wraps
export function TopicChips({ topics, size = 14 }: { topics: Topic[]; size?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {topics.map((t) => (
        <TopicChip key={t.id} topic={t} size={size} />
      ))}
    </View>
  );
}

const MAX_TOPICS = 5;

type SheetProps = {
  visible: boolean;
  selected: Topic[]; // the session's topics now
  onDone: (topics: Topic[]) => void; // the new choice ([] = no topics)
  onClose: () => void;
};

// "What are you working on?": tap your topics to pick several (most recently used first), or type
// a new one, then Done. Tapping outside cancels. Hold a topic to change its color or delete it.
export function TopicSheet({ visible, selected, onDone, onClose }: SheetProps) {
  const colors = useColors();
  const styles = useStyles();
  const topics = useApi(() => (visible ? getMyTopics() : Promise.resolve(null)), [visible]); // fresh each time it opens
  const [name, setName] = useState('');
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<Error>();

  const [picked, setPicked] = useState<Topic[]>(selected); // the choice being made
  const [editing, setEditing] = useState<Topic | null>(null); // held: its color and Delete show below

  // each time it opens: start from the session's topics, clear what was typed
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPicked(selected);
      setName('');
      setError(undefined);
      setEditing(null);
    }
  }

  const isPicked = (t: Topic) => picked.some((p) => p.id === t.id);

  function toggle(topic: Topic) {
    setError(undefined);
    if (isPicked(topic)) return setPicked(picked.filter((p) => p.id !== topic.id));
    if (picked.length >= MAX_TOPICS) return setError(new Error(`Pick at most ${MAX_TOPICS} topics`));
    setPicked([...picked, topic]);
  }

  function done() {
    onDone(picked);
    onClose();
  }

  async function add() {
    if (adding || !name.trim()) return;
    setAdding(true);
    setError(undefined);
    try {
      const topic = await createTopic(name); // a name you already have just gives back that topic
      setName('');
      if (!isPicked(topic)) toggle(topic);
      topics.reload();
    } catch (e) {
      setError(e as Error);
    } finally {
      setAdding(false);
    }
  }

  async function recolor(topic: Topic, color: string) {
    if (color === topic.color) return;
    setError(undefined);
    const changed = { ...topic, color };
    setEditing(changed);
    setPicked((p) => p.map((x) => (x.id === topic.id ? changed : x)));
    try {
      await setTopicColor(topic.id, color);
      topics.reload();
    } catch (e) {
      setError(e as Error);
    }
  }

  async function remove(topic: Topic) {
    const ok = await confirm(`Delete “${topic.name}”?`, 'Sessions with this topic stay, they just won’t have a topic.', 'Delete');
    if (!ok) return;
    try {
      await deleteTopic(topic.id);
      setPicked((p) => p.filter((x) => x.id !== topic.id));
      setEditing(null);
      topics.reload();
    } catch (e) {
      setError(e as Error);
    }
  }

  const list = topics.data;
  return (
    <BottomSheet visible={visible} title="What are you working on?" onClose={onClose}>
      <AppText size={13} color={colors.mutedStrong} style={{ marginTop: -4, marginBottom: 10 }}>
        Pick as many as fit (up to {MAX_TOPICS}).
      </AppText>
      {/* a new topic */}
      <View style={styles.newRow}>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="New topic: a class, a project, lunch…"
          placeholderTextColor={colors.placeholder}
          maxLength={30}
          returnKeyType="done"
          onSubmitEditing={add}
          autoCapitalize="sentences"
          style={styles.input}
        />
        <Squishy onPress={add} disabled={adding || !name.trim()} squish={0.88} accessibilityRole="button" style={[styles.addButton, !name.trim() && { opacity: 0.5 }]}>
          {adding ? (
            <ActivityIndicator color={colors.onPrimary} />
          ) : (
            <AppText weight="bold" size={15} color={colors.onPrimary}>
              Add
            </AppText>
          )}
        </Squishy>
      </View>
      <ErrorMessage error={error ?? topics.error} onRetry={topics.error ? topics.reload : undefined} />

      {/* your topics */}
      {!list ? (
        <ActivityIndicator color={colors.forest} style={{ marginVertical: 24 }} />
      ) : list.length === 0 ? (
        <AppText size={14} color={colors.mutedStrong} style={{ marginVertical: 12 }}>
          No topics yet. Add one above, like “CIS 1200”, “Lunch” or “Side project”. You can reuse it every time.
        </AppText>
      ) : (
        <>
          <ScrollView style={{ maxHeight: 260 }} contentContainerStyle={styles.grid} keyboardShouldPersistTaps="handled">
            {list.map((t) => {
              const shown = editing?.id === t.id ? editing : t; // its new color right away
              return (
                <Squishy
                  key={t.id}
                  onPress={() => toggle(shown)}
                  onLongPress={() => setEditing(editing?.id === t.id ? null : shown)}
                  squish={0.9}
                  accessibilityRole="checkbox"
                  aria-checked={isPicked(t)}
                  accessibilityLabel={`${t.name}. Hold to change its color or delete it.`}
                >
                  <TopicChip topic={shown} size={15} selected={isPicked(t)} />
                </Squishy>
              );
            })}
          </ScrollView>

          {editing ? (
            // the held topic: pick a color, or delete it
            <View style={styles.editor}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <AppText weight="semibold" size={14} numberOfLines={1} style={{ flex: 1 }}>
                  Color for “{editing.name}”
                </AppText>
                <Squishy onPress={() => setEditing(null)} squish={0.9} hitSlop={8} accessibilityRole="button" accessibilityLabel="Done editing">
                  <Ionicons name="close" size={18} color={colors.mutedStrong} />
                </Squishy>
              </View>
              <View style={styles.swatches}>
                {TOPIC_COLORS.map((c) => {
                  const on = c.toLowerCase() === editing.color.toLowerCase();
                  return (
                    <Squishy
                      key={c}
                      onPress={() => recolor(editing, c)}
                      squish={0.85}
                      accessibilityRole="radio"
                      aria-checked={on}
                      accessibilityLabel={`Color ${c}`}
                      style={[styles.swatch, { backgroundColor: c }, on && { borderColor: colors.forest }]}
                    >
                      {on && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
                    </Squishy>
                  );
                })}
              </View>
              <Squishy onPress={() => remove(editing)} squish={0.94} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                <AppText weight="semibold" size={14} color={colors.error}>
                  Delete topic
                </AppText>
              </Squishy>
            </View>
          ) : (
            <AppText size={12} color={colors.mutedStrong} style={{ marginTop: 8 }}>
              Hold a topic to change its color or delete it.
            </AppText>
          )}
        </>
      )}

      {/* Clear · Done */}
      <View style={styles.footer}>
        {picked.length > 0 ? (
          <Squishy onPress={() => setPicked([])} squish={0.92} accessibilityRole="button" style={styles.clear}>
            <AppText weight="semibold" size={15} color={colors.mutedStrong}>
              Clear
            </AppText>
          </Squishy>
        ) : (
          <View />
        )}
        <Squishy onPress={done} squish={0.92} accessibilityRole="button" style={styles.done}>
          <AppText weight="bold" size={16} color={colors.onPrimary}>
            Done{picked.length ? ` (${picked.length})` : ''}
          </AppText>
        </Squishy>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1.5,
    ...squircle(10),
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  newRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  input: {
    flex: 1,
    height: 44,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.surface,
    ...squircle(radius.input),
  },
  addButton: { height: 44, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, ...squircle(radius.input) },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  editor: { gap: 10, marginTop: 12, padding: 12, backgroundColor: colors.surface, ...squircle(14) },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 16 },
  clear: { paddingVertical: 10, paddingHorizontal: 4 },
  done: { height: 46, paddingHorizontal: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primary, ...squircle(radius.input) },
}));
