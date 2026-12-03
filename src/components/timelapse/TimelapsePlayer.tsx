import { makeStyles, squircle } from '@/constants/theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

const FPS = 24; // photos per second when playing (24 = smooth, like film)
const AHEAD = 12; // photos loaded ahead of time (half a second), hidden until it's their turn

// Plays the photos one after another, like a flipbook, looping. Tap to pause/play.
// A bar along the bottom fills up as it plays and starts over when it loops.
//
// No flashing: the next photos are loaded ahead as hidden images, and a photo is only shown once
// it has loaded. Until then the last one stays up (swapping one image's photo instead would
// blank it while the new one loads, showing the green background for a moment).
// Keep the cover visible until a playback frame has loaded.
export function TimelapsePlayer({ frames, cover, playback }: {
  frames: string[];
  cover?: string | null;
  playback?: { playing: boolean; onChange: (playing: boolean) => void };
}) {
  const styles = useStyles();
  const n = frames.length;
  const [target, setTarget] = useState(0); // where playback is up to
  const [shown, setShown] = useState(0); // the photo on screen: target, once it has loaded
  const [loaded, setLoaded] = useState<ReadonlySet<number>>(new Set()); // photos (by number) loaded and on the page
  const [localPlaying, setPlaying] = useState(true);
  const playing = playback?.playing ?? localPlaying;
  const ready = loaded.size > 0;

  useEffect(() => {
    if (!playing || !ready || n < 2) return;
    const timer = setInterval(() => setTarget((t) => (t + 1) % n), 1000 / FPS); // loops back to the start
    return () => clearInterval(timer);
  }, [playing, ready, n]);

  // show the photo playback is up to as soon as it has loaded
  if (loaded.has(target) && shown !== target) setShown(target);

  if (n === 0) return null;

  // on the page: the photo shown, and the next ones being loaded (each kept by its number, so an
  // image that has loaded isn't loaded again when its turn comes)
  const onPage = new Set<number>([shown]);
  if (playing) for (let k = 0; k <= AHEAD && k < n; k++) onPage.add((target + k) % n);

  const mark = (i: number, isLoaded: boolean) =>
    setLoaded((set) => {
      if (set.has(i) === isLoaded) return set;
      const next = new Set(set);
      if (isLoaded) next.add(i);
      else next.delete(i);
      return next;
    });

  const progress = n > 1 ? shown / (n - 1) : 1;

  return (
    <Pressable onPress={() => (playback?.onChange ?? setPlaying)(!playing)} style={styles.frame} accessibilityRole="button" accessibilityLabel={playing ? 'Pause timelapse' : 'Play timelapse'}>
      {cover && !loaded.has(shown) && <Image source={{ uri: cover }} style={StyleSheet.absoluteFill} resizeMode="cover" fadeDuration={0} />}
      {[...onPage].map((i) => (
        <Frame key={i} uri={frames[i]} visible={i === shown} onLoad={() => mark(i, true)} onGone={() => mark(i, false)} />
      ))}
      {!playing && (
        <View style={styles.center}>
          <Ionicons name="play" size={56} color="#FFFFFF" style={styles.play} />
        </View>
      )}
      {/* how far through it is */}
      <View style={styles.track} pointerEvents="none">
        <View style={[styles.fill, { width: `${progress * 100}%` }]} />
      </View>
    </Pressable>
  );
}

// One photo, hidden until it's shown. Says when it has loaded, and when it leaves the page
// (it would have to load again next time round).
function Frame({ uri, visible, onLoad, onGone }: { uri: string; visible: boolean; onLoad: () => void; onGone: () => void }) {
  useEffect(() => onGone, []); // eslint-disable-line react-hooks/exhaustive-deps
  return <Image source={{ uri }} style={[StyleSheet.absoluteFill, { opacity: visible ? 1 : 0 }]} resizeMode="cover" fadeDuration={0} onLoad={onLoad} />;
}

const useStyles = makeStyles((colors) => ({
  frame: { width: '100%', aspectRatio: 3 / 4, ...squircle(16), overflow: 'hidden', backgroundColor: colors.pine },
  center: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  play: { textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 8, textShadowOffset: { width: 0, height: 1 } },
  track: { position: 'absolute', left: 12, right: 12, bottom: 12, height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.3)' },
  fill: { height: '100%', borderRadius: 2, backgroundColor: '#FFFFFF' },
}));
