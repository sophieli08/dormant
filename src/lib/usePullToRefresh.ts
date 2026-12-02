import { useState } from 'react';

type Loader = { reload: () => void; loading: boolean };

// Pull down to reload a screen. Pass the screen's useApi results:
//   const refresh = usePullToRefresh([stats, spots]);
//   <Screen onRefresh={refresh.onRefresh} refreshing={refresh.refreshing}>
// The spinner stays until every one of them has finished loading.
export function usePullToRefresh(loaders: Loader[]) {
  const [pulled, setPulled] = useState(false);
  const busy = loaders.some((l) => l.loading);

  // everything finished: hide the spinner (updating state while drawing is fine when it's guarded like this)
  if (pulled && !busy) setPulled(false);

  return {
    refreshing: pulled && busy,
    onRefresh: () => {
      setPulled(true); // the reloads below start in the same update, so `busy` is already true next time
      loaders.forEach((l) => l.reload());
    },
  };
}
