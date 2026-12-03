import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import { ErrorMessage } from '@/components/ErrorMessage';
import { makeStyles, squircle, useColors } from '@/constants/theme';
import { shareTimelapse, unshareTimelapse } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

type Props = {
  sessionId: string;
  frames: string[];            // the photos in this browser
  shared: number | null | undefined; // photos already posted (null = not posted)
  auto?: boolean;              // post it right away (after "End session"), unless you said no before
};

// Remembers "Don't post" / "Remove", so opening the recap again doesn't post it again
const notPostedKey = (sessionId: string) => `dormant.notPosted.${sessionId}`;

// Posting a timelapse to your friends' feed (Home → Feed). After a session it posts by itself
// ("Posting… 40%", with Don't post); once posted: "Posted to your friends' feed · Remove".
export function ShareTimelapse({ sessionId, frames, shared: sharedAtStart, auto = false }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const [shared, setShared] = useState(sharedAtStart ?? null);
  const [progress, setProgress] = useState<number | null>(null); // 0 → 1 while uploading
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<Error>();
  const cancelled = useRef(false);

  async function post() {
    cancelled.current = false;
    localStorage.removeItem(notPostedKey(sessionId));
    setError(undefined);
    setProgress(0);
    try {
      setShared(await shareTimelapse(sessionId, frames, setProgress, () => cancelled.current));
    } catch (e) {
      if ((e as Error).name !== 'CancelledError') setError(e as Error);
    } finally {
      setProgress(null);
    }
  }

  // after a session: post it right away (once; not again if you took it down)
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!auto || autoStarted.current || sharedAtStart || frames.length === 0) return;
    if (localStorage.getItem(notPostedKey(sessionId))) return;
    autoStarted.current = true;
    queueMicrotask(post);
  }, [auto, sharedAtStart, frames.length, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps

  function dontPost() {
    cancelled.current = true; // the upload stops at its next step and removes what it sent
    localStorage.setItem(notPostedKey(sessionId), '1');
  }

  async function remove() {
    if (!(await confirm('Remove from the feed?', 'Friends won’t see this timelapse or its comments anymore. It stays in this browser.', 'Remove'))) return;
    setRemoving(true);
    setError(undefined);
    try {
      await unshareTimelapse(sessionId);
      localStorage.setItem(notPostedKey(sessionId), '1');
      setShared(null);
    } catch (e) {
      setError(e as Error);
    } finally {
      setRemoving(false);
    }
  }

  if (frames.length === 0) return null;

  return (
    <View style={{ gap: 6 }}>
      {progress !== null ? (
        // uploading: a bar that fills up
        <View style={styles.box}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <AppText weight="semibold" size={15} style={{ flex: 1 }}>
              Posting to your friends’ feed… {Math.round(progress * 100)}%
            </AppText>
            <Pressable onPress={dontPost} hitSlop={10} accessibilityRole="button">
              <AppText weight="bold" size={14} color={colors.mutedStrong}>
                Don’t post
              </AppText>
            </Pressable>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${Math.round(progress * 100)}%` }]} />
          </View>
          <AppText size={12} color={colors.mutedStrong}>
            Keep dormant open until it’s done.
          </AppText>
        </View>
      ) : shared ? (
        <View style={[styles.box, styles.posted]}>
          <Ionicons name="checkmark-circle" size={20} color={colors.forest} />
          <AppText weight="semibold" size={15} style={{ flex: 1 }}>
            Posted to your friends’ feed
          </AppText>
          <Pressable onPress={remove} disabled={removing} hitSlop={10} accessibilityRole="button">
            <AppText weight="bold" size={14} color={colors.error}>
              {removing ? 'Removing…' : 'Remove'}
            </AppText>
          </Pressable>
        </View>
      ) : (
        <Button title="Post to feed" icon="people-outline" onPress={post} />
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
