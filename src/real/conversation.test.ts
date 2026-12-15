import { describe, expect, it } from 'vitest'
import { askWords, blocksOf, byDay, changedIn, factsOf, firstSight, givenIn, haltSeen, isBusy, isHalted, lastTurnOf, linesOf, liveOf, mayGoOn, msgsOf, namedIn, nowOf, problemOf, queuedText, rawOf, resumesOf, saidLine, shownMsgs, stepRow, waitingAsk, withoutBlocks, writtenIn, HALT_MS } from './conversation'
import type { Item, Step, Subscription } from './node'

const step = (id: string, more: Partial<Step> = {}): Step => ({ id, face: 'run', word: 'Running…', text: id, file: '', added: 0, removed: 0, lines: [], output: '', done: true, ...more })
const item = (id: string, kind: Item['kind'], more: Partial<Item> = {}): Item => ({ id, seq: 1, kind, at: 1_000, text: '', files: [], model: '', state: '', endedAt: 0, steps: [], error: '', tool: '', command: '', answer: '', ...more })
const me = (id: string, text: string, files: string[] = []) => item(id, 'me', { text, files })
const turn = (id: string, more: Partial<Item> = {}) => item(id, 'turn', { model: 'Example agent', state: 'done', endedAt: 61_000, ...more })
const edit = (id: string, file: string, added: number, removed: number) => step(id, { word: 'Editing…', face: 'write', text: file, file, added, removed, lines: ['+a', '-b'] })

describe('his message and the turn that answers it', () => {
  it('pairs each message with the turn after it', () => {
    const blocks = blocksOf([me('m1', 'one'), turn('t1'), me('m2', 'two'), turn('t2')])
    expect(blocks.map((b) => [b.me?.id, b.turn?.id])).toEqual([['m1', 't1'], ['m2', 't2']])
  })

  it('lets a turn he started with Continue stand without a message', () => {
    const blocks = blocksOf([me('m1', 'one'), turn('t1', { state: 'stopped' }), turn('t2')])
    expect(blocks.map((b) => [b.me?.id ?? '', b.turn?.id ?? ''])).toEqual([['m1', 't1'], ['', 't2']])
  })

  it('keeps a message that has no answer yet, and passes over what is neither', () => {
    const blocks = blocksOf([me('m1', 'one'), item('a1', 'ask', { answer: 'waiting' }), item('n1', 'note')])
    expect(blocks).toHaveLength(1)
    expect(blocks[0].turn).toBeNull()
    expect(factsOf(blocks[0], undefined, false).key).toBe('m1')
  })
})

describe('what is true of a turn', () => {
  it('counts a file changed twice once, and adds what was changed', () => {
    const t = turn('t1', { steps: [edit('a', '/x/a.ts', 3, 1), step('b'), edit('c', '/x/a.ts', 2, 0), edit('d', '/x/b.ts', 1, 1)] })
    const f = factsOf({ me: me('m', 'do it', ['/x/shot.png', '/x/notes.md']), turn: t }, t, false)
    expect([f.files, f.plus, f.minus]).toEqual(['2 files', '+6', '−2'])
    expect([f.done, f.running, f.stopped, f.usedUp]).toEqual([true, false, false, false])
    expect([f.shots, f.plain]).toEqual([['/x/shot.png'], ['/x/notes.md']])
  })

  it('says one file as one', () => {
    const t = turn('t1', { steps: [edit('a', '/x/a.ts', 1, 0)] })
    expect(factsOf({ me: null, turn: t }, t, false).files).toBe('1 file')
  })

  it('calls only the last turn of a used-up conversation used up', () => {
    const early = turn('t1', { state: 'stopped', error: 'It was stopped.' })
    const last = turn('t2', { state: 'failed', error: 'limit' })
    const a = factsOf({ me: null, turn: early }, last, true)
    const b = factsOf({ me: null, turn: last }, last, true)
    expect([a.usedUp, b.usedUp]).toEqual([false, true])
    // the Terminal screen says it in the conversation; the task screen on the card above the box, so nothing here
    expect(problemOf(last, b, 'Its subscription is used up.')).toBe('Its subscription is used up.')
    expect(problemOf(last, b, '')).toBe('')
    expect(problemOf(early, a, 'Its subscription is used up.')).toBe('It was stopped.')
    // the same turn while the subscription is not what stopped it
    expect(factsOf({ me: null, turn: last }, last, false).usedUp).toBe(false)
  })

  it('has no problem to tell for a turn that ended well', () => {
    const t = turn('t1')
    expect(problemOf(t, factsOf({ me: null, turn: t }, t, false), 'used up')).toBe('')
  })
})

