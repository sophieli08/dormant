// Moving a running timelapse between your own devices: you locked in and started recording on
// your phone, then sat down at your Mac. The Mac's timer shows what the phone is recording, live,
// with "Continue here". Tapping it:
//   1. the Mac's camera starts recording straight away (no gap)
//   2. the phone stops, turns its photos so far into a short video (about a tenth of their size),
//      uploads it to your own folder in storage, and says where it is
//   3. the Mac decodes it back into photos ahead of its own, thins its own to the same pace, and
//      says it has them; only then does the phone delete its copy
// Now the phone shows what the Mac is recording, and can take it back the same way. One timelapse
// throughout, posted by whichever device has it when the session ends.
//
// The devices talk over a private Realtime channel only you can join, "timelapse:<your id>"
// (20261204000057_timelapse_handoff.sql). Nothing goes through it but small live pictures and
// these few messages.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { downloadHandoffClip, removeHandoffClip, uploadHandoffClip } from './api';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { deleteTimelapse } from './timelapse';
import { FRAME_HEIGHT, FRAME_WIDTH } from './timelapseMedia';
import { makeTimelapseVideo, videoSupported } from './video';
import { cameraStream } from './webCamera';
import { dropFramesUpTo, frameInfo, readFrames, settleImport, writeImportedFrames } from './webFrames';
import { flushCapture } from './webRecorder';

const PREVIEW_EVERY = 1500;
const LIVE_FOR = 6000;              // no picture for this long: the other device stopped recording
const WAIT_FOR_CLIP = 4 * 60_000;   // the other device has this long to send its part
const WAIT_FOR_IMPORT = 6 * 60_000; // and this long to say it has it
const PREVIEW_W = 150;
const PREVIEW_H = 200;
const BATCH = 30;                   // photos written to storage at a time while bringing them over

// This browser, remembered, so the two devices can tell each other apart
function thisDevice() {
  try {
    let id = localStorage.getItem('dormant.deviceId');
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem('dormant.deviceId', id);
    }
    return id;
  } catch {
    return Math.random().toString(36).slice(2);
  }
}
const device = typeof window === 'undefined' ? '' : thisDevice();

// What to call this device on the other one: "your iPhone", "your Mac"
function deviceName() {
  const ua = navigator.userAgent;
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'phone' : 'tablet';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'PC';
  return 'other device';
}

type Base = { from: string; sessionId: string };
type Message =
  | (Base & { type: 'preview'; name: string; image: string })
  | (Base & { type: 'takeover'; to: string; name: string })
  | (Base & { type: 'progress'; to: string; percent: number })
  | (Base & { type: 'handoff'; to: string; path: string | null; count: number; end: number; interval: number; fps: number })
  | (Base & { type: 'handoff_failed'; to: string })
  | (Base & { type: 'imported'; to: string })
  | (Base & { type: 'import_failed'; to: string });
// distributes over the union, so each message keeps its own fields
type Outgoing = Message extends infer M ? M extends Message ? Omit<M, 'from' | 'sessionId'> : never : never;

export type HandoffControls = {
  recording: boolean;
  startRecording: () => Promise<boolean>;  // turn this device's camera on ("Continue here")
  stopRecording: () => void;               // the other device is taking over
  resumeRecording: () => Promise<boolean>; // the other device couldn't take it after all
};

export type RemoteRecorder = { from: string; name: string; image: string; at: number };

// A channel being removed stays registered until the server confirms (see typing.ts, live.ts)
const removing = new Map<string, Promise<unknown>>();

// ---------- one channel for every screen ----------
// The timer (useHandoff) and Home (useRecordingElsewhere) both listen, so they share one channel
// per account. Each device also says, with Realtime presence, which session it's recording: that
// stays true while the device is connected, even between the small live pictures, so your other
// device always knows it can take over. Coming back to the app (a phone that was locked, a laptop
// that slept) joins again straight away instead of waiting for a dead connection to time out.
type Presence = { device: string; name: string; sessionId: string | null; recording: boolean };
const hub = {
  me: '' as string,
  users: 0,
  channel: null as RealtimeChannel | null,
  joined: false,
  listeners: new Set<(m: Message) => void>(),
  watchers: new Set<() => void>(),
  version: 0, // goes up whenever presence (or the connection) changes
  presence: { device, name: '', sessionId: null, recording: false } as Presence,
};

