/**
 * A call between him and one other person, as the screens see it. The call lives outside any one
 * screen: the left side, the person's screen and Settings read it here, and it goes on while he
 * looks at something else.
 *
 * This file holds what is known of the call and every decision about it that needs no machine:
 * where a call stands for this window, what the clock says, who gives way when both sides speak
 * at once, what a button shows, what is said when it ends. `call.test.ts` tries them. The line
 * between the two computers, the microphone and the ring are in `calling.ts`.
 */
import { createStore } from 'zustand/vanilla'

/** A call as the hub tells it to one of its two people. `screen` is his own screen in it; "" while it rings for him. */
export interface HubCall {
  id: string
  chat: string
  from: string
  to: string
  state: 'ringing' | 'on'
  at: number
  since: number
  screen: string
}

/**
 * Where a call stands for this window:
 *   ''         no call here (none at all, or one of his that another window of his is in)
 *   'out'      he called, and it rings there
 *   'in'       it rings here
 *   'joining'  it was answered, and the two computers look for each other
 *   'on'       they found each other: he hears and is heard
 */
export type Phase = '' | 'out' | 'in' | 'joining' | 'on'

/** What one side has switched on: the microphone, hearing the other, the camera, sharing the screen. */
export interface Side {
  mic: boolean
  ear: boolean
  cam: boolean
  screen: boolean
}

export interface CallState {
  call: HubCall | null
  phase: Phase
  /** Whether the call fills the person's screen; else it is a line in the head and on the left. */
  big: boolean
  me: Side
  /** What the other said of their side; until they say it, as a call starts. */
  them: Side
  /** When the two computers found each other; the clock counts from here. */
  connectedAt: number
  /** Counts up whenever a picture (a camera, a shared screen) starts or stops: the screens put the pictures in again. */
  pictures: number
}

export const FIRST_SIDE: Side = { mic: true, ear: true, cam: false, screen: false }

export const NO_CALL: CallState = { call: null, phase: '', big: false, me: FIRST_SIDE, them: FIRST_SIDE, connectedAt: 0, pictures: 0 }

export const call = createStore<CallState>(() => NO_CALL)

/** What changes several times a second or every second, apart, so only the screens that show it draw again. */
export interface CallLive {
  now: number
  /** Whether sound comes from his microphone, and from the other's, this moment: measured, never assumed. */
  meSpeaks: boolean
  theySpeak: boolean
}

export const callLive = createStore<CallLive>(() => ({ now: 0, meSpeaks: false, theySpeak: false }))

/** The devices he chose for calls on this computer, and whether noise is taken out of his microphone. */
export interface Device {
  id: string
  name: string
}
export interface CallDevices {
  mic: Device | null
  out: Device | null
  cam: Device | null
  noise: boolean
}

export const FIRST_DEVICES: CallDevices = { mic: null, out: null, cam: null, noise: true }

const deviceOf = (found: unknown): Device | null => {
  const d = found as Device | null
  return d && typeof d === 'object' && typeof d.id === 'string' && d.id.length > 0 && typeof d.name === 'string' ? { id: d.id, name: d.name } : null
}

/** What was kept of his devices, read with care: anything that is not what was written counts as not chosen. */
export function devicesFrom(kept: string | null): CallDevices {
  try {
    const found = JSON.parse(kept ?? 'null') as Partial<CallDevices> | null
    if (!found || typeof found !== 'object') return FIRST_DEVICES
    return { mic: deviceOf(found.mic), out: deviceOf(found.out), cam: deviceOf(found.cam), noise: found.noise !== false }
  } catch {
    return FIRST_DEVICES
  }
}

/** Where a call stands for one window of one person. */
export function phaseOf(known: HubCall | null, me: string, screen: string, connected: boolean): Phase {
  if (!known || !me) return ''
  if (known.state === 'ringing') {
    if (known.to === me) return 'in'
    return known.from === me && known.screen === screen ? 'out' : ''
  }
  // On: only the window that called or answered is in it.
  if ((known.from !== me && known.to !== me) || known.screen !== screen) return ''
  return connected ? 'on' : 'joining'
}

/** Whether this window is in a call: calling, joining or on. A call that only rings here is not his yet. */
export const inIt = (phase: Phase) => phase === 'out' || phase === 'joining' || phase === 'on'

/** The other person of a call. */
export const otherOf = (known: HubCall, me: string) => (known.from === me ? known.to : known.from)

/**
 * When both computers propose something in the same moment, one gives way. The one who was called
 * gives way; the one who called does not.
 */
export const givesWay = (known: HubCall, me: string) => known.to === me

/** Whether what the hub passed on is meant for this window's call. */
export const forThisWindow = (signal: { call: string; screen: string }, known: HubCall | null, phase: Phase, screen: string) =>
  !!known && (phase === 'joining' || phase === 'on') && signal.call === known.id && signal.screen === screen

const two = (n: number) => String(n).padStart(2, '0')