describe('a step as a row', () => {
  it('names a plain step by what it did', () => {
    const row = stepRow(step('npm test', { word: 'Testing…' }))
    expect([row.kind, row.text, row.isEdit, row.isPlain, row.plus]).toEqual(['Test', 'npm test', false, true, ''])
  })

  it('shows what a change added and took away', () => {
    const row = stepRow(edit('a', '/home/e/Branchy/x/src/a.ts', 12, 4))
    expect([row.kind, row.plus, row.minus, row.isEdit, row.label]).toEqual(['Edit', '+12', '−4', true, 'View the change in /home/e/Branchy/x/src/a.ts'])
  })

  it('names a file on a card as it lies in the folder its agent works in', () => {
    expect(stepRow(edit('a', '/home/e/Branchy/x/src/a.ts', 1, 0), '~/Branchy/x').text).toBe('Edit src/a.ts')
    expect(stepRow(step('ls -la'), '~/Branchy/x').text).toBe('Run ls -la')
  })

  it('takes a word it does not know for a command', () => {
    expect(stepRow(step('x', { word: 'Juggling…' })).kind).toBe('Run')
  })
})

describe('a turn as the messages the agent sent', () => {
  const text = 'I look first.\n\nDone.'
  const second = text.indexOf('Done')
  const steps = [step('a', { said: second, time: 2_000 }), edit('b', '/x/a.ts', 5, 2)]
  steps[1].said = second
  const opts = (running: boolean, stopped = false, see?: (i: number) => () => void) => ({ key: 't1', running, stopped, steps: ['row a', 'row b'], open: ['t1:1'], flip: () => {}, gap: '12px', who: 'Example agent', see })

  it('lets the last message of a finished turn speak for all of it', () => {
    const msgs = msgsOf(turn('t1', { text, steps, cuts: [second] }), opts(false))
    expect(msgs.map((m) => m.plain)).toEqual(['I look first.', 'Done.'])
    expect([msgs[1].recWord, msgs[1].took, msgs[1].count]).toEqual(['Worked for', '1:00', '· 2 steps'])
    expect(msgs[1].steps).toEqual(['row a', 'row b'])
    expect([msgs[0].isOpen, msgs[1].isOpen, msgs[1].turn]).toEqual([false, true, 'rotate(90deg)'])
    expect([msgs[0].recGap, msgs[1].recGap]).toEqual(['12px', '6px'])
  })

  it('says what was done before a message while the turn still runs', () => {
    const msgs = msgsOf(turn('t1', { text, steps, cuts: [second], state: 'working', endedAt: 0 }), opts(true))
    expect([msgs[1].recWord, msgs[1].count, msgs[1].plus, msgs[1].minus]).toEqual(['Ran a command, edited a file', '', '+5', '−2'])
    expect(msgs[1].own).toEqual(['row a', 'row b'])
  })

  it('puts the numbers on the button where what it changed has a screen of its own', () => {
    const msgs = msgsOf(turn('t1', { text, steps, cuts: [second], state: 'working', endedAt: 0 }), opts(true, false, () => () => {}))
    expect([msgs[1].hasSee, msgs[1].seePlus, msgs[1].seeMinus, msgs[1].plus]).toEqual([true, '+5', '−2', ''])
  })

  it('says a stopped turn stopped', () => {
    const msgs = msgsOf(turn('t1', { text, steps, cuts: [second], state: 'stopped' }), opts(false, true))
    expect(msgs[1].recWord).toBe('Stopped after')
  })

  it('leaves steps nothing was said after to the line of this moment while it works, and shows them when it is over', () => {
    const quiet = turn('t1', { text: '', steps: [step('a')], state: 'working', endedAt: 0 })
    expect(shownMsgs(msgsOf(quiet, opts(true)), '')).toHaveLength(0)
    expect(shownMsgs(msgsOf({ ...quiet, state: 'stopped', endedAt: 5_000 }, opts(false, true)), '')).toHaveLength(1)
  })

  it('puts what went wrong after the messages, as one of its own', () => {
    const msgs = shownMsgs(msgsOf(turn('t1', { text: 'Half.', state: 'failed' }), opts(false, true)), 'The tool ended.')
    expect(msgs).toHaveLength(2)
    expect([msgs[1].answered, msgs[1].hasRec, msgs[1].plain]).toEqual([true, false, ''])
  })
})

