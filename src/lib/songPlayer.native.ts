// The iOS app's version of songPlayer.ts: the same one song for the whole app (a session's song in
// the feed, on a session's page, or a preview in the song search), with the same exports. The
// website needs a first tap before it may play sound; the app doesn't, so here a song just plays.
// Played with expo-audio; like the website, it plays with the ringer switch off, and stops when you
// leave the app.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';
import { previewEnd, previewFrom, previewStart } from './songs';
import { isVisible, onVisibilityChange } from './visibility';

const SOUND_KEY = 'dormant.songSound';

type State = {
  url: string | null;   // the preview playing
  owner: string | null; // who started it: a post or page, so it can stop only its own song
  playing: boolean;     // actually making sound
  soundOn: boolean;     // the speaker button: off mutes songs everywhere (saved)
};

let state: State = { url: null, owner: null, playing: false, soundOn: true };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

// the speaker button's saved setting (read once; it starts on until then, as on the website)
AsyncStorage.getItem(SOUND_KEY).then((saved) => {
  if (saved !== 'off') return;
  set({ soundOn: false });
  audio?.pause();
}, () => {});

let audio: AudioPlayer | null = null;
let source: string | null = null;     // what the player has loaded
let seekWhenLoaded: number | null = null; // a new song starts at its preview start once it's loaded
let needsStart = false;
function player() {
  if (!audio) {
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' }).catch(() => {});
    audio = createAudioPlayer(null, { updateInterval: 100 }); // often enough to loop a part on time
    audio.addListener('playbackStatusUpdate', (status) => {
      if (status.playing !== state.playing) set({ playing: status.playing });
      if (status.isLoaded && seekWhenLoaded !== null) {
        const at = seekWhenLoaded;
        seekWhenLoaded = null;
        audio?.seekTo(at).catch(() => {});
      }
      // the part ended (its end, or the preview's): again from its start, like the timelapse it goes with
      const end = state.url ? previewEnd(state.url) : null;
      const pastEnd = end !== null && status.playing && status.currentTime >= end;
      if ((status.didJustFinish || pastEnd) && state.url && state.soundOn && isVisible()) tryPlay(true);
    });
  }
  return audio;
}

// Leaving the app (another app, locked phone) stops the song; coming back plays it again
onVisibilityChange(() => {
  if (!isVisible()) audio?.pause();
  else if (state.url && state.soundOn) tryPlay();
});

function tryPlay(restart = false) {
  if (!state.url) return;
  const a = player();
  const next = previewFrom(state.url, 0);
  const start = previewStart(state.url);
  if (source !== next) {
    source = next;
    seekWhenLoaded = start;
    a.replace({ uri: next });
  } else if (restart || needsStart) {
    a.seekTo(start).catch(() => {});
  }
  needsStart = false;
  a.play();
}

/** Plays this song for `owner` (a post's or page's id), replacing whatever was playing. */
export function playSong(url: string | null | undefined, owner: string) {
  if (!url) return;
  if (state.url === url && state.owner === owner && (state.playing || !state.soundOn)) return;
  audio?.pause();
  set({ url, owner, playing: false });
  needsStart = true;
  if (state.soundOn) tryPlay();
}

/** Stops the song, if it's still this owner's (scrolled past, page closed). */
export function stopSong(owner: string) {
  if (state.owner !== owner) return;
  audio?.pause();
  set({ url: null, owner: null, playing: false });
}

/** The speaker button: sound off mutes songs everywhere, on starts the current one. */
export function setSongSound(on: boolean) {
  AsyncStorage.setItem(SOUND_KEY, on ? 'on' : 'off').catch(() => {});
  set({ soundOn: on });
  if (on) tryPlay();
  else audio?.pause();
}

/** Tapping a song: play it (with sound) if it isn't, stop it if it is. */
export function toggleSong(url: string | null | undefined, owner: string) {
  if (!url) return;
  if (state.url === url && state.owner === owner && state.playing) {
    stopSong(owner);
    return;
  }
  if (!state.soundOn) set({ soundOn: true });
  AsyncStorage.setItem(SOUND_KEY, 'on').catch(() => {});
  set({ url, owner });
  tryPlay(true);
}

export function useSongPlayer() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}
