import { useEffect, useState } from 'react';
import { forPlayback, type FrameSequence, type TimelapseMedia } from './timelapseMedia';
import { getSharedTimelapse } from './api';
import { readFrames } from './webFrames';

export function useLocalTimelapse(id: string) {
  const [result, setResult] = useState<{ id: string; sequence?: FrameSequence }>();
  useEffect(() => {
    let active = true;
    readFrames(id).then((sequence) => {
      // shortened once here, so playing, posting and saving all use the same (shorter) video
      if (active) setResult({ id, sequence: sequence.frames.length ? forPlayback(sequence) : undefined });
    }, () => { if (active) setResult({ id }); });
    return () => { active = false; };
  }, [id]);
  return {
    sequence: result?.id === id ? result.sequence : undefined,
    loading: result?.id !== id,
    clear: () => setResult({ id }),
  };
}

/** A session's timelapse to show: the photos in this browser, or once those are gone (posted ones are
 *  deleted from the phone to free space: freeUpPostedTimelapses in api.ts), the posted video. */
export function useTimelapse(id: string, posted: boolean) {
  const local = useLocalTimelapse(id);
  const [remote, setRemote] = useState<{ id: string; media?: TimelapseMedia }>();
  const needRemote = posted && !local.loading && !local.sequence;
  useEffect(() => {
    if (!needRemote) return;
    let active = true;
    getSharedTimelapse(id).then(
      (media) => { if (active) setRemote({ id, media }); },
      () => { if (active) setRemote({ id }); },
    );
    return () => { active = false; };
  }, [id, needRemote]);
  const fromServer = needRemote && remote?.id === id ? remote.media : undefined;
  return {
    sequence: local.sequence,           // photos here (needed to post or make a video from scratch)
    media: local.sequence ?? fromServer, // what to play
    loading: local.loading || (needRemote && remote?.id !== id),
    clear: () => { local.clear(); setRemote({ id }); },
  };
}
