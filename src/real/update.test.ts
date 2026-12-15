import { describe, expect, it } from 'vitest'
import { buttonOf, lineOf, noteOf, offers, statusOf, type ReleaseNote, type UpdateStatus } from './update'

const note: ReleaseNote = { version: 'abc123def456', made: 1765560000, size: 130000000, sha256: 'a'.repeat(64), signature: 'c2lnbmVk' }
const at = (state: UpdateStatus['state'], detail = ''): UpdateStatus => ({ state, detail, version: '111111111111' })

describe('what the window says of a new version', () => {
  it('is read strictly', () => {
    expect(statusOf({ state: 'current', detail: '', version: 'abc' })).toEqual({ state: 'current', detail: '', version: 'abc' })
    expect(statusOf({ state: 'ready', detail: 'abc123def456', version: 'abc' })?.detail).toBe('abc123def456')
    expect(statusOf({ state: 'installing', version: 'abc' })).toEqual({ state: 'installing', detail: '', version: 'abc' })
    expect(statusOf({ state: 'done', detail: '', version: 'abc' })).toBeNull()
    expect(statusOf({ state: 'current', detail: '' })).toBeNull()
    expect(statusOf(null)).toBeNull()
    expect(statusOf('current')).toBeNull()
    expect(statusOf({ state: 'failed', detail: 'x'.repeat(900), version: 'abc' })?.detail.length).toBe(400)
  })

  it('is one line under "Version"', () => {
    expect(lineOf(null)).toBe('')
    expect(lineOf(at('checking'))).toBe('Checking…')
    expect(lineOf(at('current'))).toBe('Up to date · 111111111111')
    expect(lineOf(at('fetching', 'abc123def456'))).toBe('Getting the new version…')
    expect(lineOf(at('installing', 'abc123def456'))).toBe('Putting the new version in place…')
    expect(lineOf(at('building'))).toBe('Building the new version…')
    expect(lineOf(at('ready', 'abc123def456'))).toBe('A new version is ready · abc123def456')
    expect(lineOf(at('ready', ''))).toBe('A new version is ready')
    expect(lineOf(at('failed', 'The hub did not give the new version (it answered 403).'))).toBe('The hub did not give the new version (it answered 403).')
    expect(lineOf(at('failed'))).toBe('The new version could not be taken')
    expect(lineOf(at('off', 'This copy was not installed with the Desktop icon, so it does not update itself.'))).toBe('This copy was not installed with the Desktop icon, so it does not update itself.')
  })

  it('gives the button its word', () => {
    expect(buttonOf(null)).toBe('')
    expect(buttonOf(at('off'))).toBe('')
    expect(buttonOf(at('current'))).toBe('Check for updates')
    expect(buttonOf(at('failed'))).toBe('Check for updates')
    expect(buttonOf(at('ready', 'abc123def456'))).toBe('Restart now')
    for (const busy of ['checking', 'building', 'fetching', 'installing'] as const) expect(buttonOf(at(busy))).toBe('')
  })
})

describe('a note the hub hands on', () => {
  it('is taken as it is when it is one', () => {
    expect(noteOf(note)).toEqual(note)
    expect(noteOf({ ...note, more: 'dropped' })).toEqual(note)
  })

  it('is none when a part is missing or not plain', () => {
    expect(noteOf(null)).toBeNull()
    expect(noteOf({ ...note, version: '../x' })).toBeNull()
    expect(noteOf({ ...note, version: 'ABC' })).toBeNull()
    expect(noteOf({ ...note, version: 'a'.repeat(41) })).toBeNull()
    expect(noteOf({ ...note, made: 0 })).toBeNull()
    expect(noteOf({ ...note, made: '1765560000' })).toBeNull()
    expect(noteOf({ ...note, size: 1.5 })).toBeNull()
    expect(noteOf({ ...note, sha256: 'abc' })).toBeNull()
    expect(noteOf({ ...note, signature: '' })).toBeNull()
    expect(noteOf({ ...note, signature: 'A'.repeat(401) })).toBeNull()
  })
})

describe('handing a note of the hub to the window', () => {
  it('happens for another version than the one that runs', () => {
    expect(offers(note, at('current'), '', false)).toBe(true)
  })

  it('does not happen for the version that runs, or the one that waits already', () => {
    expect(offers({ ...note, version: '111111111111' }, at('current'), '', false)).toBe(false)
    expect(offers(note, at('ready', 'abc123def456'), '', false)).toBe(false)
  })

  it('happens for a still newer one while another waits', () => {
    expect(offers(note, at('ready', '999999999999'), '', false)).toBe(true)
  })

  it('does not happen while the window works, before it said anything, or in a copy that does not update', () => {
    for (const busy of ['checking', 'building', 'fetching', 'installing'] as const) expect(offers(note, at(busy), '', true)).toBe(false)
    expect(offers(note, null, '', true)).toBe(false)
    expect(offers(note, at('off'), '', true)).toBe(false)
  })

  it('happens once by itself: a version the window did not want is not handed over every half hour', () => {
    expect(offers(note, at('current'), 'abc123def456', false)).toBe(false)
  })

  it('happens again when it did not work, or when he asks', () => {
    expect(offers(note, at('failed', 'The hub did not give the new version'), 'abc123def456', false)).toBe(true)
    expect(offers(note, at('current'), 'abc123def456', true)).toBe(true)
  })
})