function hubOpen() {
  const topic = `timelapse:${hub.me}`;
  const me = hub.me;
  (removing.get(topic) ?? Promise.resolve()).then(() => {
    if (hub.me !== me || hub.users === 0 || hub.channel) return;
    const ch = supabase.channel(topic, { config: { private: true, presence: { key: device } } });
    hub.channel = ch;
    ch.on('broadcast', { event: 'handoff' }, ({ payload }: { payload: Message }) => {
      if (payload && payload.from !== device) hub.listeners.forEach((l) => l(payload));
    });
    ch.on('presence', { event: 'sync' }, notify);
    ch.subscribe((state) => {
      if (hub.channel !== ch) return;
      hub.joined = state === 'SUBSCRIBED';
      if (hub.joined) void ch.track({ ...hub.presence, name: deviceName() }); // again after every rejoin
      notify();
    });
  });
}

function notify() {
  hub.version++;
  hub.watchers.forEach((w) => w());
}

function hubClose() {
  const ch = hub.channel;
  hub.channel = null;
  hub.joined = false;
  if (!ch) return;
  const topic = ch.topic.replace(/^realtime:/, '');
  const removal = supabase.removeChannel(ch).finally(() => {
    if (removing.get(topic) === removal) removing.delete(topic);
  });
  removing.set(topic, removal);
}

function hubSend(payload: Message) {
  if (hub.joined) void hub.channel?.send({ type: 'broadcast', event: 'handoff', payload });
}

function hubTrack(next: Partial<Presence>) {
  hub.presence = { ...hub.presence, ...next };
  if (hub.joined) void hub.channel?.track({ ...hub.presence, name: deviceName() });
}

// Another device of yours recording this session, from presence. `version` is only there so a
// memoizing compiler sees that the answer changes when presence does.
function recorderFor(sessionId: string, version: number): { from: string; name: string } | null {
  void version;
  const state = hub.channel?.presenceState<Presence>() ?? {};
  for (const metas of Object.values(state)) {
    const p = metas[metas.length - 1];
    if (p && p.device !== device && p.recording && p.sessionId === sessionId) return { from: p.device, name: p.name };
  }
  return null;
}

function useHub(me: string | undefined) {
  useEffect(() => {
    if (!me || !device) return;
    if (hub.me !== me) {
      hubClose();
      hub.me = me;
    }
    hub.users++;
    if (hub.users === 1 || !hub.channel) hubOpen();
    return () => {
      hub.users--;
      if (hub.users === 0) hubClose();
    };
  }, [me]);
}

// back to the app after a while away: join again now (the old connection may have died while the
// phone was locked). Not after a quick look at another tab: a handoff could be mid-message.
const AWAY_REJOIN = 15_000;
if (typeof window !== 'undefined') {
  let hiddenAt = 0;
  const rejoin = () => {
    hubClose();
    hubOpen();
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') hiddenAt = Date.now();
    else if (hub.users > 0 && (!hub.joined || (hiddenAt && Date.now() - hiddenAt > AWAY_REJOIN))) rejoin();
  });
  window.addEventListener('online', () => hub.users > 0 && rejoin());
}

function subscribeHub(listener: () => void) {
  hub.watchers.add(listener);
  return () => {
    hub.watchers.delete(listener);
  };
}

/** The presence version: a component using it draws again whenever presence changes. */
function useHubPresence() {
  return useSyncExternalStore(subscribeHub, () => hub.version, () => 0);
}

/** Home: is your other device recording this session's timelapse? ("Recording on your Mac") */
export function useRecordingElsewhere(sessionId: string | undefined) {
  const me = useAuth().user?.id;
  useHub(me);
  const version = useHubPresence();
  return sessionId ? recorderFor(sessionId, version) : null;
}

