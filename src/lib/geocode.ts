import type { LatLng } from '@/lib/spots';

// The school a spot is at: its city, and the middle of campus. A street address is looked for in
// that city and around it, not in every city with a Chestnut Street.
export type Around = { city: string; latitude: number; longitude: number };

// About 15 miles each way from the middle of campus: west, north, east, south
const viewbox = (a: Around) => [a.longitude - 0.25, a.latitude + 0.2, a.longitude + 0.25, a.latitude - 0.2].map((n) => n.toFixed(2)).join(',');

// Where an address is on the map, from OpenStreetMap's free search (Nominatim: no key, light use
// only, which reviewing spots is). null = not found. "3606 Chestnut Street" is read as being in
// the school's city unless it names somewhere ("…, Atlanta, GA", a ZIP code).
export async function findAddress(address: string, around: Around, signal?: AbortSignal): Promise<LatLng | null> {
  const cityName = around.city.split(',')[0].trim();
  const namesPlace = new RegExp(`${cityName}|,\\s*[a-z]{2}\\b|\\b\\d{5}\\b`, 'i').test(address);
  const q = namesPlace ? address : `${address}, ${around.city}`;
  const url = `https://nominatim.openstreetmap.org/search?${new URLSearchParams({
    q, format: 'jsonv2', limit: '1', countrycodes: 'us', viewbox: viewbox(around), bounded: '1',
  })}`;
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Couldn’t look up the address. Try again in a moment.');
  const [hit] = (await res.json()) as { lat: string; lon: string }[];
  return hit ? { latitude: Number(hit.lat), longitude: Number(hit.lon) } : null;
}
