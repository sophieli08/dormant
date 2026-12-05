import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { makeStyles, useColors } from '@/constants/theme';
import { useState } from 'react';
import { Pressable, ScrollView, TextInput, View, type ViewStyle } from 'react-native';

// iMessage's group photo backgrounds: soft top-to-bottom gradients, lighter at the top.
export const EMOJI_BACKGROUNDS = {
  orange: ['#F7D3A4', '#EBAA6E'],
  blue: ['#B9DCF6', '#78AFE2'],
  purple: ['#D3C6FA', '#A48DEA'],
  gray: ['#BBBFC7', '#8D929C'],
  green: ['#D3F2C6', '#9DD98D'],
  rose: ['#E2C3BE', '#C49590'],
  pink: ['#F5B8D3', '#E384B0'],
  coral: ['#F2C1A6', '#DD9372'],
} as const;
type Background = keyof typeof EMOJI_BACKGROUNDS;
const BACKGROUNDS = Object.keys(EMOJI_BACKGROUNDS) as Background[];

// Ready-made ones to tap, each on its own color, like iMessage's grid
const SUGGESTIONS: [string, Background][] = [
  ['😀', 'orange'], ['🏝️', 'blue'], ['⚽', 'purple'], ['🌶️', 'gray'], ['🍩', 'orange'], ['📚', 'green'],
  ['🥾', 'purple'], ['🌭', 'green'], ['🚀', 'blue'], ['🍣', 'coral'], ['🏆', 'rose'], ['😍', 'purple'],
  ['🐬', 'orange'], ['⛵', 'coral'], ['🦄', 'green'], ['🏄', 'orange'], ['🛵', 'rose'], ['🎁', 'orange'],
  ['🤩', 'coral'], ['☕', 'rose'], ['🤙', 'rose'], ['🏕️', 'pink'], ['🎩', 'rose'], ['🧸', 'gray'],
  ['🧠', 'pink'], ['✏️', 'blue'], ['🎓', 'gray'], ['💡', 'orange'], ['🔥', 'coral'], ['🌙', 'purple'],
];

const gradient = (bg: Background) => `linear-gradient(180deg, ${EMOJI_BACKGROUNDS[bg][0]} 0%, ${EMOJI_BACKGROUNDS[bg][1]} 100%)`;

// the first emoji in what was typed, or null if there isn't one
function firstEmoji(text: string): string | null {
  const segments = typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)].map((s) => s.segment)
    : Array.from(text);
  return segments.find((s) => /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(s)) ?? null;
}

// Draws the emoji on its background as a square JPEG: it's saved like any other group photo.
async function renderEmojiPhoto(emoji: string, bg: Background): Promise<Blob> {
  const size = 600;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Couldn’t make the picture. Try again.');
  const fill = ctx.createLinearGradient(0, 0, 0, size);
  fill.addColorStop(0, EMOJI_BACKGROUNDS[bg][0]);
  fill.addColorStop(1, EMOJI_BACKGROUNDS[bg][1]);
  ctx.fillStyle = fill;
  ctx.fillRect(0, 0, size, size);
  ctx.font = `${Math.round(size * 0.56)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, size / 2, size * 0.54); // emoji sit a little high on their baseline
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Couldn’t make the picture. Try again.'))), 'image/jpeg', 0.92),
  );
}

function EmojiCircle({ emoji, bg, size }: { emoji: string; bg: Background; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundImage: gradient(bg) } as ViewStyle}>
      <AppText size={Math.round(size * 0.56)} style={{ lineHeight: Math.round(size * 0.7) }}>
        {emoji}
      </AppText>
    </View>
  );
}

// A group photo made of an emoji on a colored circle, like iMessage's: tap one of the ready-made
// ones or + to type any emoji, then pick its color.
export function EmojiPhotoSheet({ visible, onClose, onSave }: { visible: boolean; onClose: () => void; onSave: (photo: Blob) => void }) {
  const colors = useColors();
  const styles = useStyles();
  const [emoji, setEmoji] = useState('😀');
  const [bg, setBg] = useState<Background>('orange');
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();

  async function save() {
    setSaving(true);
    setError(undefined);
    try {
      onSave(await renderEmojiPhoto(emoji, bg));
    } catch (e) {
      setError(e as Error);
    } finally {
      setSaving(false);
    }
  }

  return (
    <BottomSheet visible={visible} title="Emoji" onClose={onClose}>
      <View style={{ gap: 16 }}>
        <View style={{ alignItems: 'center' }}>
          <EmojiCircle emoji={emoji} bg={bg} size={120} />
        </View>

        <View style={styles.swatches} accessibilityRole="radiogroup" accessibilityLabel="Background color">
          {BACKGROUNDS.map((b) => (
            <Pressable
              key={b}
              onPress={() => setBg(b)}
              accessibilityRole="radio"
              accessibilityLabel={b}
              aria-checked={bg === b}
              style={[styles.swatchRing, bg === b && { borderColor: colors.forest }]}
            >
              <View style={[styles.swatch, { backgroundImage: gradient(b) } as ViewStyle]} />
            </Pressable>
          ))}
        </View>

        {typing && (
          <TextInput
            autoFocus
            placeholder="Type an emoji"
            placeholderTextColor={colors.mutedStrong}
            onChangeText={(text) => {
              const e = firstEmoji(text);
              if (e) {
                setEmoji(e);
                setTyping(false);
              }
            }}
            style={styles.input}
          />
        )}

        <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={styles.grid}>
          <Pressable onPress={() => setTyping(true)} accessibilityRole="button" accessibilityLabel="Type any emoji" style={({ pressed }) => [styles.plus, pressed && { opacity: 0.7 }]}>
            <Ionicons name="add" size={30} color="#0A84FF" />
          </Pressable>
          {SUGGESTIONS.map(([e, b]) => (
            <Pressable
              key={e}
              onPress={() => {
                setEmoji(e);
                setBg(b);
                setTyping(false);
              }}
              accessibilityRole="button"
              accessibilityLabel={e}
              style={({ pressed }) => [pressed && { transform: [{ scale: 0.92 }] }]}
            >
              <EmojiCircle emoji={e} bg={b} size={52} />
            </Pressable>
          ))}
        </ScrollView>

        <ErrorMessage error={error} />
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1 }}><Button outline height={48} title="Cancel" onPress={onClose} disabled={saving} /></View>
          <View style={{ flex: 1 }}><Button height={48} title="Done" onPress={save} loading={saving} /></View>
        </View>
      </View>
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  swatches: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6 },
  swatchRing: { padding: 3, borderRadius: 999, borderWidth: 2, borderColor: 'transparent' },
  swatch: { width: 30, height: 30, borderRadius: 15 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center', paddingVertical: 4 },
  plus: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(10,132,255,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(10,132,255,0.35)',
  },
  input: { height: 48, paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.ink(0.06), color: colors.forest, fontSize: 17 },
}));