/** On the timer: what your other device is recording (remote), and moving the timelapse between them. */
export function useHandoff(sessionId: string, controls: HandoffControls) {
  const me = useAuth().user?.id;
  const [remote, setRemote] = useState<RemoteRecorder | null>(null);
  const [status, setStatus] = useState<{ text: string; percent?: number } | null>(null);
  const [notice, setNotice] = useState<string>();
  const [error, setError] = useState<string>();
  useHub(me);
  const presenceVersion = useHubPresence();
  const control = useRef(controls);
  useEffect(() => {
    control.current = controls;
  });
  // taking over: who we're waiting on. Handing over: who's taking it.
  const waitingFor = useRef<{ from: string; name: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const handingTo = useRef<{ to: string; name: string; timer?: ReturnType<typeof setTimeout> } | null>(null);

  function send(message: Outgoing) {
    hubSend({ ...message, from: device, sessionId } as Message);
  }

  // ---------- giving it to the other device ----------
  async function handOver(to: string, name: string) {
    if (handingTo.current || !control.current.recording) return;
    handingTo.current = { to, name };
    setError(undefined);
    setNotice(undefined);
    setStatus({ text: `Moving your timelapse to your ${name}…`, percent: 0 });
    control.current.stopRecording();
    try {
      await flushCapture(sessionId);
      const info = await frameInfo(sessionId);
      if (!info) {
        send({ type: 'handoff', to, path: null, count: 0, end: 0, interval: 0, fps: 0 }); // nothing recorded yet
      } else {
        if (!videoSupported) throw new Error('This browser can’t send its timelapse over.');
        const sequence = await readFrames(sessionId);
        let lastSent = -1;
        const clip = await makeTimelapseVideo(sequence, (fraction) => {
          const percent = Math.floor(fraction * 80);
          setStatus({ text: `Moving your timelapse to your ${name}…`, percent });
          if (percent >= lastSent + 5) {
            lastSent = percent;
            send({ type: 'progress', to, percent });
          }
        });
        const path = await uploadHandoffClip(sessionId, clip);
        send({ type: 'handoff', to, path, count: sequence.frames.length, end: info.lastTime, interval: info.interval, fps: info.fps });
      }
      setStatus({ text: `Your ${name} is putting it together…`, percent: 90 });
      handingTo.current.timer = setTimeout(() => {
        // no answer: keep the photos here (they may be the only copy)
        handingTo.current = null;
        setStatus(null);
        setError(`Your ${name} didn’t confirm, so your timelapse so far is still on this device.`);
      }, WAIT_FOR_IMPORT);
    } catch (e) {
      handingTo.current = null;
      setStatus(null);
      send({ type: 'handoff_failed', to });
      setError(`${(e as Error).message || 'Couldn’t send your timelapse over.'} Kept recording here.`);
      void control.current.resumeRecording();
    }
  }

  // ---------- taking it from the other device ----------
  async function takeOver(from: RemoteRecorder | null) {
    if (!from || waitingFor.current) return;
    setError(undefined);
    setNotice(undefined);
    // the camera first, while this is still your tap (browsers only ask for the camera from a tap)
    if (!(await control.current.startRecording())) return;
    setRemote(null);
    setStatus({ text: `Bringing over your ${from.name}’s timelapse…`, percent: 0 });
    waitingFor.current = {
      from: from.from,
      name: from.name,
      timer: setTimeout(() => {
        waitingFor.current = null;
        setStatus(null);
        setError(`Your ${from.name} didn’t answer, so this is a new timelapse from here on.`);
      }, WAIT_FOR_CLIP),
    };
    send({ type: 'takeover', to: from.from, name: deviceName() });
  }

  async function bringIn(message: Extract<Message, { type: 'handoff' }>, name: string) {
    setStatus({ text: `Bringing over your ${name}’s timelapse…`, percent: 80 });
    try {
      if (message.path && message.count > 0) {
        const clip = await downloadHandoffClip(message.path);
        const { Input, BlobSource, ALL_FORMATS, CanvasSink } = await import('mediabunny');
        const input = new Input({ source: new BlobSource(clip), formats: ALL_FORMATS });
        const track = await input.getPrimaryVideoTrack();
        if (!track || !(await track.canDecode())) throw new Error('This browser can’t open that timelapse.');

        await dropFramesUpTo(sessionId, message.end);
        const start = message.end - (message.count - 1) * message.interval;
        const sink = new CanvasSink(track, { width: FRAME_WIDTH, height: FRAME_HEIGHT, fit: 'fill' });
        let batch: { time: number; blob: Blob }[] = [];
        let i = 0;
        for await (const { canvas } of sink.canvases()) {
          if (i >= message.count) break;
          batch.push({ time: start + i * message.interval, blob: await toJpeg(canvas) });
          i++;
          if (batch.length === BATCH) {
            await writeImportedFrames(sessionId, batch, message.interval, message.fps);
            batch = [];
            setStatus({ text: `Bringing over your ${name}’s timelapse…`, percent: 80 + Math.floor((i / message.count) * 19) });
          }
        }
        if (batch.length) await writeImportedFrames(sessionId, batch, message.interval, message.fps);
        if (i === 0) throw new Error('That timelapse came over empty.');
        await settleImport(sessionId, message.end, message.interval, message.fps);
        void removeHandoffClip(message.path);
      }
      send({ type: 'imported', to: message.from });
      setStatus(null);
      setNotice(`Your ${name}’s part is here. It’s one timelapse.`);
    } catch (e) {
      // the other device still has everything: it carries on, and this one stops
      send({ type: 'import_failed', to: message.from });
      if (message.path) await dropFramesUpTo(sessionId, message.end).catch(() => {});
      control.current.stopRecording();
      await deleteTimelapse(sessionId).catch(() => {});
      setStatus(null);
      setError(`${(e as Error).message || 'Couldn’t bring it over.'} Your ${name} kept recording.`);
    }
  }

  // ---------- the channel ----------
  useEffect(() => {
    function onMessage(m: Message) {
      if (m.sessionId !== sessionId) return;
      switch (m.type) {
        case 'preview':
          // two recording at once (from before this existed): leave them be. Mid-handover: not yet.
          if (!control.current.recording && !waitingFor.current && !handingTo.current) setRemote({ from: m.from, name: m.name, image: m.image, at: Date.now() });
          return;
        case 'takeover':
          if (m.to === device) void handOver(m.from, m.name);
          return;
        case 'progress':
          if (m.to === device && waitingFor.current?.from === m.from) {
            setStatus({ text: `Bringing over your ${waitingFor.current.name}’s timelapse…`, percent: m.percent });
          }
          return;
        case 'handoff': {
          const waiting = waitingFor.current;
          if (m.to !== device || waiting?.from !== m.from) return;
          clearTimeout(waiting.timer);
          waitingFor.current = null;
          void bringIn(m, waiting.name);
          return;
        }
        case 'handoff_failed': {
          const waiting = waitingFor.current;
          if (m.to !== device || waiting?.from !== m.from) return;
          clearTimeout(waiting.timer);
          waitingFor.current = null;
          control.current.stopRecording();
          void deleteTimelapse(sessionId).catch(() => {});
          setStatus(null);
          setError(`Your ${waiting.name} couldn’t send its timelapse, so it kept recording.`);
          return;
        }
        case 'imported': {
          const giving = handingTo.current;
          if (m.to !== device || giving?.to !== m.from) return;
          clearTimeout(giving.timer);
          handingTo.current = null;
          void deleteTimelapse(sessionId).catch(() => {}); // the other device has all of it now
          setStatus(null);
          setNotice(`Your ${giving.name} is recording now. Your timelapse so far went with it. You can take it back here any time.`);
          return;
        }
        case 'import_failed': {
          const giving = handingTo.current;
          if (m.to !== device || giving?.to !== m.from) return;
          clearTimeout(giving.timer);
          handingTo.current = null;
          setStatus(null);
          setError(`Your ${giving.name} couldn’t take it, so this device carries on.`);
          void control.current.resumeRecording();
          return;
        }
      }
    }
    hub.listeners.add(onMessage);
    return () => {
      hub.listeners.delete(onMessage);
    };
  }, [sessionId]); // eslint-disable-line react-hooks/exhaustive-deps -- handlers read refs

  // tell your other devices whether this one is recording this session
  useEffect(() => {
    hubTrack({ sessionId, recording: controls.recording });
  }, [sessionId, controls.recording]);
  useEffect(() => () => hubTrack({ sessionId: null, recording: false }), [sessionId]);

  // the other device stopped sending pictures: draw again when its last one goes stale (presence
  // may still say it's recording: then its last picture stays up)
  const [staleAt, setStaleAt] = useState<number>(); // the picture (by its time) that went stale
  const remoteAt = remote?.at;
  useEffect(() => {
    if (!remoteAt) return;
    const timer = setTimeout(() => setStaleAt(remoteAt), LIVE_FOR);
    return () => clearTimeout(timer);
  }, [remoteAt]);

  // while recording here: a small live picture for your other devices
  useEffect(() => {
    if (!controls.recording) return;
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    const canvas = document.createElement('canvas');
    canvas.width = PREVIEW_W;
    canvas.height = PREVIEW_H;
    const ctx = canvas.getContext('2d', { alpha: false })!;
    const timer = setInterval(() => {
      const stream = cameraStream();
      if (!stream || !hub.joined || document.visibilityState !== 'visible' || handingTo.current) return;
      if (video.srcObject !== stream) {
        video.srcObject = stream;
        video.play().catch(() => {});
      }
      if (video.readyState < 2 || !video.videoWidth) return;
      // like the recording (webRecorder.ts): mirrored, a sideways camera whole with black bars
      const wide = video.videoWidth > video.videoHeight;
      const scale = (wide ? Math.min : Math.max)(PREVIEW_W / video.videoWidth, PREVIEW_H / video.videoHeight);
      const w = video.videoWidth * scale;
      const h = video.videoHeight * scale;
      ctx.setTransform(-1, 0, 0, 1, PREVIEW_W, 0);
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, PREVIEW_W, PREVIEW_H);
      ctx.drawImage(video, (PREVIEW_W - w) / 2, (PREVIEW_H - h) / 2, w, h);
      send({ type: 'preview', name: deviceName(), image: canvas.toDataURL('image/jpeg', 0.6) });
    }, PREVIEW_EVERY);
    return () => {
      clearInterval(timer);
      video.srcObject = null;
    };
  }, [controls.recording]); // eslint-disable-line react-hooks/exhaustive-deps -- send reads refs

  // leaving the timer mid-handoff: stop waiting (the other device's own timeouts cover its side)
  useEffect(() => () => {
    if (waitingFor.current) clearTimeout(waitingFor.current.timer);
    if (handingTo.current?.timer) clearTimeout(handingTo.current.timer);
  }, []);

  // Who's recording: presence (always up to date), or a fresh live picture (an older app version).
  // Recording here, or mid-handover: nothing to take over.
  const recorder = recorderFor(sessionId, presenceVersion);
  const fresh = remote && staleAt !== remote.at ? remote : null;
  const shown: RemoteRecorder | null = recorder
    ? { from: recorder.from, name: recorder.name, image: remote?.from === recorder.from ? remote.image : '', at: remote?.at ?? 0 }
    : fresh;
  const busy = controls.recording || !!status; // status is up whenever a handover is under way
  return { remote: busy ? null : shown, status, notice, error, takeOver: () => takeOver(shown) };
}

function toJpeg(canvas: HTMLCanvasElement | OffscreenCanvas): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Couldn’t save a photo.'))), 'image/jpeg', 0.85);
  });
}
