// How long a song's preview is, in seconds (0 until it's known). The website reads it from an
// <audio> element; songLength.native.ts is the iOS app's (expo-audio).
import { useEffect, useState } from 'react';
import { previewFrom } from './songs';

export function useSongLength(url: string) {
  const source = previewFrom(url, 0);
  const [result, setResult] = useState<{ source: string; length: number; error: boolean }>();
  useEffect(() => {
    if (typeof Audio === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const length = audio.duration;
      if (Number.isFinite(length) && length > 0) setResult({ source, length, error: false });
    };
    audio.onerror = () => setResult({ source, length: 0, error: true });
    audio.src = source;
    return () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
      audio.removeAttribute('src');
      audio.load();
    };
  }, [source]);
  const current = result?.source === source ? result : undefined;
  return { length: current?.length ?? 0, error: current?.error ?? false };
}
