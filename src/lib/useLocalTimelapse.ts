import { useEffect, useState } from 'react';
import type { FrameSequence } from './timelapseMedia';
import { readFrames } from './webFrames';

export function useLocalTimelapse(id: string) {
  const [result, setResult] = useState<{ id: string; sequence?: FrameSequence }>();
  useEffect(() => {
    let active = true;
    readFrames(id).then((sequence) => {
      if (active) setResult({ id, sequence: sequence.frames.length ? sequence : undefined });
    }, () => { if (active) setResult({ id }); });
    return () => { active = false; };
  }, [id]);
  return {
    sequence: result?.id === id ? result.sequence : undefined,
    loading: result?.id !== id,
    clear: () => setResult({ id }),
  };
}
