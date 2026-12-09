import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { makeStyles, useColors } from '@/constants/theme';
import type { Message } from '@/types';
import Ionicons from '@/components/Ionicons';
import { ComponentProps, Fragment, useState } from 'react';
import { Pressable, View } from 'react-native';
import { copyText } from '@/lib/clipboard';
import { AFTER_CLOSE_MS } from '@/components/ReportSheet';

export const QUICK_REACTIONS = ['❤️', '😂', '🔥', '👍', '😮', '😢'];

type Props = {
  message: Message | null; // null = closed
  friendFirst: string;
  onClose: () => void;
  onUnsend: (m: Message) => void;
  onDelete?: (m: Message) => void; // one-to-one chats only: group chats have no "Delete for me"
  group?: boolean; // a group chat: unsending removes it for everyone
  onReply?: (m: Message) => void; // group chats: answer this one message
  onReact?: (m: Message, emoji: string | null) => void; // group chats: your emoji on it (null = take it back)
  myReaction?: string | null;
  onReport?: (m: Message) => void; // someone else's message: report it to the dormant team
};

type Action = { key: string; icon: ComponentProps<typeof Ionicons>['name']; label: string; sub?: string; danger?: boolean; run: () => void };

// What you can do with one message (hold it, or ⋯ on desktop):
//   ❤️ 😂 🔥 …     group chats: react (one emoji each; tap yours again to take it back)
//   Reply          group chats: answer this one message
//   Copy           a text
//   Unsend         your own text or GIF: gone for both of you, "You unsent a message" stays
//   Report         someone else's text, GIF or timelapse: to the dormant team
//   Delete for me  any message, from your side only (one-to-one chats)
export function MessageMenu({ message, friendFirst, onClose, onUnsend, onDelete, group = false, onReply, onReact, myReaction = null, onReport }: Props) {
  const colors = useColors();
  const styles = useStyles();
  // keep showing the last message's actions while the sheet slides away
  const [shown, setShown] = useState<Message | null>(message);
  if (message && message !== shown) setShown(message);
  const m = message ?? shown;
  const them = friendFirst || 'They';

  const actions: Action[] = [];
  if (m) {
    if (onReply && !m.unsent) actions.push({ key: 'reply', icon: 'return-down-forward', label: 'Reply', run: () => onReply(m) });
    if (m.kind === 'text' && !m.unsent && m.body) {
      const body = m.body;
      actions.push({ key: 'copy', icon: 'copy-outline', label: 'Copy', run: () => copyText(body).catch(() => {}) });
    }
    if (m.fromMe && !m.unsent && (m.kind === 'text' || m.kind === 'gif')) { // cards come from the database
      actions.push({ key: 'unsend', icon: 'arrow-undo-outline', label: 'Unsend', sub: group ? 'Removes it for everyone' : `Removes it for you and ${them}`, danger: true, run: () => onUnsend(m) });
    }
    if (onReport && !m.fromMe && !m.unsent && (m.kind === 'text' || m.kind === 'gif' || m.kind === 'post')) {
      actions.push({ key: 'report', icon: 'flag-outline', label: 'Report', sub: 'Only the dormant team sees it', danger: true, run: () => onReport(m) });
    }
    if (onDelete) actions.push({
      key: 'delete',
      icon: 'trash-outline',
      label: 'Delete for me',
      sub: m.unsent ? undefined : `${them} will still see it`,
      danger: true,
      run: () => onDelete(m),
    });
  }

  const title = !m
    ? 'Message'
    : m.kind === 'plan'
      ? 'Plan invite'
      : m.kind === 'post'
        ? group ? 'Timelapse' : 'Tagged timelapse'
        : m.kind === 'recap'
          ? 'Weekly recap'
          : m.kind === 'gif' && !m.unsent
            ? 'GIF'
            : 'Message';

  return (
    <BottomSheet visible={!!message} title={title} onClose={onClose}>
      {m && onReact && !m.unsent && (
        <View style={styles.emojis}>
          {QUICK_REACTIONS.map((emoji) => {
            const mine = myReaction === emoji;
            return (
              <Pressable
                key={emoji}
                onPress={() => {
                  onClose();
                  onReact(m, mine ? null : emoji);
                }}
                accessibilityRole="button"
                accessibilityLabel={mine ? `Take back your ${emoji}` : `React with ${emoji}`}
                accessibilityState={{ selected: mine }}
                style={({ pressed }) => [styles.emoji, mine && { backgroundColor: colors.sageTint }, pressed && { transform: [{ scale: 0.88 }] }]}
              >
                <AppText size={26}>{emoji}</AppText>
              </Pressable>
            );
          })}
        </View>
      )}
      {actions.map((a, i) => (
        <Fragment key={a.key}>
          {i > 0 && <View style={styles.divider} />}
          <Pressable
            onPress={() => {
              onClose();
              if (a.key === 'report') setTimeout(a.run, AFTER_CLOSE_MS); // a new sheet: once this one has gone
              else a.run();
            }}
            accessibilityRole="button"
            accessibilityLabel={a.sub ? `${a.label}. ${a.sub}` : a.label}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name={a.icon} size={22} color={a.danger ? colors.error : colors.forest} aria-hidden />
            <View style={{ flex: 1 }}>
              <AppText weight="semibold" size={17} color={a.danger ? colors.error : colors.forest}>
                {a.label}
              </AppText>
              {a.sub && (
                <AppText size={13} color={colors.mutedStrong}>
                  {a.sub}
                </AppText>
              )}
            </View>
          </Pressable>
        </Fragment>
      ))}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: colors.line },
  emojis: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 8 },
  emoji: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
}));