/** How long the call has been on: "0:07", "12:40", "1:02:10". Nothing before the two computers found each other. */
export function clockOf(connectedAt: number, now: number): string {
  if (!connectedAt) return ''
  const s = Math.max(0, Math.floor((now - connectedAt) / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return (h ? h + ':' + two(m) : String(m)) + ':' + two(s % 60)
}

/** What stands where the clock will be: the clock, or what the call waits for. */
export const clockWord = (phase: Phase, connectedAt: number, now: number) => (phase === 'out' ? 'Calling…' : phase === 'joining' ? 'Connecting…' : phase === 'on' ? clockOf(connectedAt, now) : '')

/** The line in the head of a person's screen while a call goes on beside it: its words, and its clock. */
export const lineOf = (phase: Phase, connectedAt: number, now: number): [string, string] => (phase === 'on' ? ['In a call · ', clockOf(connectedAt, now)] : [clockWord(phase, connectedAt, now), ''])

const SLASH = ' M4 4l16 16'
const BUTTONS: Record<'mic' | 'cam' | 'ear', [string, string, string, string]> = {
  mic: ['Microphone', 'M12 15a3 3 0 003-3V6a3 3 0 00-6 0v6a3 3 0 003 3zM6 11a6 6 0 0012 0M12 17v4', 'Mute', 'Unmute'],
  cam: ['Camera', 'M4 6.5h10a1.5 1.5 0 011.5 1.5v8a1.5 1.5 0 01-1.5 1.5H4A1.5 1.5 0 012.5 16V8A1.5 1.5 0 014 6.5zM15.5 10.5l6-3v9l-6-3', 'Camera off', 'Camera on'],
  ear: ['Headset', 'M4 14v-2a8 8 0 0116 0v2M4 14h3v6H5a1 1 0 01-1-1zM20 14h-3v6h2a1 1 0 001-1z', 'Sound and microphone off', 'Sound and microphone on'],
}

/** One of the three buttons under a call as it is drawn: crossed out when off, and its tip says what a press does. */
export function buttonOf(key: 'mic' | 'cam' | 'ear', on: boolean) {
  const [label, d, tipOn, tipOff] = BUTTONS[key]
  return { label, d: d + (on ? '' : SLASH), on: on ? 'true' : 'false', tip: on ? tipOn : tipOff, say: label + (on ? ', on' : ', off') }
}

/** Headset off: he hears nothing and his microphone is off. Headset on again: both are on. */
export const headsetFlipped = (side: Side): Side => (side.ear ? { ...side, ear: false, mic: false } : { ...side, ear: true, mic: true })

/** The microphone alone. With the headset off it stays off: nobody is heard who does not hear. */
export const micFlipped = (side: Side): Side => (side.ear ? { ...side, mic: !side.mic } : side)

/** What a tile of the call says of the person on it, for somebody who cannot see it. */
export function tileLabel(name: string, side: Side, speaks: boolean): string {
  return name + (speaks && side.mic ? ', speaking' : '') + (side.mic ? '' : ', microphone off') + (side.ear ? '' : ', sound off') + (side.cam ? ', camera on' : '')
}

/** What the other said of their side, taken with care: only the four switches, only yes or no. */
export function sideFrom(said: unknown, before: Side): Side {
  if (!said || typeof said !== 'object') return before
  const s = said as Record<string, unknown>
  const one = (name: keyof Side) => (typeof s[name] === 'boolean' ? (s[name] as boolean) : before[name])
  return { mic: one('mic'), ear: one('ear'), cam: one('cam'), screen: one('screen') }
}

export const NOT_CONNECTED = 'The call could not connect. Calls work between computers on the same network for now.'

/**
 * The one line that says how a call ended, for the window it ended in; nothing when he ended it
 * himself or there is nothing to say. `phase` is where the call stood here just before.
 */
export function endedWords(why: string, by: string, me: string, name: string, phase: Phase): string {
  if (phase === '') return ''
  if (phase === 'in') return ''
  if (why === 'failed') return NOT_CONNECTED
  if (phase === 'out') return why === 'declined' ? name + ' declined.' : why === 'unanswered' ? name + ' did not answer.' : by === me ? '' : 'The call with ' + name + ' ended.'
  if (why === 'left' || why === 'lost') return by === me && why === 'left' ? '' : 'The call with ' + name + ' was cut off.'
  return by === me ? '' : name + ' ended the call.'
}

/** How loud a stretch of sound is, 0 to 1, from the samples a meter reads (bytes around 128). */
export function loudness(samples: Uint8Array): number {
  if (!samples.length) return 0
  let sum = 0
  for (const sample of samples) {
    const v = (sample - 128) / 128
    sum += v * v
  }
  return Math.sqrt(sum / samples.length)
}

/** From how loud on, somebody counts as speaking. */
export const SPEAKS_FROM = 0.035

/** How many of the meter's twelve bars are lit for a loudness. A whisper lights a bar or two; ordinary speech about half. */
export function barsFor(loud: number, bars = 12): number {
  if (loud < 0.008) return 0
  return Math.max(1, Math.min(bars, Math.round(Math.sqrt(loud / 0.5) * bars)))
}

/** Why a microphone or camera could not be used, in plain words. */
export function deviceProblem(what: 'microphone' | 'camera' | 'screen', errorName: string): string {
  if (errorName === 'NotAllowedError' || errorName === 'SecurityError') return what === 'screen' ? 'Nothing was shared.' : 'Branchy may not use the ' + what + ' on this computer.'
  if (errorName === 'NotFoundError' || errorName === 'OverconstrainedError') return what === 'screen' ? 'Nothing to share was found.' : 'No ' + what + ' was found.'
  if (errorName === 'NotReadableError' || errorName === 'AbortError') return what === 'screen' ? 'The screen cannot be shared right now.' : 'The ' + what + ' is used by another program.'
  return what === 'screen' ? 'The screen cannot be shared.' : 'The ' + what + ' cannot be used.'
}
