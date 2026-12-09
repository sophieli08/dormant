import { AppText } from '@/components/AppText';
import { RevealText } from '@/components/Reveal';
import { IconButton } from '@/components/IconButton';
import { BottomSheet } from '@/components/BottomSheet';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { makeStyles, useColors } from '@/constants/theme';
import { blockUser, isBlocked, reportContent, unblockUser, type ReportKind, type ReportReason } from '@/lib/api';
import { useApi } from '@/lib/useApi';
import { confirm } from '@/lib/confirm';
import { Fragment, type ReactNode, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

// What's being reported: a person, or something they posted (itemId), with what it said (snapshot)
export type ReportTarget = {
  kind: ReportKind;
  userId: string;
  name: string; // "Ryan Lee"
  itemId?: string;
  snapshot?: string;
};

const REASONS: { value: ReportReason; label: string }[] = [
  { value: 'harassment', label: 'Bullying or harassment' },
  { value: 'hate', label: 'Hate speech or symbols' },
  { value: 'sexual', label: 'Nudity or sexual content' },
  { value: 'violence', label: 'Violence, threats or self-harm' },
  { value: 'spam', label: 'Spam or a fake account' },
  { value: 'other', label: 'Something else' },
];

const WHAT: Record<ReportKind, string> = {
  person: 'account',
  post: 'timelapse',
  comment: 'comment',
  message: 'message',
  group_message: 'message',
};

/** Asks, then blocks. True if they're blocked now. */
export async function blockPerson(userId: string, name: string): Promise<boolean> {
  const first = name.split(' ')[0] || name;
  const ok = await confirm(
    `Block ${first}?`,
    `You’ll stop being friends, and ${first} won’t be able to add you or message you. You won’t see their comments or their messages in groups you share. They won’t be told.`,
    'Block',
  );
  if (!ok) return false;
  await blockUser(userId);
  return true;
}

// Report something to the dormant team: pick why, and it's sent. Then you can block them too.
export function ReportSheet({ target, onClose, onBlocked }: { target: ReportTarget | null; onClose: () => void; onBlocked?: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  // keep showing the last target while the sheet slides away
  const [shown, setShown] = useState<ReportTarget | null>(target);
  const [sending, setSending] = useState<ReportReason>();
  const [sent, setSent] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [error, setError] = useState<Error>();
  if (target && target !== shown) {
    setShown(target);
    setSent(false);
    setBlocked(false);
    setError(undefined);
  }
  const t = target ?? shown;
  if (!t) return null;
  const first = t.name.split(' ')[0] || t.name;

  async function send(reason: ReportReason) {
    if (!t || sending) return;
    setSending(reason);
    setError(undefined);
    try {
      await reportContent({ kind: t.kind, userId: t.userId, itemId: t.itemId, reason, snapshot: t.snapshot });
      setSent(true);
    } catch (e) {
      setError(e as Error);
    } finally {
      setSending(undefined);
    }
  }

  async function block() {
    if (!t) return;
    try {
      if (await blockPerson(t.userId, t.name)) {
        setBlocked(true);
        onBlocked?.();
      }
    } catch (e) {
      setError(e as Error);
    }
  }

  return (
    <BottomSheet visible={!!target} title={sent ? 'Thanks for telling us' : `Report ${t.kind === 'person' ? first : `this ${WHAT[t.kind]}`}`} onClose={onClose}>
      {sent ? (
        <View style={{ gap: 16, paddingBottom: 8 }}>
          <RevealText size={15} color={colors.mutedStrong}>
            The dormant team looks at every report within 24 hours and removes anything that breaks the rules. {first} won’t know you reported them.
          </RevealText>
          {blocked ? (
            <RevealText weight="semibold" size={15}>You blocked {first}.</RevealText>
          ) : (
            <Button title={`Block ${first}`} outline onPress={block} />
          )}
          <ErrorMessage error={error} />
          <Button title="Done" onPress={onClose} />
        </View>
      ) : (
        <View>
          <AppText size={14} color={colors.mutedStrong} style={{ paddingBottom: 6 }}>
            Why are you reporting it? Only the dormant team sees reports.
          </AppText>
          {REASONS.map((r, i) => (
            <Fragment key={r.value}>
              {i > 0 && <View style={styles.divider} />}
              <Pressable
                onPress={() => send(r.value)}
                disabled={!!sending}
                accessibilityRole="button"
                accessibilityLabel={r.label}
                style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
              >
                <AppText weight="semibold" size={17} style={{ flex: 1 }}>
                  {r.label}
                </AppText>
                {sending === r.value ? <ActivityIndicator color={colors.forest} /> : <Ionicons name="chevron-forward" size={18} color={colors.mutedStrong} />}
              </Pressable>
            </Fragment>
          ))}
          <ErrorMessage error={error} />
        </View>
      )}
    </BottomSheet>
  );
}

// a sheet takes 155 ms to slide away (BottomSheet.tsx); iOS can't show a new one on top of it until then
export const AFTER_CLOSE_MS = 200;

type Action = { key: string; icon: 'flag-outline' | 'ban-outline' | 'trash-outline'; label: string; danger?: boolean; run: () => void };

// "⋯" on someone's page: report them, or block / unblock them
export function PersonSafetySheet({ visible, name, blocked, reportLabel, title, onReport, onBlock, onUnblock, onDelete, deleteLabel, onClose }: {
  visible: boolean;
  name: string;
  blocked: boolean;
  reportLabel?: string; // default "Report Ryan"; a post's menu says "Report this timelapse"
  title?: string;       // default: their name
  onDelete?: () => void; // e.g. someone's comment on your own post: you can delete it too
  deleteLabel?: string;
  onReport: () => void;
  onBlock: () => void;
  onUnblock: () => void;
  onClose: () => void;
}) {
  const colors = useColors();
  const styles = useStyles();
  const first = name.split(' ')[0] || name;
  const actions: Action[] = [
    ...(onDelete ? [{ key: 'delete', icon: 'trash-outline' as const, label: deleteLabel ?? 'Delete', danger: true, run: onDelete }] : []),
    { key: 'report', icon: 'flag-outline', label: reportLabel ?? `Report ${first}`, danger: true, run: onReport },
    blocked
      ? { key: 'unblock', icon: 'ban-outline', label: `Unblock ${first}`, run: onUnblock }
      : { key: 'block', icon: 'ban-outline', label: `Block ${first}`, danger: true, run: onBlock },
  ];
  return (
    <BottomSheet visible={visible} title={title ?? name} onClose={onClose}>
      {actions.map((a, i) => (
        <Fragment key={a.key}>
          {i > 0 && <View style={styles.divider} />}
          <Pressable
            onPress={() => {
              onClose();
              setTimeout(a.run, AFTER_CLOSE_MS); // the next sheet or question opens once this one has gone
            }}
            accessibilityRole="button"
            accessibilityLabel={a.label}
            style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
          >
            <Ionicons name={a.icon} size={22} color={a.danger ? colors.error : colors.forest} aria-hidden />
            <AppText weight="semibold" size={17} color={a.danger ? colors.error : colors.forest}>
              {a.label}
            </AppText>
          </Pressable>
        </Fragment>
      ))}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 },
  divider: { height: 1, backgroundColor: colors.line },
}));

