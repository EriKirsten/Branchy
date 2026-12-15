/**
 * What makes a call go. The hub only connects the two people (who calls whom, the ring, the
 * answer); sound and picture go straight from one computer to the other, over a line the two
 * windows lay themselves. No third party helps them find each other: the line names no server of
 * anybody's, so it comes about between computers that reach each other directly (one network).
 *
 * What is decided about a call is in `call.ts`; here is what needs a machine: the line, the
 * microphone, the camera, a shared screen, the one element the other's sound comes out of, the
 * levels that say who speaks, and the ring. The microphone is asked for after "Call" or "Answer"
 * was pressed and never before.
 */
import { createStore } from 'zustand/vanilla'
import {
  FIRST_DEVICES, FIRST_SIDE, NOT_CONNECTED, NO_CALL, SPEAKS_FROM, barsFor, call, callLive, deviceProblem, devicesFrom, endedWords, forThisWindow, givesWay, headsetFlipped, inIt, loudness, micFlipped, otherOf, phaseOf, sideFrom,
  type CallDevices, type Device, type HubCall, type Side,
} from './call'
import { hub } from './hub'
import { hubActions, onCallWord, screenId, type CallWord } from './hubClient'
import { go, say } from './nav'
import { ring, stopRing } from './tell'

/** How long the two computers may look for each other. */
const FINDS_WITHIN = 15000

// ---- the devices he chose: they belong to this computer, so they are kept in the window's own storage ----

const KEY = 'branchy.calls'

export function callDevices(): CallDevices {
  try {
    return devicesFrom(localStorage.getItem(KEY))
  } catch {
    return FIRST_DEVICES
  }
}

export function keepCallDevices(change: Partial<CallDevices>) {
  const next = { ...callDevices(), ...change }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // It holds until the window closes.
  }
  meter.setState({ devices: next })
  if (change.out !== undefined) toSpeaker()
}

const errorName = (e: unknown) => (e && typeof e === 'object' && 'name' in e ? String((e as { name: unknown }).name) : '')
const stop = (stream: MediaStream | null) => stream?.getTracks().forEach((t) => t.stop())

/** His microphone, the one he chose; when that one is gone, the computer's own choice. */
async function microphone(): Promise<MediaStream> {
  const { mic, noise } = callDevices()
  const how = { noiseSuppression: noise, echoCancellation: true, autoGainControl: true }
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: mic ? { ...how, deviceId: { exact: mic.id } } : how })
  } catch (e) {
    if (!mic || !['OverconstrainedError', 'NotFoundError'].includes(errorName(e))) throw e
    return navigator.mediaDevices.getUserMedia({ audio: how })
  }
}

async function camera(): Promise<MediaStream> {
  const { cam } = callDevices()
  try {
    return await navigator.mediaDevices.getUserMedia({ video: cam ? { deviceId: { exact: cam.id } } : true })
  } catch (e) {
    if (!cam || !['OverconstrainedError', 'NotFoundError'].includes(errorName(e))) throw e
    return navigator.mediaDevices.getUserMedia({ video: true })
  }
}

// ---- the line between the two computers ----

interface Lines {
  sound: RTCRtpTransceiver
  cam: RTCRtpTransceiver
  screen: RTCRtpTransceiver
}

let line: RTCPeerConnection | null = null
/** The call the line is for. */
let lineFor = ''
let lines: Lines | null = null
/** On this, each side tells the other what it switched on. */
let words: RTCDataChannel | null = null
let micStream: MediaStream | null = null
let camStream: MediaStream | null = null
let screenStream: MediaStream | null = null
let theirSound: MediaStream | null = null
let theirCam: MediaStream | null = null
let theirScreen: MediaStream | null = null
/** The one element the other's sound comes out of. It belongs to the call, not to a screen. */
let speaker: HTMLAudioElement | null = null
let makingOffer = false
let ignoreOffer = false
/** What the other computer said is taken in the order it came; what this one says goes out in the order it was said. */
let taking: Promise<void> = Promise.resolve()
let sending: Promise<void> = Promise.resolve()
/** What came before the line was there. */
let early: unknown[] = []
let findTimer: ReturnType<typeof setTimeout> | undefined
/** When the hub last said something of a call here: what it said before that is old. */
let lastWord = 0
let busy = false

