import { describe, expect, it } from 'vitest'
import { blocksOf, factsOf, msgsOf, nowOf } from './conversation'
import type { Item, Step } from './node'
import { PASSED_MOST, TURNS_MOST, blocksOfPassed, itemsOf, passedOf, readPassed } from './passed'
import type { Own } from './passed'

const step = (id: string, more: Partial<Step> = {}): Step => ({ id, face: 'run', word: 'Running…', text: id, file: '', added: 0, removed: 0, lines: [], output: '', done: true, ...more })
const item = (id: string, kind: Item['kind'], more: Partial<Item> = {}): Item => ({ id, seq: 1, kind, at: 1_000, text: '', files: [], model: '', state: '', endedAt: 0, steps: [], error: '', tool: '', command: '', answer: '', ...more })
const me = (id: string, text: string, more: Partial<Item> = {}) => item(id, 'me', { text, ...more })
const turn = (id: string, more: Partial<Item> = {}) => item(id, 'turn', { model: 'Example agent', state: 'done', endedAt: 61_000, ...more })
const own = (items: Item[], more: Partial<Own> = {}): Own => ({ id: 'conv-1', model: 'Example agent', folder: '~/Branchy/film', items, ...more })
const weigh = (x: unknown) => new TextEncoder().encode(JSON.stringify(x)).length

// One turn with everything a conversation can hold that must stay on his computer.
const OUTPUT = 'total 8 SECRET-OUTPUT-OF-THE-COMMAND drwxr-xr-x'
const DIFF = ['+const key = "SECRET-LINE-OF-THE-DIFF"', '-const key = ""']
const CONTENT = 'SECRET-CONTENT-OF-THE-FILE'
const full = () => own([
  me('m1', 'What is in the folder?', { files: ['/home/ana/Branchy/film/SECRET-GIVEN-FILE.png'], reads: [{ id: 'other', title: 'SECRET-TITLE-OF-ANOTHER', model: 'Fable 5.2' }] }),
  item('a1', 'ask', { tool: 'Bash', command: 'rm SECRET-COMMAND-OF-A-GO-AHEAD', answer: 'allowed' }),
  item('n1', 'note', { text: 'SECRET-NOTE-OF-THE-NODE' }),
  item('o1', 'offer', { text: 'SECRET-JOB-OF-AN-OFFER', model: 'Opus 5.5', why: 'SECRET-WHY' }),
  item('q1', 'question', { text: 'SECRET-QUESTION', options: ['SECRET-OPTION'] }),
  turn('t1', {
    text: 'I looked.There are two files.', cuts: [9], says: [{ from: 0, at: 5_000 }, { from: 9, at: 9_000 }], error: 'SECRET-ERROR-OF-THE-TURN',
    plan: [{ text: 'SECRET-PLAN-LINE', state: 'doing' }],
    steps: [
      step('s1', { text: 'ls -la', output: OUTPUT, said: 0 }),
      step('s2', { word: 'Reading…', text: '/home/ana/Branchy/film/notes.md', file: '/home/ana/Branchy/film/notes.md', output: CONTENT, said: 9 }),
      step('s3', { word: 'Editing…', text: '/home/ana/Branchy/film/src/app.ts', file: '/home/ana/Branchy/film/src/app.ts', added: 1, removed: 1, lines: DIFF, output: CONTENT, said: 9 }),
    ],
  }),
])

