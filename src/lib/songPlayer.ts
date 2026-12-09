// The one song playing in the app: a session's song in the feed (while its timelapse is on screen),
// on a session's page, or a preview in the song search. Starting one stops the one before.
//
// Browsers only let a page play sound after you've tapped something on it. iPhones are stricter: each
// audio player has to be started by a tap once. So there's one player for the whole app, started
// silently by your first tap anywhere; after that, songs can start by themselves as you scroll.
// Before that first tap a song that tries to start waits, and starts with the tap.
import { previewEnd, previewFrom, previewStart } from './songs';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

const SOUND_KEY = 'dormant.songSound';

type State = {
  url: string | null;   // the preview playing (or waiting for a first tap)
  owner: string | null; // who started it: a post or page, so it can stop only its own song
  playing: boolean;     // actually making sound
  soundOn: boolean;     // the speaker button: off mutes songs everywhere (saved)
};

let state: State = { url: null, owner: null, playing: false, soundOn: readSound() };
const listeners = new Set<() => void>();
function set(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

function readSound() {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

let audio: HTMLAudioElement | null = null;
let unlocked = false;
let needsStart = false;
function player() {
  if (!audio && typeof Audio !== 'undefined') {
    audio = new Audio();
    audio.addEventListener('ended', () => {
      if (state.url && state.soundOn && !document.hidden) tryPlay(true);
    });
    // the part ends before the preview does: again from its start, like the timelapse it goes with
    audio.addEventListener('timeupdate', () => {
      const end = state.url ? previewEnd(state.url) : null;
      if (end !== null && audio && !audio.paused && audio.currentTime >= end) audio.currentTime = previewStart(state.url as string);
    });
    audio.addEventListener('playing', () => set({ playing: true }));
    audio.addEventListener('pause', () => set({ playing: false }));
  }
  return audio;
}

// Your first tap anywhere: start the player silently, so songs can play by themselves after it
function unlock() {
  if (unlocked) return;
  const a = player();
  if (!a) return;
  unlocked = true;
  ['pointerdown', 'keydown', 'touchend'].forEach((e) => window.removeEventListener(e, unlock, true));
  if (state.url && state.soundOn) {
    tryPlay(); // a song was waiting for this tap
    return;
  }
  a.muted = true;
  a.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA='; // silence
  a.play().then(() => {
    if (!state.url) a.pause();
    a.muted = false;
  }, () => {
    a.muted = false;
    unlocked = false; // not counted as a tap here (rare): try again on the next one
    listenForTap();
  });
}
function listenForTap() {
  if (Platform.OS !== 'web') return;
  if (typeof window === 'undefined') return;

  ['pointerdown', 'keydown', 'touchend'].forEach((e) =>
    window.addEventListener(e, unlock, true)
  );
}
listenForTap();

// Leaving the app (another app, locked phone) stops the song; coming back to the same post doesn't restart it on its own
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') audio?.pause();
    else if (state.url && state.soundOn) tryPlay();
  });
}

function tryPlay(restart = false) {
  const a = player();
  if (!a || !state.url) return;
  const source = previewFrom(state.url, 0);
  const newSource = a.src !== source;
  if (newSource) a.src = source;
  if (newSource || restart || needsStart) {
    a.currentTime = previewStart(state.url);
    needsStart = false;
  }
  a.muted = false;
  a.play().catch(() => {
    // not allowed yet (no tap so far): it starts with the first tap (unlock)
    set({ playing: false });
  });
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
  try {
    localStorage.setItem(SOUND_KEY, on ? 'on' : 'off');
  } catch {}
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
  try {
    localStorage.setItem(SOUND_KEY, 'on');
  } catch {}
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
