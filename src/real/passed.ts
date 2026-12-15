/**
 * What of his agents on a task another person on that task may read, and nothing else: the one place that decides it.
 *
 * His agents run on his computer and only his Branchy has what they said. When somebody on the task opens his part, the
 * hub asks his screens, one of them builds this from its node and the hub hands it to the screen that asked, keeping
 * none of it (theirs.ts, the hub's TaskReads.cs; the owner's words of 12 December 2026: "Yes, pass it on").
 *
 * What passes, per agent of his on that task: its model, and its turns: the text of his messages, the text of the
 * agent's messages, and each step as the one line a folded turn opens to (its word and its text, and how many lines an
 * edit added and removed). What never passes: what a step brought (a command's output, the changed lines of an edit, a
 * file's content), the files he gave, a wish for his go-ahead, a lead's offers and questions, a note of the node, what
 * went wrong in a turn, the agent's list of steps, what the conversation reads, its folder, its subscription.
 *
 * `passedOf` builds it from the node's items and copies field by field: a new field of an item or a step is not passed
 * until it is named here. `readPassed` reads what arrived, as strictly: it takes the fields named here, as text and
 * numbers of a bounded size, and drops everything else. `itemsOf` turns it into items again, so the task's screen reads
 * it with conversation.ts like every other conversation.
 */
import { blocksOf, withoutBlocks } from './conversation'
import type { Item, Step } from './node'
import { partsOf, relOf } from './parts'

export interface PassedStep {
  /** "Reading…", "Running…": the kind of step. */
  word: string
  /** The one line: the command as it was typed, or the file, named as it lies in the agent's folder. */
  text: string
  /** It changed a file: so many lines added and removed. The lines themselves never pass. */
  edit: boolean
  added: number
  removed: number
  /** It is over. The step a working agent is at this moment is not. */
  done: boolean
}

export interface PassedMsg {
  /** What the agent said. Empty for steps nothing was said after yet. */
  text: string
  /** When it began to say it (ms), or 0. */
  at: number
  /** The steps it took before it said that. */
  steps: PassedStep[]
}

export interface PassedTurn {
  id: string
  /** His message, or null for a turn he started with Continue. */
  said: string | null
  /** The lead that gave this job, when the message is not his own. */
  by: string
  at: number
  /** The turn that answers, or null while there is none. */
  answer: { model: string; state: 'working' | 'done' | 'stopped' | 'failed'; at: number; endedAt: number; msgs: PassedMsg[] } | null
}

export interface PassedAgent {
  /** The conversation's id: the one the hub knows the agent by. */
  id: string
  model: string
  turns: PassedTurn[]
}

export interface Passed {
  agents: PassedAgent[]
}

/** One of his conversations on the task, as the node has it. */
export interface Own {
  id: string
  model: string
  leads?: boolean
  folder?: string
  items: Item[]
}

/** The newest turns of one agent that pass. */
export const TURNS_MOST = 30
/** What all of it may weigh as it is sent (bytes). The hub refuses more than 512 KB; this leaves room for what stands around it. */
export const PASSED_MOST = 480 * 1024
const AGENTS_MOST = 9
const LINE_MOST = 300
const STEPS_MOST = 400
const MSGS_MOST = 200
const WORD_MOST = 40

const STATES = ['working', 'done', 'stopped', 'failed'] as const
const ON_FILES = ['Reading…', 'Editing…', 'Writing…']

const weigh = (value: unknown): number => new TextEncoder().encode(JSON.stringify(value)).length
const cut = (text: string, most: number): string => (text.length > most ? text.slice(0, most - 1) + '…' : text)
const whole = (n: unknown): number => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0)

function stepOf(x: Step, folder: string): PassedStep {
  const edit = !!x.lines && x.lines.length > 0
  // A file is named as it lies in the agent's folder: never more of a path than the line on his own screen shows.
  const text = edit ? relOf(folder, x.file || x.text) : ON_FILES.includes(x.word) ? relOf(folder, x.text) : x.text
  return { word: cut(String(x.word || ''), WORD_MOST), text: cut(String(text || '').split('\n')[0], LINE_MOST), edit, added: edit ? whole(x.added) : 0, removed: edit ? whole(x.removed) : 0, done: !!x.done }
}

function turnsOf(own: Own): PassedTurn[] {
  const folder = own.folder || ''
  return blocksOf(own.items).slice(-TURNS_MOST).map((pair) => {
    // What a lead writes for the node at the end of its answer is for nobody to read (conversation.ts, withoutBlocks).
    const t = withoutBlocks(pair.turn, !!own.leads)
    const me = pair.me
    return {
      id: t ? t.id : me ? me.id : '',
      said: me ? me.text || '' : null,
      by: me && me.by ? cut(me.by, WORD_MOST) : '',
      at: me ? me.at : t ? t.at : 0,
      answer: !t ? null : {
        model: cut(t.model || own.model || '', WORD_MOST),
        state: STATES.find((s) => s === t.state) || 'done',
        at: whole(t.at),
        endedAt: whole(t.endedAt),
        msgs: partsOf(t).slice(-MSGS_MOST).map((p) => ({ text: p.text, at: whole(p.at), steps: p.steps.slice(-STEPS_MOST).map((x) => stepOf(x.step, folder)) })),
      },
    }
  })
}

/**
 * What passes of his agents on one task. It never weighs more than `most`: the oldest turns are left out first, and
 * when a single turn is still too large its texts are cut, each ending in "…".
 */
