import type { LatLng } from '@/lib/spots';

// Philadelphia and around: a street address is looked for here, not in every city with a Chestnut Street
const AROUND_PHILLY = '-75.30,40.14,-74.95,39.86'; // west, north, east, south

// Where an address is on the map, from OpenStreetMap's free search (Nominatim: no key, light use
// only, which reviewing spots is). null = not found. "3606 Chestnut Street" is read as being in
// Philadelphia unless it names somewhere.
export async function findAddress(address: string, signal?: AbortSignal): Promise<LatLng | null> {
  const q = /philadelphia|,\s*pa\b|\b\d{5}\b/i.test(address) ? address : `${address}, Philadelphia, PA`;
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({
    q, format: 'jsonv2', limit: '1', countrycodes: 'us', viewbox: AROUND_PHILLY, bounded: '1',
  })}`;
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Couldn’t look up the address. Try again in a moment.');
  const [hit] = (await res.json()) as { lat: string; lon: string }[];
  return hit ? { latitude: Number(hit.lat), longitude: Number(hit.lon) } : null;
}