describe('what passes of an agent to the other people of its task', () => {
  it('carries his words, the agent’s words and each step as its one line', () => {
    const p = passedOf([full()])
    expect(p.agents).toHaveLength(1)
    expect([p.agents[0].id, p.agents[0].model]).toEqual(['conv-1', 'Example agent'])
    const t = p.agents[0].turns[0]
    expect(t.said).toBe('What is in the folder?')
    expect(t.answer?.state).toBe('done')
    expect(t.answer?.msgs.map((m) => m.text)).toEqual(['I looked.', 'There are two files.'])
    expect(t.answer?.msgs.map((m) => m.at)).toEqual([5_000, 9_000])
    expect(t.answer?.msgs[0].steps).toEqual([{ word: 'Running…', text: 'ls -la', edit: false, added: 0, removed: 0, done: true }])
    expect(t.answer?.msgs[1].steps).toEqual([
      { word: 'Reading…', text: 'notes.md', edit: false, added: 0, removed: 0, done: true },
      { word: 'Editing…', text: 'src/app.ts', edit: true, added: 1, removed: 1, done: true },
    ])
  })

  it('carries no output of a command, no line of a diff and no content of a file', () => {
    const sent = JSON.stringify(passedOf([full()]))
    expect(sent).not.toContain('SECRET-OUTPUT-OF-THE-COMMAND')
    expect(sent).not.toContain('SECRET-LINE-OF-THE-DIFF')
    expect(sent).not.toContain('SECRET-CONTENT-OF-THE-FILE')
  })

  it('carries nothing else of the conversation either: no file he gave, go-ahead, offer, question, note, error, list of steps, folder', () => {
    const sent = JSON.stringify(passedOf([full()]))
    expect(sent).not.toContain('SECRET')
    expect(sent).not.toContain('/home/ana')
    expect(sent).not.toContain('Branchy/film')
    expect(sent).not.toContain('rm ')
  })

  it('has the fields named here and no other, whatever an item or a step holds', () => {
    const loud = full()
    for (const it of loud.items) Object.assign(it, { secret: 'SECRET-NEW-FIELD' })
    for (const it of loud.items) for (const x of it.steps) Object.assign(x, { secret: 'SECRET-NEW-FIELD', input: 'SECRET-NEW-FIELD' })
    const p = passedOf([{ ...loud, ...({ account: 'SECRET-ACCOUNT', title: 'SECRET-TITLE' } as object) }])
    expect(JSON.stringify(p)).not.toContain('SECRET')
    expect(Object.keys(p)).toEqual(['agents'])
    expect(Object.keys(p.agents[0]).sort()).toEqual(['id', 'model', 'turns'])
    expect(Object.keys(p.agents[0].turns[0]).sort()).toEqual(['answer', 'at', 'by', 'id', 'said'])
    expect(Object.keys(p.agents[0].turns[0].answer ?? {}).sort()).toEqual(['at', 'endedAt', 'model', 'msgs', 'state'])
    expect(Object.keys(p.agents[0].turns[0].answer?.msgs[0] ?? {}).sort()).toEqual(['at', 'steps', 'text'])
    expect(Object.keys(p.agents[0].turns[0].answer?.msgs[0].steps[0] ?? {}).sort()).toEqual(['added', 'done', 'edit', 'removed', 'text', 'word'])
  })

  it('names a step by one line only, however long the command is', () => {
    const p = passedOf([own([me('m', 'go'), turn('t', { text: 'Done.', steps: [step('s', { text: 'cat <<EOF\nSECRET-SECOND-LINE\nEOF', said: 0 }), step('l', { text: 'x'.repeat(900), said: 0 })] })])])
    const steps = p.agents[0].turns[0].answer?.msgs[0].steps ?? []
    expect(steps[0].text).toBe('cat <<EOF')
    expect(steps[1].text).toHaveLength(300)
    expect(steps[1].text.endsWith('…')).toBe(true)
  })

  it('leaves out what a lead writes for the node while its answer still comes', () => {
    const p = passedOf([own([me('m', 'lead it'), turn('t', { state: 'working', endedAt: 0, text: 'I hand it on.\n```branchy\ngive: Opus 5.5\nSECRET-JOB\n```' })], { leads: true })])
    expect(p.agents[0].turns[0].answer?.msgs.map((m) => m.text)).toEqual(['I hand it on.'])
    expect(p.agents[0].turns[0].answer?.state).toBe('working')
  })

  it('says which lead gave a job, and keeps a turn he started with Continue without a message', () => {
    const p = passedOf([own([me('m', 'Draw the frames', { by: 'Fable 5.2' }), turn('t1', { state: 'stopped', text: 'Began.' }), turn('t2', { text: 'Went on.' })])])
    expect(p.agents[0].turns.map((t) => [t.said, t.by, t.answer?.state])).toEqual([['Draw the frames', 'Fable 5.2', 'stopped'], [null, '', 'done']])
  })

  it('passes the newest turns of an agent, thirty at most', () => {
    const items = Array.from({ length: 40 }, (_, i) => [me('m' + i, 'message ' + i, { at: i * 10 }), turn('t' + i, { text: 'answer ' + i, at: i * 10 + 1 })]).flat()
    const turns = passedOf([own(items)]).agents[0].turns
    expect(turns).toHaveLength(TURNS_MOST)
    expect([turns[0].said, turns[TURNS_MOST - 1].said]).toEqual(['message 10', 'message 39'])
  })

  it('never weighs more than it may: the oldest turns are left out first', () => {
    const big = (name: string, from: number) => own(Array.from({ length: 8 }, (_, i) => [me(name + 'm' + i, name + ' message ' + i, { at: from + i * 10 }), turn(name + 't' + i, { text: 'é'.repeat(60_000), at: from + i * 10 + 1 })]).flat(), { id: name })
    const p = passedOf([big('a', 0), big('b', 5)])
    expect(weigh({ data: p })).toBeLessThanOrEqual(512 * 1024)
    expect(weigh(p)).toBeLessThanOrEqual(PASSED_MOST)
    const left = p.agents.map((a) => a.turns.map((t) => t.said))
    expect(left[0].length + left[1].length).toBeLessThan(16)
    expect(left[0][left[0].length - 1]).toBe('a message 7')
    expect(left[1][left[1].length - 1]).toBe('b message 7')
    expect(left.flat()).not.toContain('a message 0')
  })

  it('cuts the texts of a single turn that is too large for itself, and says so with a mark', () => {
    const p = passedOf([own([me('m', 'q'.repeat(900_000)), turn('t', { text: 'a'.repeat(900_000) })])])
    expect(weigh(p)).toBeLessThanOrEqual(PASSED_MOST)
    expect(p.agents[0].turns).toHaveLength(1)
    expect(p.agents[0].turns[0].said?.endsWith('…')).toBe(true)
    expect(p.agents[0].turns[0].answer?.msgs[0].text.endsWith('…')).toBe(true)
  })
})

