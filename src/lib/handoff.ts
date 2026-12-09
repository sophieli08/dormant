// Moving a running timelapse between your own devices: you locked in and started recording on
// your phone, then sat down at your Mac. The Mac's timer shows what the phone is recording, live,
// with "Continue here". While it's open there, the phone uploads its photos as it goes (frameSync.ts),
// and the Mac takes them in, so tapping "Continue here":
//   1. starts the Mac's camera straight away (no gap)
//   2. the phone stops, sends its last few seconds of photos, and says how far it got
//   3. the Mac moves the photos it already has into this session, thins its own to the same pace,
//      and says it has them; the phone keeps its copy aside (taking it back is just as quick)
// If the phone doesn't answer (closed, locked, offline), the Mac carries on from what it uploaded.
// One timelapse throughout, posted by whichever device has it when the session ends.
//
// The devices talk over a private Realtime channel only you can join, "timelapse:<your id>"
// (20261204000057_timelapse_handoff.sql). Nothing goes through it but small live pictures and
// these few messages; the photos go through your own storage folder.
import type { RealtimeChannel } from '@supabase/supabase-js';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useAuth } from './auth';
import { supabase } from './supabase';
import { deleteTimelapse } from './timelapse';
import { isComputer } from './device';
import { adoptSynced, hasSynced, pullSynced, sendNew, setAside, SEND_EVERY, type SyncList } from './frameSync';
import { startPreview } from './handoffPreview';
import { isVisible, onVisibilityChange } from './visibility';
import { Platform } from 'react-native';

const LIVE_FOR = 6000;              // no picture for this long: the other device stopped recording
const ANSWER_WAIT = 12_000;         // no word from the other device for this long: carry on from what it uploaded
const WORKING_WAIT = 30_000;        // once it answered: this long between its progress messages (it sends one every few seconds)
const HEARTBEAT = 3000;
const WAIT_FOR_IMPORT = 3 * 60_000; // the other device has this long to say it has the photos

// A random id. The iOS app (Hermes) has no global crypto: Math.random there.
function randomId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

// This myBrowser(), remembered: two tabs in it share their photos (one IndexedDB)
function thisBrowser() {
  try {
    let id = localStorage.getItem('dormant.deviceId');
    if (!id) {
      id = randomId();
      localStorage.setItem('dormant.deviceId', id);
    }
    return id;
  } catch {
    return Math.random().toString(36).slice(2);
  }
}
// Read on first use, not when this file loads: in the iOS app, localStorage (storageShim.native.ts)
// is filled in from the app's storage a moment after launch, and the id has to last between launches
let browserCache = '';
function myBrowser() {
  if (!browserCache && typeof window !== 'undefined') browserCache = thisBrowser();
  return browserCache;
}
// This tab: what the devices (and tabs) address each other by
const device = typeof window === 'undefined' ? '' : randomId();

// What to call this device on the other one: "your iPhone", "your Mac"
function deviceName() {
  if (Platform.OS === 'ios') return Platform.isPad ? 'iPad' : 'iPhone';
  const ua = navigator.userAgent ?? '';
  if (/iPhone|iPod/.test(ua)) return 'iPhone';
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iPad';
  if (/Android/.test(ua)) return /Mobile/.test(ua) ? 'phone' : 'tablet';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Windows/.test(ua)) return 'PC';
  return 'other device';
}

type Base = { from: string; sessionId: string };
type Message =
  | (Base & { type: 'preview'; name: string; image: string; browser?: string })
  | (Base & { type: 'yield'; to: string })   // another tab of this browser wants to record: stop (the photos are shared)
  | (Base & { type: 'yielded'; to: string })
  | (Base & { type: 'takeover'; to: string; name: string })
  | (Base & { type: 'progress'; to: string; percent: number })
  | (Base & { type: 'synced' })              // the recording device uploaded more photos (frameSync.ts)
  | (Base & { type: 'handoff'; to: string; end: number; interval: number; fps: number })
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

// where: another tab of this myBrowser(), another browser on this computer, or your other device
export type Where = 'tab' | 'window' | 'device';
// gone: it stopped (closed, or lost its connection) after uploading some of the timelapse, which
// can carry on here
export type RemoteRecorder = { from: string; name: string; image: string; at: number; where: Where; gone?: boolean; browser?: string };

