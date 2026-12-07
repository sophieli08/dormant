import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

// The last answer for each remembered request (useApi's `remember` name + its deps), so a page you
// open again shows what it showed last time right away while it loads the fresh copy.
const remembered = new Map<string, unknown>();
let rememberedFor: string | undefined; // whose answers they are
supabase.auth.onAuthStateChange((_event, session) => {
  const id = session?.user.id;
  if (id !== rememberedFor) remembered.clear(); // logged out, or someone else logged in
  rememberedFor = id;
});

// Load something ahead of time (e.g. Messages while you're on Home), so the page it's for opens with it.
// Same name and deps as that page's useApi(..., remember).
export function prefetch<T>(remember: string, deps: unknown[], fn: () => Promise<T>) {
  fn()
    .then((data) => remembered.set(`${remember}:${JSON.stringify(deps)}`, data))
    .catch(() => {});
}

// Loads data for a screen: const { data, loading, error, reload } = useApi(() => getSpots(query), [query]);
// Runs again whenever something in `deps` changes, or when you call reload().
// remember: a name for what it loads (e.g. 'person'): opening it again starts from the last answer.
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = [], remember?: string) {
  const [version, setVersion] = useState(0); // bumped by reload()
  // The last answer, and which request it belongs to
  const [result, setResult] = useState<{ request: string; key: string; data?: T; error?: Error }>();

  // One id per request, e.g. '["tan"]#0'. Changes when deps change or you reload.
  const key = JSON.stringify(deps);
  const request = `${key}#${version}`;
  const memory = remember ? `${remember}:${key}` : undefined;

  useEffect(() => {
    let cancelled = false; // set when a newer request starts, so an old slow answer is ignored
    let retry: ReturnType<typeof setTimeout> | undefined;
    let whenOnline: (() => void) | undefined;
    const fail = (e: unknown) => {
      const error = e instanceof Error ? e : new Error(String(e));
      if (!cancelled) setResult((prev) => ({ request, key, data: prev?.key === key ? prev.data : undefined, error }));
    };
    const load = (again: boolean) =>
      fn()
        .then((data) => {
          if (memory) remembered.set(memory, data);
          if (!cancelled) setResult({ request, key, data });
        })
        .catch((e) => {
          if (cancelled) return;
          if (!again) return fail(e);
          // One more try. A phone coming back to the app often has no connection for a moment, so
          // the reloads it starts fail: offline, show the error and try again once it's back; online,
          // try again shortly before showing it.
          if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            fail(e);
            whenOnline = () => load(false);
            window.addEventListener('online', whenOnline, { once: true });
          } else {
            retry = setTimeout(() => load(false), 1500);
          }
        });
    load(true);
    return () => {
      cancelled = true;
      clearTimeout(retry);
      if (whenOnline) window.removeEventListener('online', whenOnline);
    };
    // `fn` is a new function on every render, so only re-run when the request id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  const current = result?.request === request; // is the answer for what we asked last?
  // A loaded answer can be null ("no session running", "no dorm"), which screens tell apart from
  // undefined (still loading): only fall back to the remembered one when there's no answer at all.
  const fresh = result?.key === key ? result.data : undefined;
  const data = fresh !== undefined ? fresh : memory && remembered.has(memory) ? (remembered.get(memory) as T) : undefined;
  return {
    data, // retain a refresh, clear a different profile or query (unless remembered)
    loading: !current,
    error: current ? result?.error : undefined,
    reload,
  };
}
