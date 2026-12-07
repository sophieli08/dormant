import { AppText } from '@/components/AppText';
import { Squishy } from '@/components/Squishy';
import { fonts, makeStyles, squircle, textSize, useColors } from '@/constants/theme';
import { CAPTION_MAX, setCaption } from '@/lib/api';
import Ionicons from '@/components/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { attempt } from '@/lib/attempt';

type Props = {
  sessionId: string;
  caption: string | undefined;
  editable: boolean;              // your own timelapse
  onSaved?: (caption: string | undefined) => void;
  form?: boolean;                 // the recap and the session page: the box is always there
};

// A timelapse's caption ("finally finished the pset"). Optional: in the feed your own post has
// "Add a caption" (tap the caption to change it); friends just see it. On the recap and the session
// page it's a box you can type in straight away. Saving is separate from posting, so it can be
// added or changed any time, and the feed shows it the next time it loads.
export function Caption({ sessionId, caption, editable, onSaved, form }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(caption ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [inputHeight, setInputHeight] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  const open = form || editing;
  const changed = text.trim() !== (caption ?? '');
  const saveTextColor = colors.dark ? colors.cream : colors.white;

  async function save() {
    setSaving(true);
    setError(undefined);
    await attempt(async () => {
      const saved = await setCaption(sessionId, text);
      setText(saved ?? '');
      onSaved?.(saved);
      setEditing(false);
      setJustSaved(true);
    }, (e) => {
      setError((e as Error).message);
    }, () => {
      setSaving(false);
    });
  }

  function cancel() {
    setText(caption ?? '');
    setEditing(false);
    setError(undefined);
  }

  if (!open) {
    if (caption) {
      const shown = <AppText size={15} style={{ lineHeight: 21 }}>{caption}</AppText>;
      return editable ? (
        <Pressable onPress={() => { setText(caption); setEditing(true); }} accessibilityRole="button" accessibilityHint="Edit the caption">
          {shown}
        </Pressable>
      ) : shown;
    }
    if (!editable) return null;
    return (
      <Squishy onPress={() => { setText(''); setEditing(true); }} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.add}>
        <Ionicons name="create-outline" size={18} color={colors.forest} />
        <AppText weight="semibold" size={14}>Add a caption</AppText>
      </Squishy>
    );
  }

  return (
    <View style={{ gap: 6 }}>
      <View style={styles.box}>
        <TextInput
          value={text}
          onChangeText={(t) => { setText(t); setJustSaved(false); }}
          placeholder={form ? 'Add a caption (optional)' : 'Write a caption'}
          placeholderTextColor={colors.placeholder}
          accessibilityLabel="Caption"
          maxLength={CAPTION_MAX}
          multiline
          // one line to start, growing as you type (a browser's text box starts two lines tall,
          // which left an empty line under a short caption)
          rows={1}
          onContentSizeChange={(e) => setInputHeight(e.nativeEvent.contentSize.height)}
          autoFocus={editing}
          style={[styles.input, { height: Math.max(LINE, inputHeight) }]}
        />
      </View>
      <View style={styles.row}>
        <AppText size={12} color={error ? colors.error : colors.mutedStrong} style={{ flex: 1 }}>
          {error ?? (justSaved && !changed ? (caption ? 'Caption saved. Friends see it with your timelapse.' : 'Caption removed') : text.length > CAPTION_MAX - 50 ? `${CAPTION_MAX - text.length} left` : '')}
        </AppText>
        {editing && (
          <Squishy onPress={cancel} squish={0.95} hitSlop={6} accessibilityRole="button" style={styles.button}>
            <AppText weight="semibold" size={14} color={colors.mutedStrong}>Cancel</AppText>
          </Squishy>
        )}
        {(editing || changed) && (
          <Squishy onPress={() => void save()} disabled={saving || !changed} squish={0.95} hitSlop={6} accessibilityRole="button" style={[styles.button, styles.save, !changed && { opacity: 0.5 }]}>
            {saving ? <ActivityIndicator size="small" color={saveTextColor} /> : (
              <AppText weight="semibold" size={14} color={saveTextColor}>{text.trim() || !caption ? 'Save' : 'Remove'}</AppText>
            )}
          </Squishy>
        )}
      </View>
    </View>
  );
}

const LINE = 22; // one line of the caption box

const useStyles = makeStyles((colors) => ({
  add: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' },
  box: { paddingHorizontal: 14, paddingVertical: 10, backgroundColor: colors.notes, ...squircle(14) },
  input: { fontFamily: fonts.regular, fontSize: textSize(16), lineHeight: LINE, color: colors.forest, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 },
  button: { paddingHorizontal: 14, height: 32, alignItems: 'center', justifyContent: 'center', ...squircle(16) },
  save: { backgroundColor: colors.forest },
}));