export function passedOf(owns: Own[], most = PASSED_MOST): Passed {
  const passed: Passed = { agents: owns.slice(0, AGENTS_MOST).map((own) => ({ id: own.id, model: cut(own.model || 'Agent', WORD_MOST), turns: turnsOf(own) })) }
  const count = () => passed.agents.reduce((a, x) => a + x.turns.length, 0)
  while (weigh(passed) > most && count() > 1) {
    // The oldest turn of them all goes.
    const from = passed.agents.filter((a) => a.turns.length > 0).sort((a, b) => a.turns[0].at - b.turns[0].at)[0]
    from.turns.shift()
  }
  for (let room = 64 * 1024; weigh(passed) > most && room >= 16; room = Math.floor(room / 2)) {
    for (const agent of passed.agents) {
      for (const turn of agent.turns) {
        if (turn.said) turn.said = cut(turn.said, room)
        if (!turn.answer) continue
        turn.answer.msgs = turn.answer.msgs.slice(-Math.max(1, Math.floor(room / 64))).map((m) => ({ ...m, text: cut(m.text, room), steps: m.steps.slice(-Math.max(1, Math.floor(room / 256))) }))
      }
    }
  }
  return passed
}

// ---- reading what arrived ----

type Loose = Record<string, unknown>
const isObject = (x: unknown): x is Loose => typeof x === 'object' && x !== null && !Array.isArray(x)
const listOf = (x: unknown, most: number): unknown[] => (Array.isArray(x) ? x.slice(0, most) : [])
const textOf = (x: unknown, most: number): string => (typeof x === 'string' ? cut(x, most) : '')
const TEXT_MOST = 512 * 1024

/**
 * What another person's Branchy passed on, read strictly: only the fields of this file, as text and numbers, each of a
 * bounded size. Anything else in it is dropped, so nothing an answer was not meant to carry reaches a screen.
 * Returns null when it is not that at all.
 */
export function readPassed(data: unknown): Passed | null {
  if (!isObject(data) || !Array.isArray(data.agents)) return null
  const agents: PassedAgent[] = []
  for (const a of listOf(data.agents, AGENTS_MOST)) {
    if (!isObject(a) || typeof a.id !== 'string' || !a.id) continue
    const turns: PassedTurn[] = []
    for (const t of listOf(a.turns, TURNS_MOST)) {
      if (!isObject(t)) continue
      const ans = isObject(t.answer) ? t.answer : null
      turns.push({
        id: textOf(t.id, 80),
        said: typeof t.said === 'string' ? cut(t.said, TEXT_MOST) : null,
        by: textOf(t.by, WORD_MOST),
        at: whole(t.at),
        answer: !ans ? null : {
          model: textOf(ans.model, WORD_MOST),
          state: STATES.find((s) => s === ans.state) || 'done',
          at: whole(ans.at),
          endedAt: whole(ans.endedAt),
          msgs: listOf(ans.msgs, MSGS_MOST).filter(isObject).map((m) => ({
            text: textOf(m.text, TEXT_MOST),
            at: whole(m.at),
            steps: listOf(m.steps, STEPS_MOST).filter(isObject).map((x) => ({ word: textOf(x.word, WORD_MOST), text: textOf(x.text, LINE_MOST).split('\n')[0], edit: x.edit === true, added: whole(x.added), removed: whole(x.removed), done: x.done !== false })),
          })),
        },
      })
    }
    agents.push({ id: cut(a.id, 80), model: textOf(a.model, WORD_MOST) || 'Agent', turns })
  }
  return { agents }
}

// ---- as items again ----

const noItem = { files: [], model: '', state: '' as const, endedAt: 0, steps: [], error: '', tool: '', command: '', answer: '' as const }

/** His message and the turn that answers it, as conversation.ts knows them, and which of the turn's steps changed a file. */
export interface PassedBlock {
  me: Item | null
  turn: Item | null
  /** By the place of a step among the turn's steps: an edit keeps its numbers though its lines never passed. */
  edits: boolean[]
}

/**
 * One agent's turns as items, so conversation.ts reads them like any conversation. A step has its one line and
 * nothing behind it: no changed lines, no output, no file to open.
 */
export function blocksOfPassed(agent: PassedAgent): PassedBlock[] {
  const blocks: PassedBlock[] = []
  let seq = 0
  agent.turns.forEach((turn, n) => {
    const key = agent.id + ':' + (turn.id || 'n' + n)
    const me: Item | null = turn.said === null ? null : { ...noItem, id: key + ':me', seq: (seq += 1), kind: 'me', at: turn.at, text: turn.said, ...(turn.by ? { by: turn.by } : {}) }
    const a = turn.answer
    if (!a) {
      if (me) blocks.push({ me, turn: null, edits: [] })
      return
    }
    let text = ''
    const steps: Step[] = []
    const edits: boolean[] = []
    const cuts: number[] = []
    const says: { from: number; at: number }[] = []
    for (const m of a.msgs) {
      for (const x of m.steps) {
        steps.push({ id: key + ':' + steps.length, face: '', word: x.word, text: x.text, file: '', added: x.added, removed: x.removed, lines: [], output: '', done: x.done, said: text.length })
        edits.push(x.edit)
      }
      if (!m.text.trim()) continue
      cuts.push(text.length)
      if (m.at) says.push({ from: text.length, at: m.at })
      text += m.text.trim() + '\n\n'
    }
    blocks.push({ me, turn: { ...noItem, id: key, seq: (seq += 1), kind: 'turn', at: a.at, text, model: a.model || agent.model, state: a.state, endedAt: a.endedAt, steps, cuts, says }, edits })
  })
  return blocks
}

/** The same as one list, in their order. */
export const itemsOf = (agent: PassedAgent): Item[] => blocksOfPassed(agent).flatMap((b) => [b.me, b.turn]).filter((x): x is Item => !!x)
