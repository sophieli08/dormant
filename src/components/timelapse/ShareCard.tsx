import { Loading } from '@/components/Loading';
import { AppText } from '@/components/AppText';
import { BottomSheet } from '@/components/BottomSheet';
import { ErrorMessage } from '@/components/ErrorMessage';
import Ionicons from '@/components/Ionicons';
import { PersonAvatar } from '@/components/PersonAvatar';
import { PillButton } from '@/components/PillButton';
import { SearchBar } from '@/components/SearchBar';
import { Squishy } from '@/components/Squishy';
import { makeStyles, spacing, squircle, useColors, radius } from '@/constants/theme';
import { getFriends, getSharedTimelapse, getSharedTimelapseInfo, shareToFriends, videoToSave } from '@/lib/api';
import { shareVideoFile } from '@/lib/shareVideo';
import { placesLabel, sessionDuration } from '@/lib/format';
import { forPlayback, frameData, type FrameSequence } from '@/lib/timelapseMedia';
import { useApi } from '@/lib/useApi';
import { makeTimelapseVideo, videoSupported } from '@/lib/video';
import { canShareFile, downloadFile, shareFileOnWeb } from '@/lib/webShare';
import type { StudySession } from '@/types';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { attempt } from '@/lib/attempt';

type Props = {
  session: StudySession;
  sequence?: FrameSequence; // local photos or frames from an older post
  posted: boolean;          // on the friends' feed: needed before it can be sent to friends
};