describe('what it does this moment', () => {
  it('remembers the step before, so it can leave while the next comes', () => {
    const a = liveOf(undefined, { word: 'Reading…', step: 'a.ts' })
    const b = liveOf(a, { word: 'Editing…', step: 'b.ts' })
    expect([a.wasWord, a.turn]).toEqual(['', 1])
    expect([b.wasWord, b.wasStep, b.turn]).toEqual(['Reading…', 'a.ts', 2])
    // drawn again with nothing moved, it is the same memory
    expect(liveOf(b, { word: 'Editing…', step: 'b.ts' })).toBe(b)
  })

  it('finds the step a turn is at, and what it changes', () => {
    const t = turn('t1', { state: 'working', steps: [step('a'), { ...edit('b', '/x/b.ts', 7, 1), done: false }] })
    expect(nowOf(t)).toMatchObject({ edit: true, plus: '+7', minus: '−1', pick: '/x/b.ts' })
    expect(nowOf(turn('t2', { steps: [step('a')] }))).toMatchObject({ step: null, edit: false, plus: '' })
    expect(nowOf(undefined).step).toBeNull()
  })
})

describe('the wish for his go-ahead', () => {
  it('finds the one that waits', () => {
    const list = [item('a1', 'ask', { answer: 'allowed' }), item('a2', 'ask', { answer: 'waiting', tool: 'Bash' })]
    expect(waitingAsk(list)?.id).toBe('a2')
    expect(waitingAsk([list[0]])).toBeUndefined()
  })

  it('words it by what is asked for', () => {
    expect(askWords({ tool: 'Bash' })).toMatchObject({ what: 'asks to run a command', always: 'Always allow this command', deny: 'Don’t run it' })
    expect(askWords({ tool: 'Write' })).toMatchObject({ what: 'asks to change a file', always: 'Always allow changes to this file', deny: 'Don’t change it' })
    expect(askWords({ tool: 'WebFetch' })).toMatchObject({ what: 'asks to use WebFetch', always: 'Always allow this', deny: 'Don’t allow it' })
    expect(askWords(undefined).what).toBe('asks to use ')
  })
})

describe('the plain terminal', () => {
  it('prints his lines, each step, a change under its line, and what was said', () => {
    const list = [me('m1', 'fix it', ['/x/shot.png']), turn('t1', { text: 'Fixed.', steps: [step('npm test', { word: 'Testing…' }), edit('b', 'a.ts', 1, 1)] })]
    expect(rawOf(list, '').map((l) => l.text)).toEqual(['> fix it [shot.png]', '  Test   npm test', '  Edit   a.ts  +1 −1', '+ a', '− b', 'Fixed.'])
  })

  it('says what a turn stopped on', () => {
    const texts = (list: Item[], line = '') => rawOf(list, line).map((l) => l.text)
    expect(texts([turn('t1', { state: 'stopped' })])).toEqual(['  Stopped'])
    expect(texts([turn('t1', { state: 'failed' })])).toEqual(['  It did not finish'])
    expect(texts([turn('t1', { state: 'failed', error: 'The tool ended.' })])).toEqual(['  The tool ended.'])
    // used up: only the last turn says so, an earlier stop says its own
    expect(texts([turn('t1', { state: 'stopped' }), turn('t2', { state: 'failed', error: 'limit' })], 'Its subscription is used up.')).toEqual(['  Stopped', '  Its subscription is used up.'])
  })

  it('prints a wish that waits, and none that was answered', () => {
    const list = [item('a1', 'ask', { answer: 'allowed', command: 'ls' }), item('a2', 'ask', { answer: 'waiting', command: 'rm -r build' })]
    expect(rawOf(list, '').map((l) => l.text)).toEqual(['  Asks: rm -r build'])
  })
})

