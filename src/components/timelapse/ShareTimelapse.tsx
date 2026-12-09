import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import type { FrameSequence } from '@/lib/timelapseMedia';
import { shareTimelapse } from '@/lib/api';
import { usePosting } from '@/lib/postingStatus';
import Ionicons from '@/components/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { attempt } from '@/lib/attempt';

type Props = {
  sessionId: string;
  sequence?: FrameSequence;           // the photos in this browser (gone once posted: the phone's space is freed)
  shared: number | null | undefined; // photos already posted (null = not posted yet)
  onPosted?: () => void;              // it's on the feed now (the recap's Send to friends waits for this)
};

// Every timelapse is posted to your friends' feed (Home → Feed): this posts it as soon as it's shown
// ("Posting… 40%") and then says so. Posting carries on if you leave (the tab bar shows a pill), and
// coming back shows how far it got. There's no "don't post": the only way to take a timelapse off
// the feed is to delete the timelapse (Delete timelapse on the recap and the session's page).
export function ShareTimelapse({ sessionId, sequence, shared: sharedAtStart, onPosted }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [shared, setShared] = useState(sharedAtStart ?? null);
  const posting = usePosting(sessionId);
  const progress = posting && !posting.failed ? posting.progress : null; // 0 → 1 while posting
  const [error, setError] = useState<Error>();

  async function post() {
    if (!sequence) return;
    setError(undefined);
    await attempt(async () => {
      setShared(await shareTimelapse(sessionId, sequence));
      onPosted?.();
    }, (e) => {
      setError(e as Error);
    });
  }

  // not posted yet (just finished, or an earlier upload didn't finish): post it now, once
  const started = useRef(false);
  useEffect(() => {
    if (started.current || sharedAtStart || !sequence?.frames.length) return;
    // (still posting from before you left: post() picks up the same upload)
    started.current = true;
    queueMicrotask(post);
  }, [sharedAtStart, sequence?.frames.length, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sequence?.frames.length && !shared) return null;

  return (
    <View style={{ gap: 6 }}>
      {progress !== null ? (
        // uploading: a bar that fills up
        <View style={styles.box}>
          <AppText weight="semibold" size={15}>
            Posting to your friends’ feed… {Math.round(progress * 100)}%
          </AppText>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
          <AppText size={12} color={colors.mutedStrong}>
            You can leave this page. It keeps posting in the background.
          </AppText>
        </View>
      ) : shared ? (
        <View style={[styles.box, styles.posted]}>
          <Ionicons name="checkmark" size={20} color={colors.forest} />
          <AppText weight="semibold" size={15} style={{ flex: 1 }}>
            Posted to your friends’ feed
          </AppText>
        </View>
      ) : (
        // the upload failed (no connection?): try again
        (error || posting?.failed) && <Button title="Try posting again" icon="refresh" onPress={post} />
      )}
      {/* TEMP (dev only): re-post from the photos on this device, replacing the posted video */}
      {__DEV__ && shared && progress === null && !!sequence?.frames.length && (
        <Button outline title={`Replace posted video (${sequence.frames.length} photos here)`} icon="refresh" onPress={post} />
      )}
      <ErrorMessage error={error} />
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  box: { gap: 8, padding: 14, ...squircle(14), backgroundColor: colors.surface },
  posted: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.sageTint },
  track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.ink(0.08) },
  fill: { height: '100%', borderRadius: 4, backgroundColor: colors.sage },
}));
