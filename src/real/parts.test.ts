import { describe, expect, it } from 'vitest'
import { localPath } from './links'
import type { Item, Step } from './node'
import { changesOf, didOf, partsOf, relOf } from './parts'

const step = (id: string, said?: number, time?: number): Step => ({ id, face: 'run', word: 'Running…', text: id, file: '', added: 0, removed: 0, lines: [], output: '', done: true, said, time })
const turn = (text: string, steps: Step[], cuts?: number[], endedAt = 10_000): Item => ({ id: 't', seq: 1, kind: 'turn', at: 1_000, text, files: [], model: 'M', state: 'done', endedAt, steps, cuts, error: '', tool: '', command: '', answer: '' })

describe('a turn cut into the messages the agent sent', () => {
  it('keeps a turn of before as one message with all its steps', () => {
    const parts = partsOf(turn('First.\n\nSecond.', [step('a'), step('b')]))
    expect(parts).toHaveLength(1)
    expect(parts[0].steps.map((x) => x.step.id)).toEqual(['a', 'b'])
    expect(parts[0].text).toBe('First.\n\nSecond.')
    expect(parts[0].ms).toBe(9_000)
  })

  it('puts every step before the message that followed it', () => {
    const text = 'I look first.\n\nFound it.\n\nDone.'
    const second = text.indexOf('Found')
    const third = text.indexOf('Done')
    const parts = partsOf(turn(text, [step('a', second, 2_000), step('b', second, 3_000), step('c', third, 6_000)], [second, third]))
    expect(parts.map((p) => p.text)).toEqual(['I look first.', 'Found it.', 'Done.'])
    expect(parts.map((p) => p.steps.map((x) => x.step.id))).toEqual([[], ['a', 'b'], ['c']])
    expect(parts.map((p) => p.steps.map((x) => x.k))).toEqual([[], [0, 1], [2]])
    // the steps of the second message ran until those of the third began; those of the third until the turn ended
    expect(parts.map((p) => p.ms)).toEqual([null, 4_000, 4_000])
  })

  it('knows when each message began, as far as the node kept it', () => {
    const text = 'I look first.\n\nFound it.'
    const second = text.indexOf('Found')
    const made = { ...turn(text, [step('a', second, 2_000)], [second]), says: [{ from: 0, at: 1_200 }, { from: second, at: 5_000 }] }
    expect(partsOf(made).map((p) => p.at)).toEqual([1_200, 5_000])
    expect(partsOf(turn(text, [step('a', second, 2_000)], [second])).map((p) => p.at)).toEqual([null, null])
  })

  it('cuts two messages that follow each other without a step between', () => {
    const text = 'A note.\n\nThe answer.'
    const parts = partsOf(turn(text, [step('a', 0, 2_000)], [text.indexOf('The')]))
    expect(parts.map((p) => p.text)).toEqual(['A note.', 'The answer.'])
    expect(parts.map((p) => p.steps.length)).toEqual([1, 0])
  })

  it('keeps the steps nothing was said after as a last part without text', () => {
    const text = 'I start.\n\n'
    const parts = partsOf(turn(text, [step('a', text.length, 2_000), step('b', text.length, 3_000)], [], 0))
    expect(parts.map((p) => p.text)).toEqual(['I start.', ''])
    expect(parts[1].steps.map((x) => x.step.id)).toEqual(['a', 'b'])
    // it still runs: how long is not known yet
    expect(parts[1].ms).toBeNull()
  })

  it('gives a turn without text its steps', () => {
    const parts = partsOf(turn('', [step('a', 0, 2_000)]))
    expect(parts).toHaveLength(1)
    expect(parts[0].text).toBe('')
  })
})