// Someone's page: a "⋯" button (report, block, unblock) and its sheets. blocked: you blocked them
// (undefined while loading). onChange: after blocking or unblocking.
export function usePersonSafety(userId: string, name: string, onChange?: (blocked: boolean) => void): {
  button: ReactNode;
  sheets: ReactNode;
  blocked: boolean | undefined;
  unblock: () => Promise<void>;
  error: Error | undefined;
} {
  const blockedApi = useApi(() => isBlocked(userId), [userId], 'blocked');
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState<Error>();
  const blocked = blockedApi.data;

  const changed = (now: boolean) => {
    blockedApi.reload();
    onChange?.(now);
  };
  async function block() {
    setError(undefined);
    try {
      if (await blockPerson(userId, name)) changed(true);
    } catch (e) {
      setError(e as Error);
    }
  }
  async function unblock() {
    setError(undefined);
    try {
      await unblockUser(userId);
      changed(false);
    } catch (e) {
      setError(e as Error);
    }
  }

  const button = <IconButton icon="ellipsis-horizontal" label={`More for ${name}`} onPress={() => setMenu(true)} />;
  const sheets = (
    <>
      <PersonSafetySheet
        visible={menu}
        name={name}
        blocked={!!blocked}
        onReport={() => setReporting(true)}
        onBlock={block}
        onUnblock={unblock}
        onClose={() => setMenu(false)}
      />
      <ReportSheet
        target={reporting ? { kind: 'person', userId, name } : null}
        onClose={() => setReporting(false)}
        onBlocked={() => changed(true)}
      />
    </>
  );
  return { button, sheets, blocked, unblock, error };
}
