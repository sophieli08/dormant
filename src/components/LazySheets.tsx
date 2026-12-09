import { ComponentProps, ComponentType, lazy, ReactNode, Suspense, useEffect, useState } from 'react';
import type { AvatarCropSheet as AvatarCropSheetType } from '@/components/AvatarCropSheet';
import type { GifSheet as GifSheetType } from '@/components/messages/GifSheet';

// Sheets that open from a tap (crop a photo, GIFs), with their code
// loaded separately instead of in the code every page needs before it shows: it's fetched a couple
// of seconds after a page that has one opens, or when it's first opened, whichever comes first.
// Use these like the sheets themselves.

function loader<M, K extends keyof M>(load: () => Promise<M>, name: K) {
  let pending: Promise<{ default: M[K] }> | undefined;
  const preload = () => (pending ??= load().then((m) => ({ default: m[name] })));
  return { Lazy: lazy(preload as () => Promise<{ default: ComponentType<any> }>) as unknown as M[K], preload };
}

// Fetch the sheet's code once the page has settled, so the first tap opens it straight away
function usePreload(preload: () => unknown) {
  useEffect(() => {
    const timer = setTimeout(() => void preload(), 2000);
    return () => clearTimeout(timer);
  }, [preload]);
}

// Not drawn at all until it's first opened (so its code isn't needed before); then it stays, so
// it can play its closing animation.
function OnceOpened({ visible, children }: { visible: boolean; children: ReactNode }) {
  const [opened, setOpened] = useState(visible);
  if (visible && !opened) setOpened(true);
  return opened ? <Suspense fallback={null}>{children}</Suspense> : null;
}

const gifs = loader(() => import('@/components/messages/GifSheet'), 'GifSheet');
export function GifSheet(props: ComponentProps<typeof GifSheetType>) {
  usePreload(gifs.preload);
  return <OnceOpened visible={props.visible}><gifs.Lazy {...props} /></OnceOpened>;
}

// Shown only while there's a photo to crop (the page draws it then), so no `visible`
const crop = loader(() => import('@/components/AvatarCropSheet'), 'AvatarCropSheet');
export function AvatarCropSheet(props: ComponentProps<typeof AvatarCropSheetType>) {
  return <Suspense fallback={null}><crop.Lazy {...props} /></Suspense>;
}
export const preloadAvatarCrop = crop.preload;
