import { describe, expect, it } from 'vitest'
import {
  FIRST_DEVICES, FIRST_SIDE, NOT_CONNECTED, barsFor, buttonOf, clockOf, clockWord, deviceProblem, devicesFrom, endedWords, forThisWindow, givesWay, headsetFlipped, inIt, lineOf, loudness, micFlipped, otherOf, phaseOf, sideFrom, tileLabel,
  type HubCall,
} from './call'

const ringing = (more: Partial<HubCall> = {}): HubCall => ({ id: 'c1', chat: 'chat', from: 'ana', to: 'ben', state: 'ringing', at: 1000, since: 0, screen: '', ...more })
const on = (screen: string): HubCall => ringing({ state: 'on', since: 2000, screen })

describe('where a call stands for one window', () => {
  it('is nothing without a call, or before he is known', () => {
    expect(phaseOf(null, 'ana', 'a1', false)).toBe('')
    expect(phaseOf(ringing(), '', 'a1', false)).toBe('')
  })

  it('rings out in the window that called, and in none of his others', () => {
    expect(phaseOf(ringing({ screen: 'a1' }), 'ana', 'a1', false)).toBe('out')
    expect(phaseOf(ringing({ screen: 'a1' }), 'ana', 'a2', false)).toBe('')
  })

  it('rings in every window of the one who is called', () => {
    expect(phaseOf(ringing(), 'ben', 'b1', false)).toBe('in')
    expect(phaseOf(ringing(), 'ben', 'b2', false)).toBe('in')
  })

  it('is joined by the window that answered, and stops in his others', () => {
    expect(phaseOf(on('b1'), 'ben', 'b1', false)).toBe('joining')
    expect(phaseOf(on('b1'), 'ben', 'b2', false)).toBe('')
  })

  it('is on once the two computers found each other', () => {
    expect(phaseOf(on('a1'), 'ana', 'a1', true)).toBe('on')
    expect(phaseOf(on('b1'), 'ben', 'b1', true)).toBe('on')
  })

  it('is nobody else\'s', () => {
    expect(phaseOf(on('a1'), 'cy', 'a1', true)).toBe('')
    expect(phaseOf(ringing({ screen: 'a1' }), 'cy', 'a1', false)).toBe('')
  })

  it('counts as his call while he calls, joins or is in it, not while it only rings here', () => {
    expect((['', 'out', 'in', 'joining', 'on'] as const).map(inIt)).toEqual([false, true, false, true, true])
  })
})

describe('the two sides of a call', () => {
  it('names the other one', () => {
    expect(otherOf(ringing(), 'ana')).toBe('ben')
    expect(otherOf(ringing(), 'ben')).toBe('ana')
  })

  it('has the one who was called give way when both propose at once', () => {
    expect(givesWay(ringing(), 'ben')).toBe(true)
    expect(givesWay(ringing(), 'ana')).toBe(false)
  })

  it('takes a signal only for its own window and its own call, once it was answered', () => {
    const known = on('b1')
    expect(forThisWindow({ call: 'c1', screen: 'b1' }, known, 'joining', 'b1')).toBe(true)
    expect(forThisWindow({ call: 'c1', screen: 'b1' }, known, 'on', 'b1')).toBe(true)
    expect(forThisWindow({ call: 'c1', screen: 'b2' }, known, 'joining', 'b1')).toBe(false)
    expect(forThisWindow({ call: 'other', screen: 'b1' }, known, 'joining', 'b1')).toBe(false)
    expect(forThisWindow({ call: 'c1', screen: 'b1' }, ringing(), 'in', 'b1')).toBe(false)
    expect(forThisWindow({ call: 'c1', screen: 'b1' }, null, '', 'b1')).toBe(false)
  })
})

describe('the clock of a call', () => {
  it('counts from when the two computers found each other', () => {
    expect(clockOf(1000, 1000)).toBe('0:00')
    expect(clockOf(1000, 8999)).toBe('0:07')
    expect(clockOf(0 + 1, 760001)).toBe('12:40')
    expect(clockOf(1, 3730001)).toBe('1:02:10')
  })

  it('says nothing before that, and never runs backwards', () => {
    expect(clockOf(0, 5000)).toBe('')
    expect(clockOf(5000, 1000)).toBe('0:00')
  })

  it('stands aside for what the call waits for', () => {
    expect(clockWord('out', 0, 5000)).toBe('Calling…')
    expect(clockWord('joining', 0, 5000)).toBe('Connecting…')
    expect(clockWord('on', 1000, 61000)).toBe('1:00')
    expect(clockWord('', 0, 5000)).toBe('')
    expect(clockWord('in', 0, 5000)).toBe('')
  })

  it('makes the line in the head of a conversation', () => {
    expect(lineOf('on', 1000, 761000)).toEqual(['In a call · ', '12:40'])
    expect(lineOf('out', 0, 1)).toEqual(['Calling…', ''])
    expect(lineOf('joining', 0, 1)).toEqual(['Connecting…', ''])
  })
})

