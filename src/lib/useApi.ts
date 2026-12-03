import { useCallback, useEffect, useState } from 'react';

// Loads data for a screen: const { data, loading, error, reload } = useApi(() => getSpots(query), [query]);
// Runs again whenever something in `deps` changes, or when you call reload().
export function useApi<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [version, setVersion] = useState(0); // bumped by reload()
  // The last answer, and which request it belongs to
  const [result, setResult] = useState<{ request: string; key: string; data?: T; error?: Error }>();

  // One id per request, e.g. '["tan"]#0'. Changes when deps change or you reload.
  const key = JSON.stringify(deps);
  const request = `${key}#${version}`;

  useEffect(() => {
    let cancelled = false; // set when a newer request starts, so an old slow answer is ignored
    fn()
      .then((data) => {
        if (!cancelled) setResult({ request, key, data });
      })
      .catch((e) => {
        const error = e instanceof Error ? e : new Error(String(e));
        if (!cancelled) setResult((prev) => ({ request, key, data: prev?.key === key ? prev.data : undefined, error }));
      });
    return () => {
      cancelled = true;
    };
    // `fn` is a new function on every render, so only re-run when the request id changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [request]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  const current = result?.request === request; // is the answer for what we asked last?
  return {
    data: result?.key === key ? result.data : undefined, // retain a refresh, clear a different profile or query
    loading: !current,
    error: current ? result?.error : undefined,
    reload,
  };
}