describe('its files and what it changed', () => {
  const list = [
    item('m1', 'me', { at: 1_000, files: ['/x/brief.md'] }),
    turn('t1', { at: 2_000, steps: [edit('a', '/x/a.ts', 1, 0), step('b', { face: 'write', file: '/x/new.png', time: 3_000 }), step('c', { file: '/x/read.ts' })] }),
    turn('t2', { at: 9_000, model: '', steps: [edit('d', '/x/a.ts', 2, 2)] }),
  ]

  it('lists what he gave and what the agent wrote, a file once with its last time', () => {
    expect(givenIn(list)).toEqual([{ at: 1_000, path: '/x/brief.md' }])
    expect(writtenIn(list, 'Sol 6.1')).toEqual([{ at: 9_000, who: 'Sol 6.1', path: '/x/a.ts' }, { at: 3_000, who: 'Example agent', path: '/x/new.png' }])
  })

  it('puts rows under their day, the newest first', () => {
    const day = 86_400_000
    const days = byDay([{ at: 3 * day, row: 'old' }, { at: 5 * day + 1, row: 'new' }, { at: 5 * day, row: 'same day' }])
    expect(days.map((d) => d.files)).toEqual([['new', 'same day'], ['old']])
  })

  it('opens what a whole turn changed, or what one message of it did', () => {
    const text = 'First.\n\nSecond.'
    const second = text.indexOf('Second')
    const t = turn('t1', { text, cuts: [second], steps: [{ ...edit('a', '/x/a.ts', 1, 0), said: 0 }, { ...edit('b', '/x/b.ts', 2, 0), said: second }] })
    expect(changedIn(t, -1, '/x').map((c) => c.rel)).toEqual(['a.ts', 'b.ts'])
    expect(changedIn(t, 1, '/x').map((c) => c.rel)).toEqual(['b.ts'])
    expect(changedIn(t, 7, '/x')).toEqual([])
  })
})