// A channel being removed stays registered until the server confirms (see typing.ts, live.ts)
const removing = new Map<string, Promise<unknown>>();

// ---------- one channel for every screen ----------
// The timer (useHandoff) and Home (useRecordingElsewhere) both listen, so they share one channel
// per account. Each device also says, with Realtime presence, which session it's recording: that
// stays true while the device is connected, even between the small live pictures, so your other
// device always knows it can take over. Coming back to the app (a phone that was locked, a laptop
// that slept) joins again straight away instead of waiting for a dead connection to time out.
// took: the browser (or app install) this one took the timelapse from when it didn't answer: it stops if it comes back
type Presence = { device: string; browser: string; name: string; sessionId: string | null; recording: boolean; took?: string | null };
const hub = {
  me: '' as string,
  users: 0,
  channel: null as RealtimeChannel | null,
  joined: false,
  listeners: new Set<(m: Message) => void>(),
  watchers: new Set<() => void>(),
  version: 0, // goes up whenever presence (or the connection) changes
  presence: { device, browser: '', name: '', sessionId: null, recording: false } as Presence,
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
      if (hub.joined) void ch.track({ ...hub.presence, browser: myBrowser(), name: deviceName() }); // again after every rejoin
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
  if (hub.joined) void hub.channel?.track({ ...hub.presence, browser: myBrowser(), name: deviceName() });
}

// Another device of yours recording this session, from presence. `version` is only there so a
// memoizing compiler sees that the answer changes when presence does.
function recorderFor(sessionId: string, version: number): { from: string; name: string; where: Where; browser?: string } | null {
  void version;
  const state = hub.channel?.presenceState<Presence>() ?? {};
  for (const metas of Object.values(state)) {
    const p = metas[metas.length - 1];
    if (p && p.device !== device && p.recording && p.sessionId === sessionId) return { from: p.device, name: p.name, where: whereIs(p.browser, p.name), browser: p.browser };
  }
  return null;
}

// Another device of yours with this session's timer open, not recording (not a tab of this
// browser: those share the photos): someone to send the photos to as they're taken
function watcherFor(sessionId: string, version: number): boolean {
  void version;
  const state = hub.channel?.presenceState<Presence>() ?? {};
  return Object.values(state).some((metas) => {
    const p = metas[metas.length - 1];
    return p && p.device !== device && !p.recording && p.sessionId === sessionId && whereIs(p.browser, p.name) !== 'tab';
  });
}

// The device that took this session's timelapse from this one while it was away, if any
function takenBy(sessionId: string, version: number): string | null {
  void version;
  const state = hub.channel?.presenceState<Presence>() ?? {};
  for (const metas of Object.values(state)) {
    const p = metas[metas.length - 1];
    if (p && p.device !== device && p.recording && p.sessionId === sessionId && p.took && (p.took === myBrowser() || p.took === device)) return p.name;
  }
  return null;
}

// Is another device (or tab) of yours connected? Only then is anyone there to see a live picture.
function anotherDeviceHere() {
  const state = hub.channel?.presenceState<Presence>() ?? {};
  return Object.keys(state).some((key) => key !== device);
}

