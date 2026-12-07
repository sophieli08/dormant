import { ComponentProps, ComponentType, lazy, ReactNode, Suspense, useEffect, useState } from 'react';
import type { AvatarCropSheet as AvatarCropSheetType } from '@/components/AvatarCropSheet';
import type { GifSheet as GifSheetType } from '@/components/messages/GifSheet';
import type { CalendarSheet as CalendarSheetType } from '@/components/plans/CalendarSheet';
import type { NewPlanSheet as NewPlanSheetType } from '@/components/plans/NewPlanSheet';

// Sheets that open from a tap (new plan, crop a photo, GIFs, add to calendar), with their code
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

const newPlan = loader(() => import('@/components/plans/NewPlanSheet'), 'NewPlanSheet');
export function NewPlanSheet(props: ComponentProps<typeof NewPlanSheetType>) {
  usePreload(newPlan.preload);
  return <OnceOpened visible={props.visible}><newPlan.Lazy {...props} /></OnceOpened>;
}

const calendar = loader(() => import('@/components/plans/CalendarSheet'), 'CalendarSheet');
export function CalendarSheet(props: ComponentProps<typeof CalendarSheetType>) {
  usePreload(calendar.preload);
  return <OnceOpened visible={props.visible}><calendar.Lazy {...props} /></OnceOpened>;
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
