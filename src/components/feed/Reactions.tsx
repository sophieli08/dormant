import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, radius, squircle, textSize, useColors } from '@/constants/theme';
import { reactToPost, removeReaction } from '@/lib/api';
import type { PostReaction } from '@/types';
import { Fragment, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';

const YOUR_AVATAR = require('@/assets/images/profile.png');

// Quick picks in the emoji sheet; any other emoji can be typed below them
const QUICK = ['❤️', '🔥', '😭', '😂', '😍', '💀', '👏', '🙌', '🫡', '💪', '🧠', '📚', '☕', '😮', '🥹', '😴', '🎉', '✨', '👀', '🤯', '💯', '🙏', '😤', '🫶'];

// One emoji out of whatever was typed (the first one; letters and spaces are ignored)
const EMOJI = /\p{Extended_Pictographic}|\p{Regional_Indicator}/u;
function firstEmoji(text: string) {
  const parts = typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? Array.from(new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text), (s) => s.segment)
    : Array.from(text);
  return parts.find((p) => EMOJI.test(p)) ?? null;
}

/**
 * A post's reactions, Slack-style, and what changes them. PostCard keeps one of these:
 *   const reactions = useReactions(post);
 *   reactions.toggle('🔥')   add your 🔥, or take it back
 *   reactions.add('❤️')      double tap: adds ❤️ unless it's already there
 * Changes show straight away and are undone if saving fails.
 */
export function useReactions(sessionId: string, initial: PostReaction[]) {
  const [list, setList] = useState(initial);
  const [error, setError] = useState<Error>();
  // a fresh feed (pull to refresh) brings everyone's latest
  const [from, setFrom] = useState(initial);
  if (from !== initial) {
    setFrom(initial);
    setList(initial);
  }

  const mine = (emoji: string) => list.some((r) => r.isYou && r.emoji === emoji);

  async function change(emoji: string, on: boolean) {
    const before = list;
    setError(undefined);
    setList(on
      ? [{ userId: 'you', name: 'You', avatar: YOUR_AVATAR, emoji, isYou: true }, ...list]
      : list.filter((r) => !(r.isYou && r.emoji === emoji)));
    try {
      if (on) await reactToPost(sessionId, emoji);
      else await removeReaction(sessionId, emoji);
    } catch (e) {
      setList(before);
      setError(e as Error);
    }
  }

  return {
    list,
    error,
    mine,
    toggle: (emoji: string) => change(emoji, !mine(emoji)),
    add: (emoji: string) => (mine(emoji) ? undefined : change(emoji, true)),
  };
}

type Group = { emoji: string; count: number; mine: boolean; names: string[] };

// Chips in the order each emoji was first used (like Slack), with counts
function grouped(list: PostReaction[]): Group[] {
  const groups = new Map<string, Group>();
  for (const r of [...list].reverse()) {
    const g = groups.get(r.emoji) ?? { emoji: r.emoji, count: 0, mine: false, names: [] };
    g.count++;
    g.mine ||= r.isYou;
    g.names.push(r.isYou ? 'You' : r.name.split(' ')[0]);
    groups.set(r.emoji, g);
  }
  return [...groups.values()];
}

/** The chips under a timelapse: "❤️ 3  🔥 1  [😊+]". Tap a chip to add or take back yours,
 *  hold one to see who reacted, and the last button picks any emoji. */
export function ReactionBar({ reactions }: { reactions: ReturnType<typeof useReactions> }) {
  const colors = useColors();
  const styles = useStyles();
  const [picking, setPicking] = useState(false);
  const [showing, setShowing] = useState(false);
  const groups = grouped(reactions.list);

  return (
    <View style={styles.bar}>
      {groups.map((g) => (
        <Squishy
          key={g.emoji}
          onPress={() => reactions.toggle(g.emoji)}
          onLongPress={() => setShowing(true)}
          squish={0.9}
          accessibilityRole="button"
          accessibilityState={{ selected: g.mine }}
          accessibilityLabel={`${g.emoji} ${g.count}: ${g.names.join(', ')}. ${g.mine ? 'Tap to take back yours' : 'Tap to add yours'}. Hold to see who reacted.`}
          style={[styles.chip, g.mine && styles.chipMine]}
        >
          <AppText size={15}>{g.emoji}</AppText>
          <AppText weight="semibold" size={13} color={g.mine ? colors.forest : colors.mutedStrong} style={{ fontVariant: ['tabular-nums'] }}>
            {g.count}
          </AppText>
        </Squishy>
      ))}
      <Squishy onPress={() => setPicking(true)} squish={0.9} accessibilityRole="button" accessibilityLabel="Add a reaction" style={styles.chip}>
        <Ionicons name="happy-outline" size={17} color={colors.forest} />
        <Ionicons name="add" size={13} color={colors.forest} style={{ marginLeft: -3 }} />
      </Squishy>
      {groups.length > 0 && (
        <Pressable onPress={() => setShowing(true)} hitSlop={6} accessibilityRole="button" style={{ justifyContent: 'center' }}>
          <AppText size={12} color={colors.mutedStrong} numberOfLines={1}>
            {whoLine(reactions.list)}
          </AppText>
        </Pressable>
      )}
      <EmojiSheet visible={picking} mine={reactions.mine} onPick={(emoji) => reactions.toggle(emoji)} onClose={() => setPicking(false)} />
      <WhoReactedSheet visible={showing} list={reactions.list} onClose={() => setShowing(false)} />
    </View>
  );
}

