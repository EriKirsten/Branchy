import { beforeAll, beforeEach, describe, expect, it } from 'vitest'

// The window's storage, as far as it is used here.
const box = new Map<string, string>()
;(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => (box.has(k) ? box.get(k)! : null),
  setItem: (k: string, v: string) => void box.set(k, v),
  removeItem: (k: string) => void box.delete(k),
}

let d: typeof import('./drafts')
beforeAll(async () => {
  d = await import('./drafts')
})
beforeEach(() => {
  d.dropUnsent(() => true)
  d.rereadUnsent()
  box.clear()
  d.rereadUnsent()
})

describe('what he wrote and did not send', () => {
  it('stays at the place he wrote it, and only there', () => {
    d.holdUnsent('conv:a', { draft: 'half a sentence', files: [] })
    expect(d.unsent('conv:a')).toEqual({ draft: 'half a sentence' })
    expect(d.unsent('conv:b')).toBeNull()
  })

  it('keeps only what holds something, so a box gets nothing empty put back over its own beginning', () => {
    d.holdUnsent('conv:a', { draft: 'words', files: undefined, re: '' })
    expect(Object.keys(d.unsent('conv:a') ?? {})).toEqual(['draft'])
  })

  it('is forgotten when the box is empty again: sent, or taken out', () => {
    d.holdUnsent('conv:a', { draft: 'x', files: [] })
    d.holdUnsent('conv:a', { draft: '', files: [] })
    expect(d.unsent('conv:a')).toBeNull()
  })

  it('is still there after Branchy was closed: the words and the files that were given', () => {
    const file = { path: '.branchy/files/shot.png', name: 'shot.png', size: 1200 }
    d.holdUnsent('conv:a', { draft: 'look at this', files: [file] })
    d.rereadUnsent()
    expect(d.unsent('conv:a')).toEqual({ draft: 'look at this', files: [file] })
  })

  it('holds a file that was only chosen while Branchy is open, and does not write it down', () => {
    class Chosen { name = 'clip.mp4' }
    const chosen = new Chosen()
    d.holdUnsent('work:t', { draft: 'with a clip', files: [chosen] })
    expect((d.unsent('work:t') as { files: unknown[] }).files[0]).toBe(chosen)
    d.rereadUnsent()
    expect(d.unsent('work:t')).toEqual({ draft: 'with a clip' })
  })

  it('takes a file that arrives after he went elsewhere, and tells the screen that shows the place', () => {
    const heard: unknown[] = []
    const off = d.onUnsent((place, fields) => heard.push([place, fields]))
    d.holdUnsent('conv:a', { draft: 'two files', files: [{ path: 'one' }] })
    d.addUnsent('conv:a', 'files', { path: 'two' })
    off()
    expect(d.unsent('conv:a')).toEqual({ draft: 'two files', files: [{ path: 'one' }, { path: 'two' }] })
    expect(heard).toEqual([['conv:a', { files: [{ path: 'one' }, { path: 'two' }] }]])
  })

  it('goes with a conversation that is deleted', () => {
    d.holdUnsent('conv:a', { draft: 'a' })
    d.holdUnsent('conv:b', { draft: 'b' })
    d.dropUnsent((place) => place === 'conv:a')
    d.rereadUnsent()
    expect(d.unsent('conv:a')).toBeNull()
    expect(d.unsent('conv:b')).toEqual({ draft: 'b' })
  })
})