describe('a link in an answer that names a file on this computer', () => {
  it('knows a path', () => {
    expect(localPath('/home/me/out/zombie.glb')).toBe('/home/me/out/zombie.glb')
    expect(localPath('out/preview.png')).toBe('out/preview.png')
    expect(localPath('notes.md')).toBe('notes.md')
    expect(localPath('file:///home/me/a%20b.png')).toBe('/home/me/a b.png')
    expect(localPath('src/app.ts:42')).toBe('src/app.ts')
    expect(localPath('src/app.ts#L12-L20')).toBe('src/app.ts')
    expect(localPath('~/Branchy/x/readme.txt "the readme"')).toBe('~/Branchy/x/readme.txt')
  })

  it('leaves the web and what is no path alone', () => {
    expect(localPath('https://example.com/a.png')).toBe('')
    expect(localPath('mailto:someone@example.com')).toBe('')
    expect(localPath('javascript:alert(1)')).toBe('')
    expect(localPath('//example.com/a.png')).toBe('')
    expect(localPath('#top')).toBe('')
    expect(localPath('arg')).toBe('')
  })
})

describe('what the agent did before a message, as one line', () => {
  const did = (word: string, text: string): Step => ({ ...step(text), word, text })

  it('names each kind once, in the order they came, with its number', () => {
    expect(didOf([did('Reading…', 'a.md'), did('Reading…', 'b.md'), did('Searching…', 'x'), did('Running…', 'ls')])).toBe('Read 2 files, searched, ran a command')
    expect(didOf([did('Testing…', 'npm test')])).toBe('Ran the tests')
  })

  it('counts a file once however often it was touched', () => {
    expect(didOf([did('Editing…', 'a.ts'), did('Editing…', 'a.ts'), did('Editing…', 'a.ts')])).toBe('Edited a file')
  })

  it('names three kinds and counts the rest', () => {
    expect(didOf([did('Reading…', 'a'), did('Searching…', 'b'), did('Editing…', 'c'), did('Running…', 'd'), did('Running…', 'e'), did('Testing…', 'f')])).toBe('Read a file, searched, edited a file and 3 more')
  })

  it('names thinking only when nothing else was done, and a kind it does not know as a command', () => {
    expect(didOf([did('Thinking…', '')])).toBe('Thought')
    expect(didOf([did('Thinking…', ''), did('Reading…', 'a')])).toBe('Read a file')
    expect(didOf([did('Something…', 'x')])).toBe('Ran a command')
    expect(didOf([])).toBe('')
  })
})

describe('the files some steps changed', () => {
  const edit = (file: string, lines: string[], added: number, removed: number): Step => ({ ...step(file), word: 'Editing…', text: file, file, lines, added, removed })

  it('says a path as it lies inside the folder the agent works in', () => {
    expect(relOf('~/Branchy/zombie', '/home/someone/Branchy/zombie/scripts/render.py')).toBe('scripts/render.py')
    expect(relOf('/srv/work', '/srv/work/a.md')).toBe('a.md')
    expect(relOf('~', '/home/someone/notes.md')).toBe('notes.md')
    // a file outside the folder keeps its whole path, and one of a folder that only begins alike is outside
    expect(relOf('~/Branchy/zombie', '/tmp/out.txt')).toBe('/tmp/out.txt')
    expect(relOf('~/Branchy/zombie', '/home/someone/Branchy/zombie-two/a.py')).toBe('/home/someone/Branchy/zombie-two/a.py')
    expect(relOf('~/Branchy/zombie', 'already/relative.py')).toBe('already/relative.py')
  })

  it('names each file once, in the order it was first touched, with both of its changes', () => {
    const steps = [step('ls'), edit('/w/a.py', ['+one', '+two'], 2, 0), edit('/w/b.py', ['-old', '+new'], 1, 1), edit('/w/a.py', [' two', '+three'], 1, 0)]
    const files = changesOf(steps, '/w')
    expect(files.map((f) => f.rel)).toEqual(['a.py', 'b.py'])
    expect(files[0]).toMatchObject({ path: '/w/a.py', added: 3, removed: 0, lines: ['+one', '+two', ' …', ' two', '+three'] })
    expect(files[1]).toMatchObject({ added: 1, removed: 1 })
    expect(changesOf([step('ls')], '/w')).toEqual([])
  })
})