describe('the buttons under a call', () => {
  it('are drawn as the canvas draws them: crossed out when off, the tip says what a press does', () => {
    const mic = buttonOf('mic', true)
    expect([mic.label, mic.on, mic.tip, mic.say]).toEqual(['Microphone', 'true', 'Mute', 'Microphone, on'])
    expect(mic.d.endsWith('M4 4l16 16')).toBe(false)
    const off = buttonOf('mic', false)
    expect([off.on, off.tip, off.say]).toEqual(['false', 'Unmute', 'Microphone, off'])
    expect(off.d.endsWith(' M4 4l16 16')).toBe(true)
    expect([buttonOf('cam', false).tip, buttonOf('cam', true).tip]).toEqual(['Camera on', 'Camera off'])
    expect([buttonOf('ear', true).tip, buttonOf('ear', false).tip, buttonOf('ear', true).label]).toEqual(['Sound and microphone off', 'Sound and microphone on', 'Headset'])
  })

  it('headset off: he hears nothing and is not heard; on again: both', () => {
    expect(headsetFlipped(FIRST_SIDE)).toEqual({ mic: false, ear: false, cam: false, screen: false })
    expect(headsetFlipped({ mic: false, ear: false, cam: true, screen: true })).toEqual({ mic: true, ear: true, cam: true, screen: true })
    // muted, with the headset on: off takes both, on brings both back
    expect(headsetFlipped({ ...FIRST_SIDE, mic: false })).toEqual({ ...FIRST_SIDE, mic: false, ear: false })
  })

  it('the microphone alone flips, and stays off while the headset is off', () => {
    expect(micFlipped(FIRST_SIDE).mic).toBe(false)
    expect(micFlipped({ ...FIRST_SIDE, mic: false }).mic).toBe(true)
    expect(micFlipped({ ...FIRST_SIDE, mic: false, ear: false })).toEqual({ ...FIRST_SIDE, mic: false, ear: false })
  })

  it('a tile says what is switched off, and "speaking" only for somebody whose microphone is on', () => {
    expect(tileLabel('Lena', FIRST_SIDE, true)).toBe('Lena, speaking')
    expect(tileLabel('Lena', FIRST_SIDE, false)).toBe('Lena')
    expect(tileLabel('You', { mic: false, ear: false, cam: true, screen: false }, true)).toBe('You, microphone off, sound off, camera on')
  })

  it('what the other says of their side is taken with care', () => {
    expect(sideFrom({ mic: false, cam: true }, FIRST_SIDE)).toEqual({ mic: false, ear: true, cam: true, screen: false })
    expect(sideFrom({ mic: 'no', ear: 0, screen: null, more: true }, FIRST_SIDE)).toEqual(FIRST_SIDE)
    expect(sideFrom('words', FIRST_SIDE)).toEqual(FIRST_SIDE)
    expect(sideFrom(null, FIRST_SIDE)).toEqual(FIRST_SIDE)
  })
})