describe('what arrives from another person’s Branchy', () => {
  it('is read back as it was sent', () => {
    const p = passedOf([full()])
    expect(readPassed(structuredClone(p))).toEqual(p)
  })

  it('is taken field by field: what is not named is dropped', () => {
    const sent = { agents: [{ id: 'c', model: 'Example agent', folder: 'EXTRA', turns: [{ id: 't', said: 'hello', by: '', at: 5, files: ['EXTRA'], answer: { model: 'Example agent', state: 'done', at: 6, endedAt: 9, error: 'EXTRA',
      msgs: [{ text: 'hi', at: 7, steps: [{ word: 'Running…', text: 'ls\nEXTRA', edit: false, added: 0, removed: 0, done: true, output: 'EXTRA', lines: ['EXTRA'] }] }] } }] }], more: 'EXTRA' }
    const got = readPassed(sent)
    expect(JSON.stringify(got)).not.toContain('EXTRA')
    expect(got?.agents[0].turns[0].answer?.msgs[0].steps[0].text).toBe('ls')
  })

  it('is not taken when it is something else, and a field of the wrong kind is empty', () => {
    expect(readPassed(null)).toBeNull()
    expect(readPassed('words')).toBeNull()
    expect(readPassed({ agents: 'none' })).toBeNull()
    expect(readPassed({ agents: [{ model: 'No id' }, 7, null] })).toEqual({ agents: [] })
    const odd = readPassed({ agents: [{ id: 'c', model: 7, turns: [{ id: 3, said: 4, at: 'now', answer: { state: 'flying', at: -5, msgs: [{ text: {}, steps: [{ word: [], text: 9, edit: 'yes', added: 'many' }] }, 'no'] } }, 'no'] }] })
    expect(odd).toEqual({ agents: [{ id: 'c', model: 'Agent', turns: [{ id: '', said: null, by: '', at: 0, answer: { model: '', state: 'done', at: 0, endedAt: 0, msgs: [{ text: '', at: 0, steps: [{ word: '', text: '', edit: false, added: 0, removed: 0, done: true }] }] } }] }] })
  })

  it('takes no more agents and turns than one person can have passed', () => {
    const many = { agents: Array.from({ length: 30 }, (_, i) => ({ id: 'c' + i, model: 'M', turns: Array.from({ length: 80 }, (__, k) => ({ id: 't' + k, said: 's', at: k, answer: null })) })) }
    const got = readPassed(many)
    expect(got?.agents).toHaveLength(9)
    expect(got?.agents[0].turns).toHaveLength(TURNS_MOST)
  })
})