// Another tab of this browser; another browser on this computer (the same kind of computer: two
// Macs of yours would look the same, but that's rare); or your other device
function whereIs(otherBrowser: string | undefined, name: string): Where {
  if (otherBrowser && otherBrowser === myBrowser()) return 'tab';
  if (isComputer() && name === deviceName()) return 'window';
  return 'device';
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
  onVisibilityChange(() => {
    if (!isVisible()) hiddenAt = Date.now();
    else if (hub.users > 0 && (!hub.joined || (hiddenAt && Date.now() - hiddenAt > AWAY_REJOIN))) rejoin();
  });
  // the iOS app has no 'online' event: coming back to the app (above) rejoins there
  if (Platform.OS === 'web') window.addEventListener('online', () => hub.users > 0 && rejoin());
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
  const waitingFor = useRef<{ from: string; name: string; browser?: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const handingTo = useRef<{ to: string; name: string; timer?: ReturnType<typeof setTimeout> } | null>(null);
  const yieldWaiters = useRef(new Map<string, () => void>()).current;

  function send(message: Outgoing) {
    hubSend({ ...message, from: device, sessionId } as Message);
  }

  // what this device knows your other device uploaded (so it can carry on if that one goes away)
  const [synced, setSynced] = useState<SyncList | null>(null);

  // ---------- giving it to the other device ----------
  async function handOver(to: string, name: string) {
    if (handingTo.current || !control.current.recording) return;
    handingTo.current = { to, name };
    setError(undefined);
    setNotice(undefined);
    setStatus({ text: `Moving your timelapse to your ${name}…`, percent: 0 });
    control.current.stopRecording();
    // "working on it" every few seconds, so the other device doesn't give up while a big part goes up
    let percent = 0;
    send({ type: 'progress', to, percent });
    const heartbeat = setInterval(() => send({ type: 'progress', to, percent }), HEARTBEAT);
    try {
      // usually just the last few seconds: the rest went up while your other device watched
      const result = await sendNew(sessionId, { name: deviceName(), browser: myBrowser() }, (fraction) => {
        percent = Math.floor(fraction * 100);
        setStatus({ text: `Moving your timelapse to your ${name}…`, percent });
      }).finally(() => clearInterval(heartbeat));
      const list = result?.list;
      send({ type: 'handoff', to, end: list?.end ?? 0, interval: list?.interval ?? 0, fps: list?.fps ?? 0 });
      setStatus({ text: `Your ${name} is putting it together…` });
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
  // no word in `ms`: carry on from what it uploaded (and if it answers after all, still take its last part: late)
  const late = useRef<{ from: string; name: string } | null>(null);
  function waitForAnswer(from: string, name: string, browserId: string | undefined, ms: number) {
    if (waitingFor.current) clearTimeout(waitingFor.current.timer);
    waitingFor.current = {
      from,
      name,
      browser: browserId,
      timer: setTimeout(() => {
        waitingFor.current = null;
        late.current = { from, name };
        void carryOn(name, browserId ?? from);
      }, ms),
    };
  }

  async function takeOver(from: RemoteRecorder | null) {
    if (!from || waitingFor.current) return;
    setError(undefined);
    setNotice(undefined);
    if (from.where === 'tab') return takeFromTab(from);
    // the camera first, while this is still your tap (browsers only ask for the camera from a tap)
    if (!(await control.current.startRecording())) return;
    setRemote(null);
    setStatus({ text: `Bringing over your ${from.name}’s timelapse…` });
    if (from.gone) return carryOn(from.name, from.browser ?? null);
    late.current = null;
    waitForAnswer(from.from, from.name, from.browser, ANSWER_WAIT);
    send({ type: 'takeover', to: from.from, name: deviceName() });
  }

  // Another tab of this browser: the photos are already here (shared storage), so it only has to
  // let go of the camera. Ask, wait a moment for it (a second at most), then record here.
  async function takeFromTab(from: RemoteRecorder) {
    setStatus({ text: 'Moving it to this tab…' });
    await new Promise<void>((resolve) => {
      const timer = setTimeout(done, 1500);
      function done() {
        clearTimeout(timer);
        yieldWaiters.delete(from.from);
        resolve();
      }
      yieldWaiters.set(from.from, done);
      send({ type: 'yield', to: from.from });
    });
    setRemote(null);
    const ok = await control.current.resumeRecording();
    setStatus(null);
    if (ok) setNotice('Recording in this tab now. Same timelapse.');
    else setError('Couldn’t start the camera here. Turn on Record timelapse to try again.');
  }

  function showProgress(name: string) {
    return (fraction: number) => setStatus({ text: `Bringing over your ${name}’s timelapse…`, percent: Math.floor(fraction * 100) });
  }

  // The other device answered: its last photos are up. Take in what's left, and make them this session's.
  // late: this device already carried on without it (it answered after ANSWER_WAIT): add its last part
  async function bringIn(message: Extract<Message, { type: 'handoff' }>, name: string, wasLate = false) {
    try {
      const list = await pullSynced(sessionId, showProgress(name));
      if (message.end) await adoptSynced(sessionId, list ?? { times: [], end: message.end, interval: message.interval, fps: message.fps, name });
      send({ type: 'imported', to: message.from });
      setSynced(null);
      setStatus(null);
      setNotice(`Your ${name}’s part is here. It’s one timelapse.`);
    } catch (e) {
      if (wasLate) {
        // this one is recording already: keep going; the other keeps its photos aside
        send({ type: 'imported', to: message.from });
        setStatus(null);
        return;
      }
      // the other device still has everything: it carries on, and this one stops
      send({ type: 'import_failed', to: message.from });
      control.current.stopRecording();
      await deleteTimelapse(sessionId).catch(() => {});
      setStatus(null);
      setError(`${(e as Error).message || 'Couldn’t bring it over.'} Your ${name} kept recording.`);
    }
  }

  // The other device didn't answer (closed, locked, offline): carry on from what it uploaded.
  // tookFrom: it may come back, so it's told (presence) to stop and leave the timelapse to this one.
  async function carryOn(name: string, tookFrom: string | null) {
    try {
      const list = await pullSynced(sessionId, showProgress(name));
      const count = await adoptSynced(sessionId, list);
      if (tookFrom) hubTrack({ took: tookFrom });
      setSynced(null);
      setStatus(null);
      if (count) setNotice(`Your ${name} didn’t answer, so this carries on from the photos it had sent. It’s one timelapse.`);
      else setError(`Your ${name} didn’t answer and hadn’t sent its timelapse, so this is a new one from here on.`);
    } catch (e) {
      setStatus(null);
      setError(`${(e as Error).message || 'Couldn’t bring it over.'} Recording here from now on.`);
    }
  }

  // ---------- the channel ----------
  useEffect(() => {
    function onMessage(m: Message) {
      if (m.sessionId !== sessionId) return;
      switch (m.type) {
        case 'preview':
          // two recording at once (from before this existed): leave them be. Mid-handover: not yet.
          if (!control.current.recording && !waitingFor.current && !handingTo.current) setRemote({ from: m.from, name: m.name, image: m.image, at: Date.now(), where: whereIs(m.browser, m.name) });
          return;
        case 'synced':
          // take in the new photos now, so "Continue here" has little left to do
          if (!control.current.recording && !handingTo.current) {
            pullSynced(sessionId).then((list) => list && setSynced(list), () => {});
          }
          return;
        case 'takeover':
          if (m.to === device) void handOver(m.from, m.name);
          return;
        case 'yield':
          // another tab of this browser records from here on: just let go of the camera
          if (m.to === device && control.current.recording) {
            control.current.stopRecording();
            setNotice('Recording in your other tab now. Same timelapse.');
          }
          if (m.to === device) send({ type: 'yielded', to: m.from });
          return;
        case 'yielded':
          if (m.to === device) yieldWaiters.get(m.from)?.();
          return;
        case 'progress':
          if (m.to === device && waitingFor.current?.from === m.from) {
            const { name } = waitingFor.current;
            waitForAnswer(m.from, name, waitingFor.current.browser, WORKING_WAIT); // it's working on it: keep waiting
            setStatus({ text: `Bringing over your ${name}’s timelapse…`, percent: m.percent });
          }
          return;
        case 'handoff': {
          const waiting = waitingFor.current;
          if (m.to === device && !waiting && late.current?.from === m.from && control.current.recording) {
            const { name } = late.current;
            late.current = null;
            void bringIn(m, name, true);
            return;
          }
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
          void setAside(sessionId).catch(() => {}); // the other device has all of it now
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
    hubTrack({ sessionId, recording: controls.recording, ...(controls.recording ? {} : { took: null }) });
  }, [sessionId, controls.recording]);
  useEffect(() => () => hubTrack({ sessionId: null, recording: false, took: null }), [sessionId]);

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
    return startPreview(
      sessionId,
      // nobody to see it: each picture is a Realtime message (they count against the plan)
      () => hub.joined && !handingTo.current && anotherDeviceHere(),
      (image) => send({ type: 'preview', name: deviceName(), browser: myBrowser(), image }),
    );
  }, [controls.recording, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps -- send reads refs

  // while recording here and your other device has the timer open: send it the photos as they come
  const watched = watcherFor(sessionId, presenceVersion);
  useEffect(() => {
    if (!controls.recording || !watched) return;
    let active = true;
    const name = deviceName();
    function sendNow() {
      if (!active || handingTo.current || !hub.joined) return;
      sendNew(sessionId, { name, browser: myBrowser() }).then((result) => {
        if (active && result?.sent) send({ type: 'synced' });
      }, () => {});
    }
    sendNow();
    const timer = setInterval(sendNow, SEND_EVERY);
    // leaving the app (the phone locks): the last photos go up while it still can
    const unlisten = onVisibilityChange(() => {
      if (!isVisible()) sendNow();
    });
    return () => {
      active = false;
      clearInterval(timer);
      unlisten();
    };
  }, [controls.recording, watched, sessionId]); // eslint-disable-line react-hooks/exhaustive-deps -- send reads refs

  // watching: take in what the recording device already sent, and remember that it did (it can carry
  // on here if that device goes away)
  const recorder = recorderFor(sessionId, presenceVersion);
  const recorderId = recorder?.where === 'tab' ? null : recorder?.from;
  useEffect(() => {
    if (controls.recording || !me) return;
    let active = true;
    const look = recorderId ? pullSynced(sessionId) : hasSynced(sessionId);
    look.then((list) => active && list && setSynced(list), () => {});
    return () => {
      active = false;
    };
  }, [controls.recording, recorderId, sessionId, me]);

  // it came back after this device took the timelapse over without its answer: stop, keep its photos aside
  const takenByName = controls.recording ? takenBy(sessionId, presenceVersion) : null;
  useEffect(() => {
    if (!takenByName) return;
    control.current.stopRecording();
    setAside(sessionId).catch(() => {}).then(() => {
      setNotice(`Your ${takenByName} took over this timelapse while this one was away. It has everything up to then.`);
    });
  }, [takenByName, sessionId]);

  // leaving the timer mid-handoff: stop waiting (the other device's own timeouts cover its side)
  useEffect(() => () => {
    if (waitingFor.current) clearTimeout(waitingFor.current.timer);
    if (handingTo.current?.timer) clearTimeout(handingTo.current.timer);
  }, []);

  // Who's recording: presence (always up to date), or a fresh live picture (an older app version).
  // Neither, but it had uploaded some: it stopped, and this one can carry on (gone).
  // Recording here, or mid-handover: nothing to take over.
  const fresh = remote && staleAt !== remote.at ? remote : null;
  const shown: RemoteRecorder | null = recorder
    ? { from: recorder.from, name: recorder.name, image: remote?.from === recorder.from ? remote.image : '', at: remote?.at ?? 0, where: recorder.where, browser: recorder.browser }
    : fresh ?? (synced && synced.name !== deviceName() ? { from: '', name: synced.name, image: remote?.image ?? '', at: 0, where: 'device', gone: true, browser: synced.browser } : null);
  const busy = controls.recording || !!status; // status is up whenever a handover is under way
  return { remote: busy ? null : shown, status, notice, error, takeOver: () => takeOver(shown) };
}

// ---------- one tab of this browser records at a time ----------
// Tabs share the photos (one IndexedDB), so a second tab opening the timer mustn't start the camera
// by itself: it shows "Recording in another tab" instead. The recording tab holds a lock.
const lockName = (sessionId: string) => `dormant.recording.${sessionId}`;

/** Is another tab of this browser recording this session? */
export async function recordingInAnotherTab(sessionId: string) {
  try {
    const { held } = await navigator.locks.query();
    return !!held?.some((l) => l.name === lockName(sessionId));
  } catch {
    return false;
  }
}

/** Hold the lock while this tab records. Returns the release. */
export function holdRecording(sessionId: string): () => void {
  let release: (() => void) | undefined;
  let released = false;
  try {
    void navigator.locks.request(lockName(sessionId), () => new Promise<void>((resolve) => {
      release = resolve;
      if (released) resolve();
    }));
  } catch {
    // no locks in this browser: nothing to hold
  }
  return () => {
    released = true;
    release?.();
  };
}