const myId = () => hub.getState().me?.id ?? ''
const nameOf = (id: string) => hub.getState().people.find((p) => p.id === id)?.name ?? 'Somebody'
const now = () => call.getState()

function toSpeaker() {
  const out = callDevices().out
  const el = speaker as (HTMLAudioElement & { setSinkId?: (id: string) => Promise<void> }) | null
  if (el?.setSinkId) void el.setSinkId(out ? out.id : '').catch(() => {})
}

/** Tells the other side what is switched on here. */
function tellSide() {
  if (words?.readyState === 'open') words.send(JSON.stringify(now().me))
}

/** What he switched is done to the machine, kept, and told. */
function apply(next: Side) {
  const side = { ...next, mic: next.mic && !!micStream }
  micStream?.getAudioTracks().forEach((t) => { t.enabled = side.mic })
  if (speaker) speaker.muted = !side.ear
  call.setState({ me: side })
  tellSide()
}

function openWords(pc: RTCPeerConnection) {
  const channel = pc.createDataChannel('side', { negotiated: true, id: 0 })
  words = channel
  channel.onopen = () => tellSide()
  channel.onmessage = (event) => {
    if (line !== pc || typeof event.data !== 'string' || event.data.length > 400) return
    try {
      call.setState({ them: sideFrom(JSON.parse(event.data), now().them), pictures: now().pictures + 1 })
    } catch {
      // Not what a side says.
    }
  }
}

/** The three lines are there: this side's microphone goes onto its one, and the other's sound comes out. */
function wire(pc: RTCPeerConnection, laid: boolean) {
  if (lines) return
  const [sound, cam, screen] = pc.getTransceivers()
  if (!sound || !cam || !screen) return
  lines = { sound, cam, screen }
  if (!laid) {
    for (const each of [sound, cam, screen]) each.direction = 'sendrecv'
    openWords(pc)
  }
  const track = micStream?.getAudioTracks()[0]
  if (track) void sound.sender.replaceTrack(track).catch(() => {})
  theirSound = new MediaStream([sound.receiver.track])
  theirCam = new MediaStream([cam.receiver.track])
  theirScreen = new MediaStream([screen.receiver.track])
  speaker ??= new Audio()
  speaker.autoplay = true
  speaker.muted = !now().me.ear
  speaker.srcObject = theirSound
  toSpeaker()
  void speaker.play().catch(() => {})
  listenTo('them', theirSound)
}

function send(id: string, data: unknown) {
  sending = sending.then(() => hubActions.callSignal(id, data)).catch(() => {})
}

/** What the other computer said to find this one: an offer, an answer, a way to reach it. */
function take(data: unknown) {
  const pc = line
  if (!pc) {
    if (early.length < 60) early.push(data)
    return
  }
  const id = lineFor
  const polite = !!now().call && givesWay(now().call!, myId())
  taking = taking.then(async () => {
    if (line !== pc) return
    const said = (data ?? {}) as { description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit }
    try {
      if (said.description) {
        const collides = said.description.type === 'offer' && (makingOffer || pc.signalingState !== 'stable')
        ignoreOffer = !polite && collides
        if (ignoreOffer) return
        await pc.setRemoteDescription(said.description)
        if (said.description.type === 'offer') {
          wire(pc, false)
          await pc.setLocalDescription()
          send(id, { description: pc.localDescription })
        }
      } else if (said.candidate) {
        try {
          await pc.addIceCandidate(said.candidate)
        } catch (e) {
          if (!ignoreOffer) throw e
        }
      }
    } catch {
      // Something that does not fit: when the line does not come about, the time for it runs out and says so.
    }
  })
}

