import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { fonts, makeStyles, textSize, useColors, radius } from '@/constants/theme';
import { useRef, useState, type ComponentRef } from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View, type ViewStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { viewPhoto } from '@/lib/viewPhoto';
import { attempt } from '@/lib/attempt';

// iMessage's group photo backgrounds: soft top-to-bottom gradients, lighter at the top, one for
// each of iPhone's system colors, in the same order as its color pickers.
export const EMOJI_BACKGROUNDS = {
  red: ['#F7A8A3', '#E86A63'],
  orange: ['#F9CB98', '#EFA25A'],
  yellow: ['#F9E39A', '#EEC64F'],
  green: ['#B9EBB0', '#7ACF72'],
  mint: ['#A9EEE0', '#5DD3BE'],
  teal: ['#A8E0EA', '#5FBCCB'],
  cyan: ['#AEE2F8', '#63C3EC'],
  blue: ['#AECDF7', '#6EA2EA'],
  indigo: ['#BDBCF4', '#8582E2'],
  purple: ['#D8B9F2', '#B07FE0'],
  pink: ['#F7B4CB', '#E97598'],
  brown: ['#D9C4AC', '#B59776'],
  gray: ['#C9CDD4', '#979CA6'],
} as const;
type Background = keyof typeof EMOJI_BACKGROUNDS;
const BACKGROUNDS = Object.keys(EMOJI_BACKGROUNDS) as Background[];

// Ready-made ones to tap, each on its own color, like iMessage's grid
const SUGGESTIONS: [string, Background][] = [
  ['😀', 'yellow'], ['🏝️', 'cyan'], ['⚽', 'green'], ['🌶️', 'red'],
  ['🍩', 'pink'], ['📚', 'orange'], ['🥾', 'brown'], ['🚀', 'indigo'],
  ['🍣', 'teal'], ['🏆', 'yellow'], ['😍', 'purple'], ['🐬', 'blue'],
  ['⛵', 'cyan'], ['🦄', 'purple'], ['🏄', 'teal'], ['🛵', 'mint'],
  ['🎁', 'red'], ['🤩', 'orange'], ['☕', 'brown'], ['🤙', 'blue'],
  ['🏕️', 'green'], ['🎩', 'gray'], ['🧸', 'orange'], ['🧠', 'pink'],
  ['✏️', 'yellow'], ['🎓', 'indigo'], ['💡', 'mint'], ['🔥', 'red'],
  ['🌙', 'blue'], ['🍕', 'orange'], ['🎧', 'gray'], ['🌸', 'pink'],
];

// how much of the circle the emoji fills (iMessage's are big: about two thirds)
const EMOJI_SHARE = 0.62;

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
  ctx.font = `${Math.round(size * EMOJI_SHARE)}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(emoji, size / 2, size * 0.535); // emoji sit a little high on their baseline
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Couldn’t make the picture. Try again.'))), 'image/jpeg', 0.92),
  );
}

function EmojiCircle({ emoji, bg, size }: { emoji: string; bg: Background; size: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundImage: gradient(bg) } as ViewStyle}>
      <AppText size={Math.round(size * EMOJI_SHARE)} style={{ lineHeight: Math.round(size * 0.8) }}>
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
  const [bg, setBg] = useState<Background>('yellow');
  const [typing, setTyping] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<Error>();
  const shot = useRef<ComponentRef<typeof View>>(null);

  async function save() {
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      // the iOS app has no canvas: it saves a picture of the square drawn below instead
      onSave(Platform.OS === 'web' ? await renderEmojiPhoto(emoji, bg) : await viewPhoto(shot, 600, 0.92));
    }, (e) => {
      setError(e as Error);
    }, () => {
      setSaving(false);
    });
  }

  return (
    <BottomSheet visible={visible} title="Emoji" onClose={onClose}>
      <View style={{ gap: 16 }}>
        <View style={{ alignItems: 'center' }}>
          <EmojiCircle emoji={emoji} bg={bg} size={168} />
        </View>
        {Platform.OS !== 'web' && (
          // what the iOS app saves: the emoji on its background, square (shown round, like any group
          // photo), drawn off screen
          <View ref={shot} collapsable={false} pointerEvents="none" style={{ position: 'absolute', left: -10000, top: 0, width: 300, height: 300, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={300} height={300} style={{ position: 'absolute', left: 0, top: 0 }}>
              <Defs>
                <LinearGradient id="emoji-bg" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor={EMOJI_BACKGROUNDS[bg][0]} />
                  <Stop offset="1" stopColor={EMOJI_BACKGROUNDS[bg][1]} />
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={300} height={300} fill="url(#emoji-bg)" />
            </Svg>
            <Text allowFontScaling={false} style={{ fontSize: Math.round(300 * EMOJI_SHARE), lineHeight: Math.round(300 * 0.8), marginTop: 300 * 0.07 }}>{emoji}</Text>
          </View>
        )}

        {/* every color in one row you can swipe, like iMessage's */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.swatches}
          accessibilityRole="radiogroup"
          accessibilityLabel="Background color"
        >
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
        </ScrollView>

        {typing && (
          <TextInput
            autoFocus
            placeholder="Type an emoji"
            placeholderTextColor={colors.placeholder}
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

        {/* four big circles a row, like iMessage: the first one types any emoji */}
        <ScrollView style={{ maxHeight: 330 }} contentContainerStyle={styles.grid}>
          <View style={styles.cell}>
            <Pressable onPress={() => setTyping(true)} accessibilityRole="button" accessibilityLabel="Type any emoji" style={({ pressed }) => [styles.typeAny, pressed && { transform: [{ scale: 0.92 }] }]}>
              <Ionicons name="happy-outline" size={34} color={colors.mutedStrong} />
            </Pressable>
          </View>
          {SUGGESTIONS.map(([e, b]) => (
            <View key={e} style={styles.cell}>
              <Pressable
                onPress={() => {
                  setEmoji(e);
                  setBg(b);
                  setTyping(false);
                }}
                accessibilityRole="button"
                accessibilityLabel={e}
                style={({ pressed }) => [pressed && { transform: [{ scale: 0.92 }] }]}
              >
                <EmojiCircle emoji={e} bg={b} size={CELL} />
              </Pressable>
            </View>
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

const CELL = 68; // a suggestion's circle

const useStyles = makeStyles((colors) => ({
  swatches: { gap: 4, paddingHorizontal: 2 },
  swatchRing: { padding: 3, borderRadius: 999, borderWidth: 2.5, borderColor: 'transparent' },
  swatch: { width: 34, height: 34, borderRadius: 17 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 14, paddingVertical: 4 },
  cell: { width: '25%', alignItems: 'center' },
  typeAny: { width: CELL, height: CELL, borderRadius: CELL / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.07) },
  input: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: radius.input,
    backgroundColor: colors.ink(0.06),
    color: colors.forest,
    fontFamily: fonts.regular,
    fontSize: textSize(16),
  },
}));