// "Thu, Dec 5 · 2:10 PM" and the file name "dormant Thu, Dec 5, 2.10 PM, Van Pelt"
function when(iso: string) {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return { day, time };
}
function videoName(session: Pick<StudySession, 'startedAt' | 'spot'>) {
  const { day, time } = when(session.startedAt);
  return `dormant ${day}, ${time.replace(':', '.')}, ${session.spot.name}`.replace(/[\\/:*?"<>|]/g, '').slice(0, 120);
}

// The cover: a photo from the middle, like the feed's
function useCover(sessionId: string, sequence: FrameSequence | undefined, posted: boolean) {
  const frame = sequence?.frames[Math.floor((sequence?.frames.length ?? 0) / 2)];
  const [local, setLocal] = useState<string>();
  useEffect(() => {
    if (!frame || typeof frame === 'string') return;
    let url: string | undefined;
    let active = true;
    // a photo saved in this browser is read when it's needed
    void frameData(frame).then((data) => {
      if (!active || typeof data === 'string') return;
      url = URL.createObjectURL(data);
      setLocal(url);
    }, () => {});
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [frame]);
  const remote = useApi(() => (!frame && posted ? getSharedTimelapseInfo(sessionId).then((t) => t?.cover ?? null) : Promise.resolve(null)), [sessionId, !!frame, posted]);
  if (typeof frame === 'string') return frame;
  return frame ? local : remote.data ?? undefined;
}

// After a session, under the timelapse: a preview of what you're sharing (its cover, named with the
// day, time and place), Send to friends (a card in their DMs), and Share outside dormant.
//
// A web app can't open Instagram Stories or Messages with a video attached: on a phone those buttons
// open the share sheet with the video (Instagram and Messages are in it), Save gives "Save Video",
// and More is the whole sheet. Where the browser can't share files (most computers), they download it.
// The share sheet has to open right after a tap, so the video is made as soon as this shows.
export function ShareCard({ session, sequence, posted }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const cover = useCover(session.id, sequence, posted);
  const { day, time } = when(session.startedAt);
  const [sending, setSending] = useState(false);

  // the video, made once (reuses the one made for posting)
  const [video, setVideo] = useState<Blob>();
  const [progress, setProgress] = useState(0);
  const [videoError, setVideoError] = useState<Error>();
  const [note, setNote] = useState<string>();
  const making = useRef<Promise<Blob> | null>(null);
  // The iOS app shares the posted video when there is one; otherwise it makes one from the photos on
  // this phone (video.native.ts) when you tap, and shares that.
  const app = Platform.OS !== 'web';
  const appVideo = useApi(() => (app && posted ? getSharedTimelapse(session.id).then((m) => ('video' in m ? m.video : null)) : Promise.resolve(null)), [app, posted, session.id]);
  const [appSharing, setAppSharing] = useState(false);
  const localFrames = !!sequence?.frames.length && typeof sequence.frames[0] === 'string';
  const canMake = app ? !!appVideo.data || localFrames : posted || (videoSupported && !!sequence?.frames.length);
  function makeVideo() {
    if (!making.current) {
      setVideoError(undefined);
      making.current = videoToSave(session.id, sequence, posted, setProgress).then(
        (blob) => {
          setVideo(blob);
          return blob;
        },
        (e) => {
          making.current = null;
          setVideoError(e as Error);
          throw e;
        },
      );
    }
    return making.current;
  }
  useEffect(() => {
    if (canMake && !app) makeVideo().catch(() => {});
  }, [canMake]); // eslint-disable-line react-hooks/exhaustive-deps

  const name = videoName(session);
  const sheetWorks = canShareFile();
  async function shareOut(how: 'instagram' | 'messages' | 'save' | 'more') {
    setNote(undefined);
    if (app) {
      if (appSharing || (!appVideo.data && !localFrames)) return;
      setAppSharing(true);
      setVideoError(undefined);
      return await attempt(async () => {
        if (appVideo.data) return await shareVideoFile(appVideo.data as string, session.id);
        setProgress(0);
        const made = (await makeTimelapseVideo(forPlayback(sequence as FrameSequence), setProgress)) as unknown as { uri: string };
        await shareVideoFile(made.uri, session.id);
      }, (e) => {
        setVideoError(e as Error);
      }, () => {
        setAppSharing(false);
      });
    }
    return await attempt(async () => {
      const blob = video ?? (await makeVideo());
      if (how === 'save' && !sheetWorks) {
        downloadFile(blob, `${name}.${blob.type === 'video/mp4' ? 'mp4' : 'webm'}`);
        setNote('Saved to your downloads');
        return;
      }
      const result = await shareFileOnWeb(blob, name);
      if (result === 'downloaded') {
        setNote(how === 'instagram' || how === 'messages'
          ? `Saved to your downloads. Open dormant on your phone to share it straight to ${how === 'instagram' ? 'Instagram' : 'Messages'}.`
          : 'Saved to your downloads');
      }
    }, (e) => {
      setVideoError(e as Error);
    });
  }

  const ready = app ? !appSharing : !!video;
  const outside = app ? [
    // the iPhone's share sheet has Save Video, Instagram and Messages in it
    { key: 'more', label: appSharing ? (appVideo.data ? 'Getting it…' : `Making it… ${Math.round(progress * 100)}%`) : 'Save or share', icon: 'share-outline', bg: colors.ink(0.07), fg: colors.forest },
  ] as const : [
    { key: 'instagram', label: 'Instagram story', icon: 'logo-instagram', bg: '#E1306C', fg: '#FFFFFF' },
    { key: 'messages', label: 'Messages', icon: 'chatbubble', bg: '#34C759', fg: '#FFFFFF' },
    { key: 'save', label: sheetWorks ? 'Save to Photos' : 'Download', icon: 'download-outline', bg: colors.ink(0.07), fg: colors.forest },
    { key: 'more', label: 'More', icon: 'ellipsis-horizontal', bg: colors.ink(0.07), fg: colors.forest },
  ] as const;

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={styles.cover}>
          {cover ? <Image source={{ uri: cover }} style={{ width: '100%', height: '100%' }} resizeMode="cover" accessibilityLabel="Timelapse cover" /> : <Ionicons name="videocam-outline" size={22} color={colors.mutedStrong} aria-hidden />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText weight="bold" size={17} numberOfLines={1}>{day} · {time}</AppText>
          <AppText size={15} color={colors.mutedStrong} numberOfLines={1}>{placesLabel(session)}</AppText>
          <AppText size={13} color={colors.mutedStrong}>{sessionDuration(session)}</AppText>
        </View>
      </View>

      <PillButton
        tone="primary"
        onPress={() => setSending(true)}
        disabled={!posted}
        accessibilityRole="button"
        accessibilityLabel="Send to friends"
        style={[styles.send, !posted && { opacity: 0.5 }]}
      >
        <Ionicons name="paper-plane" size={19} color={colors.onPrimary} aria-hidden />
        <AppText weight="semibold" size={17} color={colors.onPrimary}>
          {posted ? 'Send to friends' : 'Send to friends once it’s posted'}
        </AppText>
      </PillButton>

      {canMake && (
        <View style={{ gap: 10 }}>
          <AppText weight="semibold" size={14} color={colors.mutedStrong}>
            Share outside dormant
          </AppText>
          <View style={styles.row}>
            {outside.map((o) => (
              <Squishy key={o.key} onPress={() => shareOut(o.key)} squish={0.92} accessibilityRole="button" accessibilityLabel={o.label} style={styles.target}>
                <View style={[styles.circle, { backgroundColor: o.bg }, !ready && { opacity: 0.45 }]}>
                  <Ionicons name={o.icon} size={24} color={o.fg} aria-hidden />
                </View>
                <AppText size={12} weight="medium" numberOfLines={2} style={{ textAlign: 'center' }}>
                  {o.label}
                </AppText>
              </Squishy>
            ))}
          </View>
          {!app && !ready && !videoError && (
            <AppText size={12} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              Getting the video ready… {Math.round(progress * 100)}%
            </AppText>
          )}
          {note && (
            <AppText size={13} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
              {note}
            </AppText>
          )}
          <ErrorMessage error={videoError} onRetry={() => (app ? appVideo.reload() : makeVideo().catch(() => {}))} />
        </View>
      )}

      <SendToFriendsSheet sessionId={session.id} visible={sending} onClose={() => setSending(false)} />
    </View>
  );
}

const listNames = (names: string[]) =>
  names.length <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${names.length - 2} more`;

// Pick friends; Send puts the timelapse in each one's DMs as a card
function SendToFriendsSheet({ sessionId, visible, onClose }: { sessionId: string; visible: boolean; onClose: () => void }) {
  const colors = useColors();
  const styles = useStyles();
  const { height } = useWindowDimensions();
  const friends = useApi(() => (visible ? getFriends() : Promise.resolve(null)), [visible]);
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<Error>();

  // a fresh start each time it opens
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPicked([]);
      setSent(null);
      setError(undefined);
      setQuery('');
    }
  }

  const all = friends.data ?? [];
  const q = query.trim().toLowerCase();
  const shown = q ? all.filter((f) => f.name.toLowerCase().includes(q) || (f.username ?? '').toLowerCase().includes(q)) : all;
  const names = all.filter((f) => picked.includes(f.id)).map((f) => f.name.split(' ')[0]);
  const toggle = (id: string) => setPicked((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));

  async function send() {
    if (busy || picked.length === 0) return;
    setBusy(true);
    setError(undefined);
    await attempt(async () => {
      await shareToFriends(sessionId, picked);
      setSent(listNames(names));
      setPicked([]);
    }, (e) => {
      setError(e as Error);
    }, () => {
      setBusy(false);
    });
  }

  return (
    <BottomSheet visible={visible} title="Send to friends" onClose={onClose}>
      {!friends.data ? (
        friends.error ? (
          <ErrorMessage error={friends.error} onRetry={friends.reload} />
        ) : (
          <Loading />
        )
      ) : all.length === 0 ? (
        <AppText size={15} color={colors.mutedStrong} style={{ marginVertical: 16 }}>
          Add friends first, from the Friends tab.
        </AppText>
      ) : (
        <View style={{ gap: 12 }}>
          {all.length > 6 && <SearchBar value={query} onChangeText={setQuery} placeholder="Search friends" />}
          <ScrollView style={{ maxHeight: height * 0.45 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {shown.map((f) => {
              const on = picked.includes(f.id);
              return (
                <Pressable
                  key={f.id}
                  onPress={() => toggle(f.id)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={f.name}
                  style={({ pressed }) => [styles.friendRow, pressed && { opacity: 0.6 }]}
                >
                  <View pointerEvents="none">
                    <PersonAvatar id={f.id} username={f.username} name={f.name} source={f.avatar} size={44} plain />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText weight="semibold" size={16} numberOfLines={1}>{f.name}</AppText>
                    {f.username && <AppText size={13} color={colors.mutedStrong} numberOfLines={1}>@{f.username}</AppText>}
                  </View>
                  <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.primary : colors.mutedStrong} aria-hidden />
                </Pressable>
              );
            })}
          </ScrollView>
          {sent && (
            <AppText size={14} weight="semibold" color={colors.primary}>
              Sent to {sent}
            </AppText>
          )}
          <ErrorMessage error={error} />
          <PillButton tone="primary" onPress={send} disabled={busy || picked.length === 0} accessibilityRole="button" style={[styles.send, picked.length === 0 && { opacity: 0.5 }]}>
            {busy ? (
              <ActivityIndicator color={colors.onPrimary} />
            ) : (
              <>
                <Ionicons name="paper-plane" size={19} color={colors.onPrimary} aria-hidden />
                <AppText weight="semibold" size={17} color={colors.onPrimary} numberOfLines={1} style={{ flexShrink: 1 }}>
                  {names.length ? `Send to ${listNames(names)}` : 'Pick friends'}
                </AppText>
              </>
            )}
          </PillButton>
        </View>
      )}
    </BottomSheet>
  );
}

const useStyles = makeStyles((colors) => ({
  card: { gap: 14, padding: spacing.card, backgroundColor: colors.surface, ...squircle(20) },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cover: { width: 64, height: 86, borderRadius: radius.input, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.06) },
  send: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingHorizontal: 18 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  target: { flex: 1, alignItems: 'center', gap: 6 },
  circle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  friendRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
}));