describe('small behaviours of a conversation', () => {
  it('does not take Continue for a moment after it stopped', () => {
    const marks = {}
    haltSeen(marks, 'c1', true, 10_000)
    // drawn again while it still stands: the moment it stopped is kept
    haltSeen(marks, 'c1', true, 10_500)
    expect(mayGoOn(marks, 'c1', 10_000 + HALT_MS - 1)).toBe(false)
    expect(mayGoOn(marks, 'c1', 10_000 + HALT_MS)).toBe(true)
    // it moved and stopped again: the guard holds anew
    haltSeen(marks, 'c1', false, 20_000)
    haltSeen(marks, 'c1', true, 30_000)
    expect(mayGoOn(marks, 'c1', 30_100)).toBe(false)
    // one that never stopped here is not held back
    expect(mayGoOn(marks, 'c2', 30_100)).toBe(true)
  })

  it('sees an answer he is looking at once', () => {
    const marks = {}
    const c = { id: 'c1', state: 'replied' as const, updatedAt: 5 }
    expect(firstSight(marks, c)).toBe(true)
    expect(firstSight(marks, c)).toBe(false)
    expect(firstSight(marks, { ...c, updatedAt: 6 })).toBe(true)
    expect(firstSight(marks, { ...c, state: 'working', updatedAt: 7 })).toBe(false)
  })

  it('knows where a conversation stands', () => {
    expect(['working', 'approve', 'asks', 'rest'].map((state) => isBusy({ state } as never))).toEqual([true, true, false, false])
    expect(['stopped', 'failed', 'limit', 'replied'].map((state) => isHalted({ state } as never))).toEqual([true, true, true, false])
    expect(lastTurnOf([turn('t1'), me('m', 'x'), turn('t2'), item('a', 'ask')])?.id).toBe('t2')
  })

  it('says a queued message with its files, and counts the lines a box needs', () => {
    expect(queuedText({ text: 'then deploy', files: ['/x/notes.md'] })).toBe('then deploy · notes.md')
    expect(queuedText({ text: '', files: ['/x/a.png', '/x/b.png'] })).toBe('a.png · b.png')
    expect(linesOf('', 84)).toBe(1)
    expect(linesOf('a\n' + 'b'.repeat(85), 84)).toBe(3)
  })

  it('says his message on one line where there is little room: the files he gave, then his words', () => {
    expect(saidLine({ text: 'Make them match', files: ['.branchy/files/shot.png', '/x/plan.pdf'] })).toBe('shot.png, plan.pdf: Make them match')
    expect(saidLine({ text: 'Only words' })).toBe('Only words')
    expect(saidLine({ text: '', files: ['a.png'] })).toBe('a.png')
  })

  it('finds the file an answer names, among the ones that lie somewhere', () => {
    const lying = ['.branchy/files/shot.png', 'out/first-shot.png', 'src/checkout/Delivery.tsx']
    // by its name, with or without the folders before it; the one named first
    expect(namedIn('I made one edit in src/checkout/Delivery.tsx and looked at shot.png.', lying)).toBe('src/checkout/Delivery.tsx')
    expect(namedIn('See shot.png.', lying)).toBe('.branchy/files/shot.png')
    // a name inside a longer name is not it
    expect(namedIn('See first-shot.png', lying)).toBe('out/first-shot.png')
    expect(namedIn('See first-shot.png', ['shot.png'])).toBe('')
    expect(namedIn('See shot.png.bak and myshot.png and shot.pngs', ['shot.png'])).toBe('')
    expect(namedIn('Nothing is named here.', lying)).toBe('')
    expect(namedIn('', lying)).toBe('')
  })

  it('leaves out what a lead writes for the node while its answer still comes', () => {
    const running = turn('t1', { state: 'working', text: 'I give two jobs.\n```branchy\ngive: Sol 6.1' })
    expect(withoutBlocks(running, true)?.text).toBe('I give two jobs.\n')
    // not a lead, or a turn that has ended (the node took it out already): as it is
    expect(withoutBlocks(running, false)).toBe(running)
    const over = { ...running, state: 'done' as const }
    expect(withoutBlocks(over, true)).toBe(over)
    expect(withoutBlocks(null, true)).toBeNull()
  })

  it('says whether a paused agent goes on by itself, by the node’s four steps', () => {
    const sub = (resume: boolean, modelResume: boolean): Subscription => ({ id: 's', maker: 'Anthropic', tool: 'claude', kind: 'subscription', plan: 'Claude Max', name: '', home: '', resume, models: [{ name: 'Fable 5.2', on: true, own: '', resume: modelResume }], signedIn: true, used: 100, resetsAt: 0 })
    // what he said for this conversation alone comes first
    expect(resumesOf({ resume: false, model: 'Fable 5.2' }, true, sub(true, true))).toBe(false)
    expect(resumesOf({ resume: true, model: 'Fable 5.2' }, false, sub(false, false))).toBe(true)
    // then what he set for all of them
    expect(resumesOf({ resume: null, model: 'Fable 5.2' }, false, sub(true, true))).toBe(false)
    // then its model, then its subscription, and yes when nothing says otherwise
    expect(resumesOf({ model: 'Fable 5.2' }, undefined, sub(true, false))).toBe(false)
    expect(resumesOf({ model: 'Opus 5.5' }, undefined, sub(false, true))).toBe(false)
    expect(resumesOf({ model: 'Opus 5.5' }, undefined, sub(true, false))).toBe(true)
    expect(resumesOf({ model: 'Fable 5.2' }, undefined, undefined)).toBe(true)
  })
})