/** The call was answered: this window lays its side of the line. */
function begin(known: HubCall) {
  if (line && lineFor === known.id) return
  // Only a line of an earlier call goes. What this call already has stays: the microphone the one
  // who calls was given while it rang, and what the other computer said before this side was
  // ready. (Ending "the line" here took the caller's microphone away the moment the call was
  // answered: the other one heard nothing until "Microphone" was pressed. Seen between two
  // windows on 12 December 2026.)
  if (line) endLine()
  const pc = new RTCPeerConnection({ iceServers: [] })
  line = pc
  lineFor = known.id
  taking = Promise.resolve()
  sending = Promise.resolve()
  makingOffer = false
  ignoreOffer = false
  pc.onnegotiationneeded = async () => {
    try {
      makingOffer = true
      await pc.setLocalDescription()
      if (line === pc) send(known.id, { description: pc.localDescription })
    } catch {
      // The time for finding each other decides.
    } finally {
      makingOffer = false
    }
  }
  pc.onicecandidate = (event) => {
    if (event.candidate && line === pc) send(known.id, { candidate: event.candidate })
  }
  pc.onconnectionstatechange = () => {
    if (line !== pc) return
    if (pc.connectionState === 'connected' && now().phase !== 'on') {
      clearTimeout(findTimer)
      call.setState({ phase: 'on', connectedAt: Date.now() })
      callLive.setState({ now: Date.now() })
      tellSide()
    } else if (pc.connectionState === 'failed') {
      callActions.end(now().connectedAt ? 'lost' : 'failed')
    }
  }
  call.setState({ call: known, phase: 'joining' })
  // The one who called lays the three lines (sound, camera, a shared screen); the other takes them as they come.
  if (!givesWay(known, myId())) {
    pc.addTransceiver('audio', { direction: 'sendrecv' })
    pc.addTransceiver('video', { direction: 'sendrecv' })
    pc.addTransceiver('video', { direction: 'sendrecv' })
    openWords(pc)
    wire(pc, true)
  }
  clearTimeout(findTimer)
  findTimer = setTimeout(() => {
    if (line === pc && now().phase !== 'on') callActions.end('failed')
  }, FINDS_WITHIN)
  startClock()
  const waited = early
  early = []
  for (const data of waited) take(data)
}

function endLine() {
  clearTimeout(findTimer)
  const pc = line
  line = null
  lineFor = ''
  lines = null
  words = null
  early = []
  if (pc) {
    pc.onnegotiationneeded = null
    pc.onicecandidate = null
    pc.onconnectionstatechange = null
    pc.close()
  }
  for (const stream of [micStream, camStream, screenStream]) stop(stream)
  micStream = camStream = screenStream = null
  theirSound = theirCam = theirScreen = null
  if (speaker) {
    speaker.pause()
    speaker.srcObject = null
  }
  stopLevels()
}

/** The call is over here: nothing is held of it any more. `words` is the one line said about it, if any. */
function over(said: string) {
  endLine()
  stopRing()
  stopClock()
  busy = false
  if (now() !== NO_CALL) call.setState(NO_CALL, true)
  if (said) say(said)
}

/** Asks for the microphone for a call, after "Call" or "Answer" was pressed. Without one the call goes on, and he is not heard. */
async function wantMic(id: string) {
  let got: MediaStream | null = null
  let why = ''
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError')
    got = await microphone()
  } catch (e) {
    why = deviceProblem('microphone', errorName(e))
  }
  const s = now()
  if (s.call?.id !== id || !inIt(s.phase)) {
    stop(got)
    return
  }
  if (!got) {
    call.setState({ me: { ...s.me, mic: false } })
    tellSide()
    say(why)
    return
  }
  stop(micStream)
  micStream = got
  const track = got.getAudioTracks()[0]
  if (track) track.enabled = s.me.mic
  if (lines && track) void lines.sound.sender.replaceTrack(track).catch(() => {})
  listenTo('me', got)
  tellSide()
}

// ---- who speaks, and the clock ----

let sounds: AudioContext | null = null
const ears: Partial<Record<'me' | 'them', { source: MediaStreamAudioSourceNode; level: AnalyserNode; at: number }>> = {}
let clock: ReturnType<typeof setInterval> | undefined

function listenTo(who: 'me' | 'them', stream: MediaStream) {
  try {
    sounds ??= new AudioContext()
    if (sounds.state !== 'running') void sounds.resume().catch(() => {})
    ears[who]?.source.disconnect()
    const source = sounds.createMediaStreamSource(stream)
    const level = sounds.createAnalyser()
    level.fftSize = 512
    source.connect(level)
    ears[who] = { source, level, at: 0 }
  } catch {
    // No level on this computer: nobody is shown as speaking then.
    delete ears[who]
  }
}