describe('a passed conversation as items again', () => {
  it('reads like the conversation it was: the same messages with the same steps before each', () => {
    const p = passedOf([full()])
    const items = itemsOf(p.agents[0])
    const blocks = blocksOf(items)
    expect(blocks).toHaveLength(1)
    expect(blocks[0].me?.text).toBe('What is in the folder?')
    const t = blocks[0].turn as Item
    const f = factsOf(blocks[0], t, false)
    const msgs = msgsOf(t, { key: f.key, running: f.running, stopped: f.stopped, steps: t.steps.map((x) => x.text), open: [], flip: () => {}, gap: '10px', who: t.model })
    expect(msgs.map((m) => m.plain)).toEqual(['I looked.', 'There are two files.'])
    expect(msgs.map((m) => m.own)).toEqual([['ls -la'], ['notes.md', 'src/app.ts']])
    expect(msgs.map((m) => m.at)).not.toContain('')
    expect([msgs[1].recWord, msgs[1].took, msgs[1].count]).toEqual(['Worked for', '1:00', '· 3 steps'])
  })

  it('has nothing behind a step: no changed lines, no output, no file', () => {
    const t = itemsOf(passedOf([full()]).agents[0]).find((x) => x.kind === 'turn') as Item
    expect(t.steps.map((x) => [x.lines.length, x.output, x.file])).toEqual([[0, '', ''], [0, '', ''], [0, '', '']])
    expect(blocksOfPassed(passedOf([full()]).agents[0])[0].edits).toEqual([false, false, true])
  })

  it('keeps steps nothing was said after yet, and a message without an answer', () => {
    const p = passedOf([own([me('m1', 'first'), turn('t1', { state: 'working', endedAt: 0, text: 'Looking.', steps: [step('a', { said: 0 }), step('b', { said: 8 })] }), me('m2', 'second')])])
    const blocks = blocksOf(itemsOf(p.agents[0]))
    expect(blocks.map((b) => [b.me?.text, b.turn?.state])).toEqual([['first', 'working'], ['second', undefined]])
    const t = blocks[0].turn as Item
    const msgs = msgsOf(t, { key: 'k', running: true, stopped: false, steps: t.steps.map((x) => x.text), open: [], flip: () => {}, gap: '0', who: 'x' })
    expect(msgs.map((m) => [m.plain, m.own])).toEqual([['Looking.', ['a']], ['', ['b']]])
  })

  it('knows the step a working agent is at this moment', () => {
    const p = passedOf([own([me('m1', 'first'), turn('t1', { state: 'working', endedAt: 0, text: '', steps: [step('a', { said: 0 }), step('b', { said: 0, done: false })] })])])
    const t = blocksOfPassed(p.agents[0])[0].turn as Item
    expect(nowOf(t).step?.text).toBe('b')
  })

  it('gives two agents of one person ids that do not meet', () => {
    const p = passedOf([own([me('m', 'one'), turn('t')], { id: 'a' }), own([me('m', 'two'), turn('t')], { id: 'b' })])
    const ids = p.agents.flatMap((a) => itemsOf(a).map((x) => x.id))
    expect(new Set(ids).size).toBe(ids.length)
  })
})
