// GIFs for messages, from GIPHY (https://developers.giphy.com). Tenor's API shut down in June 2026.
//
// Needs EXPO_PUBLIC_GIPHY_API_KEY in .env (and in Vercel's environment variables for the live site).
// Without it the GIF button says GIFs aren't set up, and everything else in messages still works.
// GIPHY's rules: show "Powered by GIPHY" where people search (the GIF sheet does).

import type { Gif } from '@/types';

const KEY = process.env.EXPO_PUBLIC_GIPHY_API_KEY;
export const gifsEnabled = !!KEY;

type GiphyImage = { url: string; width: string; height: string };
type GiphyGif = { id: string; title: string; images: { fixed_width: GiphyImage } };

/** Trending GIFs, or ones matching `query`. Rated PG-13 at most. */
export async function findGifs(query: string, signal?: AbortSignal): Promise<Gif[]> {
  if (!KEY) throw new Error('GIFs aren’t set up yet');
  const q = query.trim();
  const params = new URLSearchParams({ api_key: KEY, limit: '30', rating: 'pg-13', bundle: 'messaging_non_clips' });
  if (q) params.set('q', q);
  const res = await fetch(`https://api.giphy.com/v1/gifs/${q ? 'search' : 'trending'}?${params}`, { signal });
  if (!res.ok) throw new Error('Couldn’t load GIFs. Try again.');
  const { data } = (await res.json()) as { data: GiphyGif[] };
  return data
    .map((g) => ({
      url: g.images.fixed_width.url,
      width: Number(g.images.fixed_width.width),
      height: Number(g.images.fixed_width.height),
      title: g.title,
    }))
    .filter((g) => /^https:\/\/media[0-9]*\.giphy\.com\//.test(g.url) && g.width > 0 && g.height > 0);
}