function stopLevels() {
  for (const who of ['me', 'them'] as const) {
    ears[who]?.source.disconnect()
    delete ears[who]
  }
}

const samples = new Uint8Array(512)
function speaks(who: 'me' | 'them', at: number): boolean {
  const ear = ears[who]
  if (!ear) return false
  ear.level.getByteTimeDomainData(samples)
  if (loudness(samples) >= SPEAKS_FROM) ear.at = at
  // A breath between two words is not silence.
  return at - ear.at < 450
}

function startClock() {
  if (clock) return
  clock = setInterval(() => {
    const at = Date.now()
    const s = now()
    const before = callLive.getState()
    const meSpeaks = s.phase === 'on' && s.me.mic && speaks('me', at)
    const theySpeak = s.phase === 'on' && s.them.mic && s.me.ear && speaks('them', at)
    const second = Math.floor(at / 1000) !== Math.floor(before.now / 1000)
    if (second || meSpeaks !== before.meSpeaks || theySpeak !== before.theySpeak) callLive.setState({ now: second ? at : before.now, meSpeaks, theySpeak })
  }, 125)
}

function stopClock() {
  clearInterval(clock)
  clock = undefined
  callLive.setState({ now: 0, meSpeaks: false, theySpeak: false })
}

// ---- what the hub says ----

function rings(known: HubCall) {
  const name = nameOf(known.from)
  ring(name, 'Calls you', () => go('person', known.chat))
}

function heard(word: CallWord) {
  const s = now()
  const me = myId()
  switch (word.type) {
    case 'call': {
      lastWord = Date.now()
      const known = word.call
      // The hub lets a person be in one call: another one means the one held here is over.
      if (s.call && s.call.id !== known.id) over('')
      const before = now()
      const phase = phaseOf(known, me, screenId, before.phase === 'on')
      if (phase === 'in') {
        if (before.phase === 'in') break
        call.setState({ ...NO_CALL, call: known, phase: 'in' }, true)
        rings(known)
      } else if (phase === 'out') {
        if (before.phase !== 'out') call.setState({ ...NO_CALL, call: known, phase: 'out', big: true }, true)
        startClock()
      } else if (phase === 'joining' || phase === 'on') {
        stopRing()
        call.setState({ call: known })
        begin(known)
      } else if (before.call) {
        // His call, in another window of his: it stops ringing here.
        over('')
      }
      break
    }
    case 'callSignal':
      if (forThisWindow(word, s.call, s.phase, screenId)) take(word.data)
      break
    case 'callEnded':
      lastWord = Date.now()
      if (s.call && s.call.id === word.call) over(endedWords(word.why, word.by, me, nameOf(otherOf(s.call, me)), s.phase))
      break
    case 'state':
      // What was asked before the last word about a call came is older than that word.
      if (word.asked <= lastWord) break
      if (word.call) heard({ type: 'call', call: word.call })
      else if (s.call) over(s.phase === 'joining' || s.phase === 'on' ? endedWords('lost', '', me, nameOf(otherOf(s.call, me)), s.phase) : '')
      break
    case 'left':
      if (s.call && inIt(s.phase)) void hubActions.callEnd(s.call.id, '', true).catch(() => {})
      over('')
      break
  }
}

let started = false
/** Starts hearing what the hub says of calls. Safe to call more than once. */
export function startCalls() {
  if (started) return
  started = true
  onCallWord(heard)
  // A window that closes or loads again ends its call at once, instead of leaving the other waiting for it.
  window.addEventListener('pagehide', () => {
    const s = now()
    if (s.call && inIt(s.phase)) void hubActions.callEnd(s.call.id, '', true).catch(() => {})
  })
}

/** The pictures of the call, for the screen that shows them: his camera, the other's, and the screen that is shared. */
export function callPictures(): Record<string, MediaStream | null> {
  const s = now()
  return {
    me: s.me.cam ? camStream : null,
    them: s.them.cam ? theirCam : null,
    screen: s.them.screen ? theirScreen : s.me.screen ? screenStream : null,
  }
}

function camOff() {
  if (!camStream) return
  stop(camStream)
  camStream = null
  if (lines) void lines.cam.sender.replaceTrack(null).catch(() => {})
  call.setState({ me: { ...now().me, cam: false }, pictures: now().pictures + 1 })
  tellSide()
}