// "Ryan reacted", "Ryan & Carol reacted", "Ryan + 3 others"
function whoLine(list: PostReaction[]) {
  const people = [...new Map(list.map((r) => [r.userId, r.isYou ? 'You' : r.name.split(' ')[0]])).values()];
  if (people.length === 1) return `${people[0]} reacted`;
  if (people.length === 2) return `${people[0]} & ${people[1]}`;
  return `${people[0]} + ${people.length - 1} others`;
}

function EmojiSheet({ visible, mine, onPick, onClose }: {
  visible: boolean; mine: (emoji: string) => boolean; onPick: (emoji: string) => void; onClose: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const [typed, setTyped] = useState('');

  function close() {
    setTyped('');
    onClose();
  }

  function pick(emoji: string) {
    onPick(emoji);
    close();
  }

  return (
    <BottomSheet visible={visible} title="React" onClose={close}>
      <View style={styles.grid}>
        {QUICK.map((emoji) => (
          <Squishy key={emoji} onPress={() => pick(emoji)} squish={0.85} accessibilityRole="button" accessibilityLabel={`${mine(emoji) ? 'Take back' : 'React with'} ${emoji}`} style={[styles.cell, mine(emoji) && styles.chipMine]}>
            <AppText size={26}>{emoji}</AppText>
          </Squishy>
        ))}
      </View>
      <TextInput
        value={typed}
        onChangeText={(text) => {
          const emoji = firstEmoji(text);
          if (emoji) pick(emoji);
          else setTyped(text);
        }}
        placeholder="Or type any emoji"
        placeholderTextColor={colors.placeholder}
        style={styles.input}
        accessibilityLabel="Type any emoji"
      />
    </BottomSheet>
  );
}

function WhoReactedSheet({ visible, list, onClose }: { visible: boolean; list: PostReaction[]; onClose: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  // one row per person, with all their emojis
  const people = new Map<string, { person: PostReaction; emojis: string[] }>();
  for (const r of list) {
    const row = people.get(r.userId) ?? { person: r, emojis: [] };
    row.emojis.push(r.emoji);
    people.set(r.userId, row);
  }
  return (
    <BottomSheet visible={visible} title="Reactions" onClose={onClose}>
      <ScrollView style={{ maxHeight: 420 }}>
        {[...people.values()].map(({ person, emojis }, i) => (
          <Fragment key={person.userId}>
            {i > 0 && <View style={styles.divider} />}
            <View style={styles.person}>
              <PersonAvatar id={person.userId} name={person.name} source={person.avatar} isYou={person.isYou} size={36} plain />
              <AppText weight="semibold" size={16} style={{ flex: 1 }} numberOfLines={1}>
                {person.name}
              </AppText>
              <AppText size={20} color={colors.forest}>{emojis.join(' ')}</AppText>
            </View>
          </Fragment>
        ))}
      </ScrollView>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  bar: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 30,
    paddingHorizontal: 9,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: colors.ink(0.06),
    ...squircle(15),
  },
  chipMine: { backgroundColor: colors.sageTint, borderColor: colors.sage },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, justifyContent: 'space-between' },
  cell: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent', ...squircle(14) },
  input: {
    marginTop: 12,
    height: 44,
    paddingHorizontal: 12,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
    color: colors.forest,
    backgroundColor: colors.ink(0.06),
    ...squircle(radius.input),
  },
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  divider: { height: 1, backgroundColor: colors.line },
}));
