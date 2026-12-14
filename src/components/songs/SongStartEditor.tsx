// Choosing which part of a song plays (SongStartPicker.tsx), like Instagram's music picker: the song's
// waveform slides under a fixed window, and the part inside the window is the part that plays. The
// song plays while you choose, and starts again from the new spot each time you let go.
// The same code runs on the website and in the iOS app (useSongLength reads the preview's length).
import { useEffect, useId, useRef, useState } from 'react';
import { Image, Platform, Pressable, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { Button } from '@/components/Button';
import Ionicons from '@/components/Ionicons';
import { useColors, radius } from '@/constants/theme';
import { useSongLength } from '@/lib/songLength';
import { playSong, stopSong, toggleSong, useSongPlayer } from '@/lib/songPlayer';
import { artworkAt, previewFrom, previewStart, type Song } from '@/lib/songs';

export function timestamp(seconds: number) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// The part that plays is as long as the timelapse it goes with (partSeconds); without one, this long
export const WINDOW_SECONDS = 15;
const BAR = 3;
const GAP = 3;

// A song's bars: made up (we don't have the real waveform), but the same every time for a song
export function waveform(seed: string, count: number) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const bars: number[] = [];
  for (let i = 0; i < count; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    const noise = ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    const beat = 0.5 + 0.5 * Math.sin(i / 2.3) * Math.sin(i / 7.1);
    bars.push(0.22 + 0.78 * (0.55 * noise + 0.45 * beat));
  }
  return bars;
}

// partSeconds: how long the timelapse plays. The window is that long; dragging only moves where it
// starts. Apple gives a 30-second preview of each song (not the whole song), so the part is somewhere
// in those 30 seconds, and a timelapse as long as the preview gets all of it.
export function StartEditor({ song, onSave, partSeconds }: { song: Song & { preview: string }; onSave: (url: string) => void; partSeconds?: number }) {
  const colors = useColors();
  const owner = useId();
  const player = useSongPlayer();
  const url = song.preview;
  const playing = player.owner === owner && player.playing;
  const { length, error } = useSongLength(url);
  const whole = Math.floor(length);
  const part = Math.max(1, Math.min(Math.round(partSeconds ?? WINDOW_SECONDS), whole || 30)); // seconds that play
  const max = Math.max(0, whole - part); // the latest start where the whole part still fits

  // where the window starts, in seconds: a fraction while you drag, whole seconds once you let go
  const [position, setPosition] = useState(previewStart(url));
  const shown = Math.min(Math.round(position), max);
  const [opening] = useState(() => previewStart(url)); // where it starts when the chooser opens

  // the song plays while you choose (the tap that opened this counts as the tap browsers ask for)
  useEffect(() => {
    if (length) playSong(previewFrom(url, Math.min(opening, max), part), owner);
  }, [length, max, opening, url, owner, part]);
  useEffect(() => () => stopSong(owner), [owner]);

  function settle(seconds: number) {
    const next = Math.min(max, Math.max(0, Math.round(seconds)));
    setPosition(next);
    playSong(previewFrom(url, next, part), owner);
  }

  // the strip: as wide as the sheet, with the window in the middle
  const [width, setWidth] = useState(0);
  const windowWidth = Math.max(0, width * 0.5);
  const perSecond = windowWidth / part;
  const windowLeft = (width - windowWidth) / 2;
  const step = BAR + GAP;
  const bars = waveform(url.split('#')[0], Math.max(1, Math.ceil((length || 30) * perSecond / step)));
  const offset = windowLeft - Math.min(position, max) * perSecond; // where the song's first bar is

  const drag = useRef({ x: 0, from: 0 });
  const ready = !!length && width > 0;

  return (
    <View style={{ gap: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {song.artwork
          ? <Image source={{ uri: artworkAt(song, 160) ?? undefined }} style={{ width: 48, height: 48, borderRadius: radius.small }} />
          : <View style={{ width: 48, height: 48, borderRadius: radius.small, backgroundColor: colors.sageTint }} />}
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText weight="bold" size={16} numberOfLines={1}>{song.title}</AppText>
          <AppText size={14} color={colors.mutedStrong} numberOfLines={1}>{song.artist}</AppText>
        </View>
        <Pressable
          onPress={() => toggleSong(previewFrom(url, shown, part), owner)}
          disabled={!length}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause' : 'Play from here'}
          style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink(0.07) }, pressed && { opacity: 0.6 }]}
        >
          <Ionicons name={playing ? 'pause' : 'play'} size={18} color={colors.forest} aria-hidden />
        </Pressable>
      </View>

      <View style={{ alignItems: 'center', gap: 2 }}>
        <AppText weight="bold" size={34} style={{ fontVariant: ['tabular-nums'] }}>{timestamp(shown)}–{timestamp(shown + part)}</AppText>
        <AppText size={13} color={colors.mutedStrong} style={{ textAlign: 'center' }}>
          {error
            ? 'Couldn’t load this song preview. Close and try again.'
            : !length
              ? 'Loading preview…'
              : max === 0
                ? `Your timelapse is as long as the song’s ${whole}-second preview, so all of it plays`
                : `Drag the song to choose your ${part} seconds (as long as your timelapse)`}
        </AppText>
      </View>

      <View
        accessible
        focusable
        accessibilityRole="adjustable"
        accessibilityLabel="Where the song starts"
        accessibilityValue={{ text: timestamp(shown) }}
        accessibilityState={{ disabled: !ready }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => settle(shown + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        {...(Platform.OS === 'web' ? {
          tabIndex: 0,
          onKeyDown: (e: { key: string; preventDefault: () => void }) => {
            const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[e.key];
            if (by === undefined || !ready) return;
            e.preventDefault();
            settle(shown + by);
          },
        } as object : {})}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => ready}
        onMoveShouldSetResponder={() => ready}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          drag.current = { x: e.nativeEvent.pageX, from: Math.min(position, max) };
        }}
        onResponderMove={(e) => {
          // drag the song left to go later in it, like Instagram
          const seconds = drag.current.from - (e.nativeEvent.pageX - drag.current.x) / perSecond;
          setPosition(Math.min(max, Math.max(0, seconds)));
        }}
        onResponderRelease={(e) => settle(drag.current.from - (e.nativeEvent.pageX - drag.current.x) / perSecond)}
        onResponderTerminate={() => settle(position)}
        style={[
          { height: 76, justifyContent: 'center', overflow: 'hidden', opacity: length ? 1 : 0.4 },
          Platform.OS === 'web' && ({ cursor: ready ? 'grab' : 'default', touchAction: 'none', userSelect: 'none', outlineStyle: 'none' } as object),
        ]}
      >
        {/* the song's bars, sliding under the window */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
          {bars.map((h, i) => {
            const x = offset + i * step;
            if (x < -step || x > width) return null;
            const inside = x + BAR > windowLeft && x < windowLeft + windowWidth;
            return (
              <View
                key={i}
                style={{
                  position: 'absolute', left: x, top: 38 - h * 22, width: BAR, height: h * 44, borderRadius: BAR / 2,
                  backgroundColor: inside ? colors.primary : colors.ink(0.2),
                }}
              />
            );
          })}
        </View>
        {/* the window: the part that plays */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute', left: windowLeft, width: windowWidth, top: 2, bottom: 2,
            borderWidth: 3, borderColor: colors.primary, borderRadius: radius.card, backgroundColor: colors.ink(0.05),
          }}
        />
      </View>

      <Button title="Done" disabled={!length} onPress={() => onSave(previewFrom(url, shown, part))} />
    </View>
  );
}
