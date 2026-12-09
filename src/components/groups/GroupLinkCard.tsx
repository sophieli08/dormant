import { AppText } from '@/components/AppText';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { PillButton } from '@/components/PillButton';
import { makeStyles, spacing, squircle, useColors } from '@/constants/theme';
import { getGroupLink, resetGroupLink } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { groupInviteLink, shareGroupInvite } from '@/lib/invite';
import { useApi } from '@/lib/useApi';
import type { Group } from '@/types';
import { ComponentProps, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { attempt } from '@/lib/attempt';
import { copyText } from '@/lib/clipboard';

const CARD_RADIUS = 20;
const CARD_PADDING = spacing.card;

// The group's QR code: scanning it opens /join/<code>. Always dark on white, so cameras read it in
// dark mode too (like My QR).
export function GroupQR({ code, size = 200 }: { code: string; size?: number }) {
  const styles = useStyles();
  return (
    <View style={styles.codeBox}>
      <QRCode value={groupInviteLink(code)} size={size} color="#183C30" backgroundColor="#FFFFFF" />
    </View>
  );
}

// "Invite link" on a group's page, like WhatsApp's: anyone with the link can join (or ask to, as
// the owner chose). Share it, copy it, or show its QR code to someone next to you. The owner can
// reset it, and the old one stops working.
export function GroupLinkCard({ group }: { group: Group }) {
  const colors = useColors();
  const styles = useStyles();
  const link = useApi(() => getGroupLink(group.id), [group.id], 'group-link');
  const [code, setCode] = useState<string>();
  const [showQR, setShowQR] = useState(false);
  const [copied, setCopied] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<Error>();
  const current = code ?? link.data;

  async function copy() {
    if (!current) return;
    await attempt(async () => {
      await copyText(groupInviteLink(current));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    }, () => {
      setError(new Error('Couldn’t copy. Press and hold the link instead.'));
    });
  }

  async function reset() {
    const ok = await confirm(
      'Reset the invite link?',
      'The old link and QR code will stop working.',
      'Reset link',
    );
    if (!ok) return;
    setResetting(true);
    setError(undefined);
    await attempt(async () => {
      setCode(await resetGroupLink(group.id));
    }, (e) => {
      setError(e as Error);
    }, () => {
      setResetting(false);
    });
  }

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppText weight="bold" size={18}>
          Invite link
        </AppText>
        {group.isOwner && (
          <PillButton onPress={reset} disabled={resetting || !current} hitSlop={8} accessibilityRole="button" style={styles.chip}>
            {resetting ? <ActivityIndicator color={colors.forest} /> : <AppText weight="semibold" size={13}>Reset</AppText>}
          </PillButton>
        )}
      </View>
      <AppText size={13} color={colors.mutedStrong}>
        {group.joinMode === 'open'
          ? 'Anyone with the link can join.'
          : 'Anyone with the link can ask to join.'}
      </AppText>

      {link.error && !current ? (
        <ErrorMessage error={link.error} onRetry={link.reload} />
      ) : !current ? (
        <ActivityIndicator color={colors.forest} style={{ marginVertical: 12 }} />
      ) : (
        <>
          <AppText size={14} weight="semibold" color={colors.mutedStrong} numberOfLines={1} selectable style={{ marginTop: 6 }}>
            {groupInviteLink(current).replace('https://', '')}
          </AppText>
          <View style={styles.buttons}>
            <LinkButton icon="share-outline" label="Share" onPress={() => shareGroupInvite(group.name, current).catch(() => {})} />
            <LinkButton icon={copied ? 'checkmark' : 'copy-outline'} label={copied ? 'Copied' : 'Copy'} onPress={copy} />
            <LinkButton icon="qr-code-outline" label={showQR ? 'Hide QR' : 'QR code'} onPress={() => setShowQR(!showQR)} />
          </View>
          {showQR && (
            <View style={{ alignItems: 'center', gap: 8, marginTop: 8 }}>
              <GroupQR code={current} />
              <AppText size={13} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
                Scan with a phone’s camera to join {group.name}.
              </AppText>
            </View>
          )}
        </>
      )}
      <ErrorMessage error={error} />
    </View>
  );
}

function LinkButton({ icon, label, onPress }: { icon: ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <PillButton onPress={onPress} accessibilityRole="button" style={styles.linkButton}>
      <Ionicons name={icon} size={18} color={colors.forest} aria-hidden />
      <AppText weight="semibold" size={13}>
        {label}
      </AppText>
    </PillButton>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 4, padding: CARD_PADDING, ...squircle(CARD_RADIUS), backgroundColor: colors.surface },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 30 },
  chip: { height: 30, justifyContent: 'center', paddingHorizontal: 12 },
  buttons: { flexDirection: 'row', gap: 8, marginTop: 8 },
  linkButton: {
    flex: 1,
    height: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  codeBox: { padding: 14, ...squircle(16), backgroundColor: '#FFFFFF' },
}));