function shareOff() {
  if (!screenStream) return
  stop(screenStream)
  screenStream = null
  if (lines) void lines.screen.sender.replaceTrack(null).catch(() => {})
  call.setState({ me: { ...now().me, screen: false }, pictures: now().pictures + 1 })
  tellSide()
}

export const callActions = {
  /** "Call": the other person of a conversation of two is rung. The microphone is asked for now. */
  async start(chat: string) {
    const s = now()
    if (busy) return
    if (s.phase === 'in' && s.call?.chat === chat) return callActions.answer()
    if (inIt(s.phase)) {
      if (s.call?.chat === chat) callActions.show()
      else say('You are in a call.')
      return
    }
    busy = true
    try {
      const made = await hubActions.callStart(chat)
      lastWord = Date.now()
      if (now().call?.id !== made.id) call.setState({ ...NO_CALL, call: made, phase: phaseOf(made, myId(), screenId, false), big: true, me: FIRST_SIDE }, true)
      if (made.state === 'on') begin(made)
      startClock()
      void wantMic(made.id)
    } catch (e) {
      say(e instanceof Error ? e.message : 'The call could not be started')
    } finally {
      busy = false
    }
  },
  /** "Answer": this window takes the call that rings here. */
  async answer() {
    const s = now()
    if (s.phase !== 'in' || !s.call || busy) return
    busy = true
    stopRing()
    try {
      const known = await hubActions.callAnswer(s.call.id)
      lastWord = Date.now()
      call.setState({ call: known, big: true })
      begin(known)
      void wantMic(known.id)
    } catch (e) {
      say(e instanceof Error ? e.message : 'The call could not be answered')
    } finally {
      busy = false
    }
  },
  decline() {
    const s = now()
    if (s.phase !== 'in' || !s.call) return
    void hubActions.callDecline(s.call.id).catch(() => {})
    over('')
  },
  /** Ends the call, or gives up one that rings. `why`: "failed" when the two computers did not find each other, "lost" when they lost each other. */
  end(why = '') {
    const s = now()
    if (!s.call || s.phase === '') return
    if (s.phase === 'in') return callActions.decline()
    const me = myId()
    void hubActions.callEnd(s.call.id, why).catch(() => {})
    over(why === 'failed' ? NOT_CONNECTED : why ? endedWords(why, '', me, nameOf(otherOf(s.call, me)), s.phase) : '')
  },
  /** The call fills the person's screen, or steps back into a line. */
  show() {
    const s = now()
    if (!s.call || !inIt(s.phase)) return
    call.setState({ big: true })
    go('person', s.call.chat, 'call')
  },
  /** He came to the person's screen through the call's line on the left. */
  shown(chat: string) {
    const s = now()
    if (s.call?.chat === chat && inIt(s.phase) && !s.big) call.setState({ big: true })
  },
  small: () => call.setState({ big: false }),
  mic() {
    const s = now()
    if (!inIt(s.phase) || !s.call) return
    // No microphone was to be had when the call began: a press tries again.
    if (!micStream) {
      if (!s.me.ear) return
      call.setState({ me: { ...s.me, mic: true } })
      void wantMic(s.call.id)
      return
    }
    apply(micFlipped(s.me))
  },
  ear() {
    const s = now()
    if (inIt(s.phase)) apply(headsetFlipped(s.me))
  },
  async cam() {
    const s = now()
    if (!inIt(s.phase) || !s.call) return
    if (camStream) return camOff()
    if (s.phase !== 'on' || !lines) return say('The camera goes on once the call is connected.')
    const id = s.call.id
    let got: MediaStream
    try {
      got = await camera()
    } catch (e) {
      return say(deviceProblem('camera', errorName(e)))
    }
    const track = got.getVideoTracks()[0]
    if (now().call?.id !== id || !lines || !track || camStream) return stop(got)
    camStream = got
    track.onended = camOff
    void lines.cam.sender.replaceTrack(track).catch(() => {})
    call.setState({ me: { ...now().me, cam: true }, pictures: now().pictures + 1 })
    tellSide()
  },
  /** "Share screen": the computer's own chooser asks what to share. Pressed again, it stops. */
  async share() {
    const s = now()
    if (!inIt(s.phase) || !s.call) return
    if (screenStream) return shareOff()
    if (s.phase !== 'on' || !lines) return say('The screen can be shared once the call is connected.')
    if (!navigator.mediaDevices?.getDisplayMedia) return say('This window cannot share the screen.')
    const id = s.call.id
    let got: MediaStream
    try {
      got = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })
    } catch (e) {
      return say(deviceProblem('screen', errorName(e)))
    }
    const track = got.getVideoTracks()[0]
    if (now().call?.id !== id || !lines || !track || screenStream) return stop(got)
    screenStream = got
    // He stopped it with the computer's own "Stop sharing".
    track.onended = shareOff
    void lines.screen.sender.replaceTrack(track).catch(() => {})
    call.setState({ me: { ...now().me, screen: true }, pictures: now().pictures + 1 })
    tellSide()
  },
  stopShare: shareOff,
}