describe('the one line when a call ends', () => {
  it('tells the one who called that it was declined, or not answered', () => {
    expect(endedWords('declined', 'ben', 'ana', 'Ben', 'out')).toBe('Ben declined.')
    expect(endedWords('unanswered', '', 'ana', 'Ben', 'out')).toBe('Ben did not answer.')
    // nobody of his was there to hear it ring
    expect(endedWords('unanswered', 'ben', 'ana', 'Ben', 'out')).toBe('Ben did not answer.')
  })

  it('says nothing to the one who ended it, gave up, or declined', () => {
    expect(endedWords('ended', 'ana', 'ana', 'Ben', 'out')).toBe('')
    expect(endedWords('ended', 'ana', 'ana', 'Ben', 'on')).toBe('')
    expect(endedWords('declined', 'ben', 'ben', 'Ana', 'in')).toBe('')
    // it stopped ringing: the one who called gave up, or it was answered elsewhere
    expect(endedWords('ended', 'ana', 'ben', 'Ana', 'in')).toBe('')
    expect(endedWords('unanswered', '', 'ben', 'Ana', 'in')).toBe('')
  })

  it('tells the other that the call was ended', () => {
    expect(endedWords('ended', 'ben', 'ana', 'Ben', 'on')).toBe('Ben ended the call.')
    expect(endedWords('ended', 'ben', 'ana', 'Ben', 'joining')).toBe('Ben ended the call.')
  })

  it('says that the two computers did not find each other, on both sides', () => {
    expect(endedWords('failed', 'ana', 'ana', 'Ben', 'joining')).toBe(NOT_CONNECTED)
    expect(endedWords('failed', 'ana', 'ben', 'Ana', 'joining')).toBe(NOT_CONNECTED)
    expect(NOT_CONNECTED).toBe('The call could not connect. Calls work between computers on the same network for now.')
  })

  it('says that it was cut off when a window went or the line was lost', () => {
    expect(endedWords('left', 'ben', 'ana', 'Ben', 'on')).toBe('The call with Ben was cut off.')
    expect(endedWords('lost', 'ben', 'ana', 'Ben', 'on')).toBe('The call with Ben was cut off.')
    expect(endedWords('lost', '', 'ana', 'Ben', 'on')).toBe('The call with Ben was cut off.')
    expect(endedWords('left', 'ana', 'ben', 'Ana', 'out')).toBe('The call with Ana ended.')
  })

  it('says nothing in a window that was not in it', () => {
    expect(endedWords('ended', 'ben', 'ana', 'Ben', '')).toBe('')
    expect(endedWords('failed', 'ben', 'ana', 'Ben', '')).toBe('')
  })
})

describe('the devices he chose', () => {
  it('are none at first, with noise reduction on', () => {
    expect(devicesFrom(null)).toEqual(FIRST_DEVICES)
    expect(FIRST_DEVICES).toEqual({ mic: null, out: null, cam: null, noise: true })
  })

  it('are read as they were kept', () => {
    const kept = JSON.stringify({ mic: { id: 'm1', name: 'Headset (USB)' }, out: null, cam: { id: 'c1', name: 'Integrated camera' }, noise: false })
    expect(devicesFrom(kept)).toEqual({ mic: { id: 'm1', name: 'Headset (USB)' }, out: null, cam: { id: 'c1', name: 'Integrated camera' }, noise: false })
  })

  it('count as not chosen when what was kept is something else', () => {
    expect(devicesFrom('not json')).toEqual(FIRST_DEVICES)
    expect(devicesFrom('"words"')).toEqual(FIRST_DEVICES)
    expect(devicesFrom(JSON.stringify({ mic: 'm1', out: { id: '', name: 'x' }, cam: { id: 7, name: 'x' }, noise: 'yes' }))).toEqual(FIRST_DEVICES)
  })

  it('says in plain words why one cannot be used', () => {
    expect(deviceProblem('microphone', 'NotFoundError')).toBe('No microphone was found.')
    expect(deviceProblem('microphone', 'NotAllowedError')).toBe('Branchy may not use the microphone on this computer.')
    expect(deviceProblem('camera', 'NotReadableError')).toBe('The camera is used by another program.')
    expect(deviceProblem('camera', 'SomethingNew')).toBe('The camera cannot be used.')
    expect(deviceProblem('screen', 'NotAllowedError')).toBe('Nothing was shared.')
  })
})

describe('how loud a sound is', () => {
  const still = new Uint8Array(512).fill(128)
  const wave = (height: number) => Uint8Array.from({ length: 512 }, (_, i) => 128 + Math.round(Math.sin(i / 4) * height))

  it('is nothing for silence, and more for more', () => {
    expect(loudness(still)).toBe(0)
    expect(loudness(new Uint8Array(0))).toBe(0)
    expect(loudness(wave(60))).toBeGreaterThan(loudness(wave(10)))
    expect(loudness(wave(127))).toBeLessThanOrEqual(1)
  })

  it('lights no bar for silence, a bar or two for a whisper, all twelve for a shout', () => {
    expect(barsFor(loudness(still))).toBe(0)
    expect(barsFor(0.01)).toBe(2)
    expect(barsFor(0.008)).toBe(2)
    expect(barsFor(0.0079)).toBe(0)
    expect(barsFor(0.12)).toBe(6)
    expect(barsFor(0.9)).toBe(12)
  })
})
