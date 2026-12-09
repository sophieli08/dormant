import { AppText } from '@/components/AppText';
import { RevealText } from '@/components/Reveal';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { BackButton } from '@/components/IconButton';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PersonName } from '@/components/PersonLink';
import { Screen } from '@/components/Screen';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { getOpenReports, resolveReport, takeDownReported, type Report, type ReportKind, type ReportReason } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { useApi } from '@/lib/useApi';
import { attempt } from '@/lib/attempt';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

const REASON: Record<ReportReason, string> = {
  harassment: 'Bullying or harassment',
  hate: 'Hate speech or symbols',
  sexual: 'Nudity or sexual content',
  violence: 'Violence, threats or self-harm',
  spam: 'Spam or a fake account',
  other: 'Something else',
};
const WHAT: Record<ReportKind, string> = {
  person: 'Account',
  post: 'Timelapse',
  comment: 'Comment',
  message: 'Direct message',
  group_message: 'Group chat message',
};

// The dormant team only (Profile → Reports): what people reported, oldest first. Apple expects each
// one handled within 24 hours: take it down (deletes the comment, unsends the message, unshares the
// timelapse), or mark it handled if it's fine. Accounts that keep breaking the rules: delete them
// in Supabase (Authentication → Users).
export default function Reports() {
  const colors = useColors();
  const styles = useStyles();
  const reports = useApi(() => getOpenReports(), [], 'reports');
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<Error>();

  async function act(r: Report, how: 'take-down' | 'fine') {
    if (how === 'take-down' && !(await confirm(`Take down this ${WHAT[r.kind].toLowerCase()}?`, 'It’s removed for everyone, and the report is marked handled.', 'Take down'))) return;
    setBusy(r.id);
    setError(undefined);
    await attempt(async () => {
      if (how === 'take-down') await takeDownReported(r);
      else await resolveReport(r.id);
      reports.reload();
    }, (e) => {
      setError(e as Error);
    }, () => {
      setBusy(undefined);
    });
  }

  return (
    <Screen scroll desktopWidth="detail" style={{ paddingTop: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <BackButton />
        <AppText weight="bold" size={20}>
          Reports
        </AppText>
      </View>

      <ErrorMessage error={error} />
      {reports.error ? (
        <ErrorMessage error={reports.error} onRetry={reports.reload} />
      ) : !reports.data ? (
        <ActivityIndicator color={colors.forest} style={{ marginTop: 32 }} />
      ) : reports.data.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 8, marginTop: 48 }}>
          <Ionicons name="checkmark-circle-outline" size={40} color={colors.sage} />
          <RevealText weight="semibold" size={17}>
            No reports to look at
          </RevealText>
        </View>
      ) : (
        reports.data.map((r) => (
          <View key={r.id} style={styles.card}>
            <AppText size={13} color={colors.mutedStrong}>
              {WHAT[r.kind]} · {REASON[r.reason]} · {r.ago}
            </AppText>
            {r.reported && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <PersonAvatar id={r.reported.id} name={r.reported.name} source={r.reported.avatar} size={36} plain />
                <View style={{ flex: 1 }}>
                  <PersonName person={{ id: r.reported.id, name: r.reported.name, isYou: false }} weight="bold" size={16} />
                  {r.reported.username && <AppText size={13} color={colors.mutedStrong}>@{r.reported.username}</AppText>}
                </View>
              </View>
            )}
            {r.snapshot && (
              <View style={styles.quote}>
                <AppText size={15}>{r.snapshot}</AppText>
              </View>
            )}
            {r.details && <AppText size={14}>“{r.details}”</AppText>}
            <AppText size={13} color={colors.mutedStrong}>
              Reported by {r.reporter ? r.reporter.name : 'someone who has since deleted their account'}
            </AppText>
            {r.kind === 'post' && r.itemId && (
              <Button outline title="See the timelapse" onPress={() => router.push({ pathname: '/post/[id]', params: { id: r.itemId as string } })} />
            )}
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {r.kind !== 'person' && r.itemId && (
                <View style={{ flex: 1 }}>
                  <Button title="Take down" onPress={() => act(r, 'take-down')} loading={busy === r.id} disabled={!!busy} />
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Button outline title="It’s fine" onPress={() => act(r, 'fine')} disabled={!!busy} />
              </View>
            </View>
          </View>
        ))
      )}
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 10, padding: 16, backgroundColor: colors.surface, ...squircle(22) },
  quote: { padding: 12, backgroundColor: colors.field, ...squircle(14) },
}));