// ---- Settings, Calls: nothing is asked of a device until a row is pressed ----

export interface MeterState {
  devices: CallDevices
  /** Whether the microphone is listened to for the meter, and how many of its twelve bars are lit. */
  listening: boolean
  bars: number
  /** What the computer has, by name: known only after a row was pressed. */
  mics: Device[]
  outs: Device[]
  cams: Device[]
}

export const meter = createStore<MeterState>(() => ({ devices: callDevices(), listening: false, bars: 0, mics: [], outs: [], cams: [] }))

let meterStream: MediaStream | null = null
let meterEar: { source: MediaStreamAudioSourceNode; level: AnalyserNode } | null = null
let meterTimer: ReturnType<typeof setInterval> | undefined

/** The devices of one kind, by name. The computer's own "default" entries are left out: "Default" stands for them. */
async function found(kind: MediaDeviceKind): Promise<Device[]> {
  const all = await navigator.mediaDevices.enumerateDevices()
  return all.filter((d) => d.kind === kind && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications' && d.label).map((d) => ({ id: d.deviceId, name: d.label }))
}

function stopMeter() {
  clearInterval(meterTimer)
  meterTimer = undefined
  meterEar?.source.disconnect()
  meterEar = null
  stop(meterStream)
  meterStream = null
  if (meter.getState().listening || meter.getState().bars) meter.setState({ listening: false, bars: 0 })
}

export const meterActions = {
  /** "Microphone" was pressed: its names are read, and the meter shows what it hears until he leaves. */
  async listen(): Promise<boolean> {
    stopMeter()
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError')
      meterStream = await microphone()
      sounds ??= new AudioContext()
      if (sounds.state !== 'running') void sounds.resume().catch(() => {})
      const source = sounds.createMediaStreamSource(meterStream)
      const level = sounds.createAnalyser()
      level.fftSize = 512
      source.connect(level)
      meterEar = { source, level }
      const heardNow = new Uint8Array(512)
      meterTimer = setInterval(() => {
        if (!meterEar) return
        meterEar.level.getByteTimeDomainData(heardNow)
        const bars = barsFor(loudness(heardNow))
        if (bars !== meter.getState().bars) meter.setState({ bars })
      }, 90)
      meter.setState({ listening: true, bars: 0, mics: await found('audioinput') })
      return true
    } catch (e) {
      stopMeter()
      say(deviceProblem('microphone', errorName(e)))
      return false
    }
  },
  stop: stopMeter,
  /** "Headset" was pressed: what sound can come out of. Their names are told only to a page that may use a microphone. */
  async outs(): Promise<boolean> {
    try {
      let list = await found('audiooutput')
      if (!list.length) {
        stop(await microphone())
        list = await found('audiooutput')
      }
      meter.setState({ outs: list })
      return true
    } catch (e) {
      say(deviceProblem('microphone', errorName(e)))
      return false
    }
  },
  /** "Camera" was pressed: it is switched on for the moment it takes to read the names. */
  async cams(): Promise<boolean> {
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotFoundError')
      stop(await camera())
      meter.setState({ cams: await found('videoinput') })
      return true
    } catch (e) {
      say(deviceProblem('camera', errorName(e)))
      return false
    }
  },
}
