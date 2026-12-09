// Songs for a session (the recap's "Add a song", like Latent), from Apple's catalog: the free
// iTunes Search API, which needs no account and allows calls from the browser.

export type Song = {
  appleId: number | null;
  title: string;
  artist: string;
  artwork: string | null;  // cover art, 100×100 (bigger: artworkAt)
  preview: string | null;  // a 30-second preview to play
  appleUrl: string | null; // the song on Apple Music
};

type ItunesTrack = {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  artworkUrl100?: string;
  previewUrl?: string;
  trackViewUrl?: string;
};

/** Up to 15 songs matching what was typed (title, artist or both). */
export async function searchSongs(query: string, signal?: AbortSignal): Promise<Song[]> {
  const term = query.trim();
  if (!term) return [];
  // No media=music: with it, Apple answers iPhones with a redirect to the Music app (musics://...)
  // instead of results, which a web page can't follow, so the search failed on every iPhone.
  const url = `https://itunes.apple.com/search?${new URLSearchParams({ term, entity: 'song', limit: '15' })}`;
  let response: Response;
  try {
    response = await fetch(url, { signal });
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Couldn’t search songs. Check your connection and try again.');
  }
  if (!response.ok) throw new Error('Couldn’t search songs. Try again.');
  const { results } = (await response.json()) as { results: ItunesTrack[] };
  return results
    .filter((r) => r.trackName && r.artistName)
    .map((r) => ({
      appleId: r.trackId ?? null,
      title: r.trackName!,
      artist: r.artistName!,
      artwork: r.artworkUrl100 ?? null,
      preview: r.previewUrl ?? null,
      appleUrl: r.trackViewUrl ?? null,
    }));
}

/** The cover at another size (Apple's image URLs end in "100x100bb.jpg"). */
export function artworkAt(song: Pick<Song, 'artwork'>, size: number) {
  return song.artwork?.replace(/\/\d+x\d+bb\.(jpg|png)$/, `/${size}x${size}bb.$1`) ?? null;
}

// Keep the part with the preview URL so every post and session uses the same one: "#t=12" starts at
// 12 s and plays on; "#t=12,27" is the part from 12 s to 27 s (as long as the timelapse), which loops.
// (A standard media fragment. Songs saved before parts had an end are just "#t=12".)
export function previewStart(url: string) {
  return Number(url.match(/#t=(\d+)(?:,\d+)?$/)?.[1] ?? 0);
}

/** Where the part ends, in seconds (null = it plays to the end of the preview). */
export function previewEnd(url: string): number | null {
  const end = url.match(/#t=\d+,(\d+)$/)?.[1];
  return end ? Number(end) : null;
}

/** The preview from `seconds`; with `length`, only that many seconds (the part that loops). */
export function previewFrom(url: string, seconds: number, length?: number) {
  const source = url.split('#')[0];
  if (length) return `${source}#t=${Math.max(0, seconds)},${Math.max(0, seconds) + Math.round(length)}`;
  return seconds > 0 ? `${source}#t=${seconds}` : source;
}
