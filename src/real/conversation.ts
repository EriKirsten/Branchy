/**
 * A conversation with an agent as the screens show it. The Terminal screen shows one; the task screen shows one
 * per agent of his: in front, on a card at the right, in a column of "Side by side". What they have in common is
 * here, typed and tried (conversation.test.ts): his message with the turn that answers it, a turn as the
 * messages the agent sent with the steps before each, a step as a row, the line for a problem, what it does this
 * moment, the words of a go-ahead, the plain terminal, the files, and the small behaviours that belong to a
 * conversation wherever it is shown (the guard between Stop and Continue, an answer seen at once, Enter in a box).
 * A screen keeps what is its own: which hole of its picture gets which value.
 *
 * parts.ts cuts one turn into its messages; this file builds on it. Colours are named as the appearance's
 * variables, as in every plain file (a screen's own file writes them as the canvas does, `$t1`).
 */
import { createElement, type ReactNode } from 'react'
import { clock, dayLine, ran } from './base'
import { kindOf } from './files'
import { pressed } from './keys'
import { md, type AnswerFiles } from './Markdown'
import type { Conversation, Item, Step, Subscription } from './node'
import { changesOf, didOf, partsOf, relOf, type Changed } from './parts'

const T1 = 'var(--b-t1)'
const T2 = 'var(--b-t2)'
const T3 = 'var(--b-t3)'
const T4 = 'var(--b-t4)'
const GREEN = 'var(--b-green)'
const GTINT = 'var(--b-gtint)'
const RTINT = 'var(--b-rtint)'
const REDTEXT = 'var(--b-redtext)'

type Press = (e?: unknown) => void

/** What an agent may do without asking, and what each of them means. */
export const MODES: [string, string][] = [['Manual', 'It asks before every change and every command.'], ['Accept edits', 'It changes files without asking, and asks before a command.'], ['Plan', 'It reads and proposes. Nothing is changed.'], ['Auto', 'It decides itself what is safe to do without asking.'], ['Bypass permissions', 'It never asks, for anything.']]

/** The word of a step while it runs, and the short one it stands under afterwards. */
export const KINDS: Record<string, string> = { 'Reading…': 'Read', 'Searching…': 'Search', 'Fetching…': 'Fetch', 'Editing…': 'Edit', 'Writing…': 'Write', 'Running…': 'Run', 'Testing…': 'Test', 'Building…': 'Build', 'Planning…': 'Plan', 'Thinking…': 'Think', Gave: 'Gave', Got: 'Got', 'Not given': 'Not given' }

/** A file's name, without the folders it lies in. */
export const base = (path: string): string => String(path).split('/').pop() ?? ''

const edited = (x: Step) => !!x.lines && x.lines.length > 0

// ---- where a conversation stands ----

type Standing = Pick<Conversation, 'state'>
/** It works, or waits for his go-ahead: Stop stands there. */
export const isBusy = (c: Standing) => c.state === 'working' || c.state === 'approve'
/** It stands still and can go on: Continue stands there. */
export const isHalted = (c: Standing) => c.state === 'stopped' || c.state === 'failed' || c.state === 'limit'

// ---- his message and the turn that answers it ----

/** His message and the turn of the agent that answers it. A turn he started with Continue has no message. */
export interface Block {
  me: Item | null
  turn: Item | null
}

export function blocksOf(items: Item[]): Block[] {
  const blocks: Block[] = []
  for (const it of items) {
    if (it.kind === 'me') blocks.push({ me: it, turn: null })
    else if (it.kind === 'turn') {
      const last = blocks[blocks.length - 1]
      if (last && last.me && !last.turn) last.turn = it
      else blocks.push({ me: null, turn: it })
    }
  }
  return blocks
}

export const lastTurnOf = (items: Item[]): Item | undefined => [...items].reverse().find((x) => x.kind === 'turn')

/**
 * What a lead writes for the node at the end of its answer (its jobs, its question) is not for him to read: while
 * the answer still comes it is left out here; the node takes it out when the turn has ended (Told.cs finds it
 * by the same opening mark, Leads.cs acts on it).
 */
export function withoutBlocks(turn: Item | null, leads: boolean): Item | null {
  const at = turn && leads && turn.state === 'working' ? turn.text.indexOf('```branchy') : -1
  return turn && at >= 0 ? { ...turn, text: turn.text.slice(0, at) } : turn
}

/** What is true of a block, however it is drawn. */
export interface Facts {
  /** The turn's id; of a message without an answer yet, the message's. */
  key: string
  running: boolean
  done: boolean
  /** Stopped by him, or it did not finish. */
  stopped: boolean
  /** It stopped because its subscription is used up: only the last turn of a conversation that stands so. */
  usedUp: boolean
  /** The steps that changed a file. */
  changed: Step[]
  /** "2 files", "+14", "−3": what the turn changed in all. */
  files: string
  plus: string
  minus: string
  /** What he sent along: a picture is seen in his message, any other file is a chip with its name. */
  shots: string[]
  plain: string[]
}

/** last: the last turn of the conversation; limit: whether the conversation stands on a used-up subscription. */
export function factsOf(b: Block, last: Item | undefined, limit: boolean): Facts {
  const t = b.turn
  const stopped = !!t && (t.state === 'stopped' || t.state === 'failed')
  const changed = (t ? t.steps : []).filter(edited)
  const count = new Set(changed.map((x) => x.file || x.text)).size
  const mine = b.me ? b.me.files || [] : []
  return {
    key: t ? t.id : b.me ? b.me.id : '', running: !!t && t.state === 'working', done: !!t && t.state === 'done', stopped, usedUp: stopped && t === last && limit,
    changed, files: count + (count === 1 ? ' file' : ' files'), plus: '+' + changed.reduce((a, x) => a + x.added, 0), minus: '−' + changed.reduce((a, x) => a + x.removed, 0),
    shots: mine.filter((p) => kindOf(p) === 'image'), plain: mine.filter((p) => kindOf(p) !== 'image'),
  }
}

/** The line that says what went wrong in a turn. usedUpLine: what a screen says of a used-up subscription there, or nothing when it says it elsewhere. */
export const problemOf = (turn: Item | null, facts: Facts, usedUpLine: string): string => (facts.usedUp ? usedUpLine : facts.stopped && turn && turn.error ? turn.error : '')

// ---- a step as a row ----

export interface StepRow {
  kind: string
  text: string
  plus: string
  minus: string
  isEdit: boolean
  isPlain: boolean
  open: string
  isOpen: boolean
  turn: string
  label: string
  /** A change is never opened inside a conversation: it has a screen of its own. */
  diff: never[]
}

/** folder: on a card a file is named as it lies in the folder its agent works in, so its name is what is read. */
export function stepRow(x: Step, folder = ''): StepRow {
  const edit = edited(x)
  const kind = KINDS[x.word] || 'Run'
  return {
    kind, text: folder ? kind + ' ' + (edit ? relOf(folder, x.file || x.text) : x.text) : x.text, plus: edit ? '+' + x.added : '', minus: edit ? '−' + x.removed : '', isEdit: edit, isPlain: !edit,
    open: 'false', isOpen: false, turn: 'rotate(0deg)', label: 'View the change in ' + x.text, diff: [],
  }
}

// ---- a turn as the messages the agent sent ----

export interface Msg<S> {
  hasRec: boolean
  recGap: string
  who: string
  hasFace: boolean
  hasFold: boolean
  at: string
  recWord: string
  took: string
  count: string
  plus: string
  minus: string
  hasSee: boolean
  seePlus: string
  seeMinus: string
  seeLabel: string
  see: Press
  steps: S[]
  own: S[]
  open: string
  isOpen: boolean
  turn: string
  toggle: () => void
  answered: boolean
  answer: ReactNode
  plain: string
}

export const noMsg: Msg<never> = { hasRec: false, recGap: '0', who: '', hasFace: false, hasFold: false, at: '', recWord: '', took: '', count: '', plus: '', minus: '', hasSee: false, seePlus: '', seeMinus: '', seeLabel: '', see: () => {}, steps: [], own: [], open: 'false', isOpen: false, turn: 'rotate(0deg)', toggle: () => {}, answered: false, answer: '', plain: '' }

export interface MsgOptions<S> {
  /** The turn's key: the messages open and close under it. */
  key: string
  running: boolean
  stopped: boolean
  /** The steps as the screen shows them, in the turn's order. */
  steps: S[]
  /** The keys that are open, and what opens or closes one. */
  open: string[]
  flip: (key: string, isOpen: boolean) => void
  /** The room above the first message. */
  gap: string
  /** The model. */
  who: string
  /** How a file an answer names is read and opened. */
  files?: AnswerFiles
  /** What opens the changes of message i on their own screen. */
  see?: (i: number) => Press
}

/**
 * A turn as the messages the agent sent, each under the model's face with a line of what it did before it ("Read 2 files,
 * ran a command"); the line opens those steps. The last message of a turn that is over says instead how long the whole
 * of it took and how many steps ("Worked for 21:10 · 6 steps"), and opens all of them.
 */
export function msgsOf<S>(t: Item, o: MsgOptions<S>): Msg<S>[] {
  const parts = partsOf(t)
  const all = t.steps.length
  const whole = t.endedAt && t.endedAt >= t.at ? ran(t.endedAt - t.at) : ''
  return parts.map((p, i) => {
    const pk = o.key + ':' + i
    const on = o.open.includes(pk)
    const own = p.steps.map((x) => o.steps[x.k])
    // The turn is over: its last message speaks for all of it.
    const sum = !o.running && i === parts.length - 1 && all > 0
    const added = p.steps.reduce((a, x) => a + (x.step.added || 0), 0)
    const removed = p.steps.reduce((a, x) => a + (x.step.removed || 0), 0)
    const changed = !sum && p.steps.some((x) => edited(x.step))
    return {
      // While it works, the steps nothing was said after yet stand in the line of what it does this moment.
      hasRec: !!p.text || !o.running, recGap: i ? '6px' : o.gap, who: o.who, hasFace: !!p.text, hasFold: sum || own.length > 0,
      recWord: !sum ? didOf(p.steps.map((x) => x.step)) : o.stopped ? 'Stopped after' : whole ? 'Worked for' : '',
      took: sum ? whole : '', count: !sum ? '' : (whole ? '· ' : '') + all + (all === 1 ? ' step' : ' steps'),
      // Where what it changed has a screen of its own, the numbers stand on the button that opens it.
      plus: changed && !o.see ? '+' + added : '', minus: changed && !o.see ? '−' + removed : '',
      hasSee: changed && !!o.see, seePlus: '+' + added, seeMinus: '−' + removed, seeLabel: 'View what it changed here', see: o.see ? o.see(i) : () => {},
      steps: sum ? o.steps : own, own, open: on ? 'true' : 'false', isOpen: on, turn: on ? 'rotate(90deg)' : 'rotate(0deg)', toggle: () => o.flip(pk, on),
      answered: !!p.text, answer: p.text ? md(p.text, o.files) : '', plain: p.text, at: p.text && p.at ? clock(p.at) : '',
    }
  })
}

/** The messages of a turn as they are drawn: what went wrong stands after them as a message of its own, and one with nothing to show is left out. */
export function shownMsgs<S>(msgs: Msg<S>[], problem: string): Msg<S>[] {
  const warn: Msg<S>[] = problem ? [{ ...noMsg, answered: true, answer: createElement('div', { className: 'warn', role: 'alert', style: { fontSize: '12px', whiteSpace: 'pre-wrap' } }, problem) }] : []
  return msgs.concat(warn).filter((m) => m.hasRec || m.answered)
}

// ---- what it does this moment ----

/** What the line of "this moment" remembers, so the old step can leave upward while the new one comes from below. */
export interface Live {
  now: string
  wasWord: string
  wasStep: string
  turn: number
}

export const noLive: Live = { now: '', wasWord: '', wasStep: '', turn: 0 }

/** The memory after looking at a working conversation once more: the same when nothing moved. */
export function liveOf(was: Live | undefined, c: Pick<Conversation, 'word' | 'step'>): Live {
  const before = was || noLive
  const now = c.word + '|' + c.step
  if (before.now === now) return before
  const [wasWord, wasStep] = before.now ? before.now.split('|') : ['', '']
  return { now, wasWord, wasStep, turn: before.turn + 1 }
}

/** The two classes that let one line leave and the next come, by turns. */
export const liveCls = (lv: Live) => ({ stepCls: lv.turn % 2 ? 'stepa' : 'stepb', goneCls: lv.turn % 2 ? 'gonea' : 'goneb' })

/** The step a working turn is at, and what it changes, if it changes a file. */
export function nowOf(last: Item | undefined): { step: Step | null; edit: boolean; plus: string; minus: string; pick: string } {
  const step = (last ? [...last.steps].reverse().find((x) => !x.done) : null) || null
  const edit = !!step && edited(step)
  return { step, edit, plus: step && edit ? '+' + step.added : '', minus: step && edit ? '−' + step.removed : '', pick: step ? step.file || step.text : '' }
}

/** One line of the agent's own list of what it is going to do: done, being done, or still to do. */
export const planRow = (p: { text: string; state: 'todo' | 'doing' | 'done' }) => ({
  text: p.text, label: p.text + ', ' + (p.state === 'done' ? 'done' : p.state === 'doing' ? 'being done' : 'to do'),
  // done: a ring with a tick; being done: an open ring that turns; to do: a dashed ring
  fg: p.state === 'done' ? T4 : p.state === 'doing' ? T1 : T3, cls: p.state === 'doing' ? 'spin' : '', dash: p.state === 'todo' ? '3.4 3.9' : 'none',
  d: p.state === 'done' ? 'M12 3a9 9 0 100 18 9 9 0 000-18zM8 12.4l2.8 2.8L16 9.6' : p.state === 'doing' ? 'M12 3a9 9 0 109 9' : 'M12 3a9 9 0 100 18 9 9 0 000-18z',
})

// ---- the wish for his go-ahead ----

export const waitingAsk = (items: Item[]): Item | undefined => items.find((x) => x.kind === 'ask' && x.answer === 'waiting')

/** What an agent asks for, and the words on the buttons that answer it. */
export function askWords(ask: Pick<Item, 'tool'> | null | undefined) {
  const runs = !!ask && (ask.tool === 'Bash' || ask.tool === 'PowerShell')
  const edits = !!ask && ['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(ask.tool)
  return {
    runs, edits, what: runs ? 'asks to run a command' : edits ? 'asks to change a file' : 'asks to use ' + (ask ? ask.tool : ''),
    always: runs ? 'Always allow this command' : edits ? 'Always allow changes to this file' : 'Always allow this', deny: runs ? 'Don’t run it' : edits ? 'Don’t change it' : 'Don’t allow it',
  }
}

// ---- the plain terminal ----

export interface Line {
  no: string
  text: string
  fg: string
  gap: string
}

/** A line of a change as the node keeps it: its first character says what it is. */
export const diffOf = (lines: string[] | undefined) => (lines || []).map((l) => {
  const sign = l[0] === '+' ? '+' : l[0] === '-' ? '−' : ''
  const text = l.slice(1)
  return { no: '', sign, text, fg: sign === '+' ? GREEN : sign === '−' ? REDTEXT : text === '…' ? T4 : T3, bg: sign === '+' ? GTINT : sign === '−' ? RTINT : 'transparent' }
})

/**
 * A conversation as a plain terminal prints it: his lines after ">", every step on a line of its own, a change
 * under its Edit line, what the agent said, and a wish for his go-ahead that still waits. usedUpLine: what is
 * said when its subscription is used up, which is then what its last turn stopped on; nothing when it is not.
 */
export function rawOf(list: Item[], usedUpLine: string): Line[] {
  const out: Line[] = []
  const last = lastTurnOf(list)
  for (const it of list) {
    if (it.kind === 'me') {
      out.push({ no: '', text: '> ' + [it.text].concat((it.files || []).map((p) => '[' + base(p) + ']')).filter(Boolean).join(' '), fg: T1, gap: out.length ? '14px' : '0' })
    } else if (it.kind === 'turn') {
      for (const p of partsOf(it)) {
        for (const { step: x } of p.steps) {
          const edit = edited(x)
          out.push({ no: '', text: '  ' + (KINDS[x.word] || 'Run').padEnd(7) + x.text + (edit ? '  +' + x.added + ' −' + x.removed : ''), fg: T3, gap: '0' })
          if (edit) for (const d of diffOf(x.lines)) out.push({ no: '          ', text: (d.sign || ' ') + ' ' + d.text, fg: d.fg, gap: '0' })
        }
        if (p.text) out.push({ no: '', text: p.text, fg: T2, gap: '8px' })
      }
      const stopped = it.state === 'stopped' || it.state === 'failed'
      if (stopped && usedUpLine && it === last) out.push({ no: '', text: '  ' + usedUpLine, fg: REDTEXT, gap: '8px' })
      else if (stopped && it.error) out.push({ no: '', text: '  ' + it.error, fg: REDTEXT, gap: '8px' })
      else if (stopped) out.push({ no: '', text: '  ' + (it.state === 'failed' ? 'It did not finish' : 'Stopped'), fg: T4, gap: '8px' })
    } else if (it.kind === 'ask' && it.answer === 'waiting') {
      out.push({ no: '', text: '  Asks: ' + it.command, fg: REDTEXT, gap: '8px' })
    }
  }
  return out
}

// ---- its files, and what it changed ----

/** The files he gave the agent with his messages. */
export const givenIn = (items: Item[]): { at: number; path: string }[] => items.filter((i) => i.kind === 'me').flatMap((m) => (m.files || []).map((path) => ({ at: m.at, path })))

/** The files the agent wrote or changed, each once, with the last time. who: the model, where a turn does not say it. */
export function writtenIn(items: Item[], who: string): { at: number; who: string; path: string }[] {
  const wrote = new Map<string, { at: number; who: string; path: string }>()
  for (const turn of items.filter((i) => i.kind === 'turn')) {
    for (const p of turn.steps) if (p.file && (p.face === 'write' || edited(p))) wrote.set(p.file, { at: p.time || turn.at, who: turn.model || who, path: p.file })
  }
  return [...wrote.values()]
}

/** Rows under the day they belong to, the newest first. */
export function byDay<R>(rows: { at: number; row: R }[]): { name: string; files: R[] }[] {
  const days: { name: string; files: R[] }[] = []
  for (const x of [...rows].sort((a, b) => b.at - a.at)) {
    const name = dayLine(x.at)
    let day = days.find((d) => d.name === name)
    if (!day) { day = { name, files: [] }; days.push(day) }
    day.files.push(x.row)
  }
  return days
}

/** What a turn changed, file by file: all of it (part below 0), or what one of its messages did. */
export function changedIn(turn: Item, part: number, folder: string): Changed[] {
  const of = part < 0 ? turn.steps : (partsOf(turn)[part] || { steps: [] }).steps.map((x) => x.step)
  return changesOf(of, folder)
}

// ---- small behaviours of a conversation, wherever it is shown ----

/** What a screen remembers about its conversations between two drawings: a time or a number, by a key. */
export type Marks = Record<string, number>

/** Continue stands where Stop stood: a second press on Stop that lands just as it has stopped must not start it again. */
export const HALT_MS = 800

/** Notes when something came to a halt, and forgets it when it moves again. */
export function haltSeen(marks: Marks, key: string, halted: boolean, now = Date.now()): void {
  if (!halted) delete marks[key]
  else if (!marks[key]) marks[key] = now
}

/** Whether a press on Continue is meant: not within a moment of the halt. */
export const mayGoOn = (marks: Marks, key: string, now = Date.now()): boolean => now - (marks[key] || 0) >= HALT_MS

/** He is looking at it: an answer that arrives is seen at once. True the first time an answer is looked at; it is then to be told to the node. */
export function firstSight(marks: Marks, c: Pick<Conversation, 'id' | 'state' | 'updatedAt'>): boolean {
  if (c.state !== 'replied' || marks[c.id] === c.updatedAt) return false
  marks[c.id] = c.updatedAt
  return true
}

/** A message that waits until the agent has finished, as the line above the box says it. */
export const queuedText = (q: { text: string; files?: string[] }): string => [q.text].concat((q.files || []).map(base)).filter(Boolean).join(' · ')

/** His message as one line where there is little room: the names of the files he gave with it, then his words ("shot.png, plan.pdf: Make them match"). */
export const saidLine = (m: { text: string; files?: string[] }): string => [(m.files || []).map(base).join(', '), m.text].filter(Boolean).join(': ')

const NAME_PART = /[A-Za-z0-9_-]/

/**
 * The file an answer names, of these: the one its words name first, by the file's name, with or without the
 * folders before it. A name inside a longer name is not it ("shot.png" in "first-shot.png"). Nothing when the
 * answer names none of them.
 */
export function namedIn(text: string, paths: string[]): string {
  let found = ''
  let first = -1
  for (const path of paths) {
    const name = base(path)
    if (!name) continue
    for (let at = text.indexOf(name); at >= 0; at = text.indexOf(name, at + 1)) {
      const before = at > 0 ? text[at - 1] : ''
      const after = text[at + name.length] || ''
      // A point after it ends a sentence, unless the name goes on behind it ("shot.png.bak").
      const goesOn = NAME_PART.test(after) || (after === '.' && NAME_PART.test(text[at + name.length + 1] || ''))
      if (NAME_PART.test(before) || before === '.' || goesOn) continue
      if (first < 0 || at < first) { first = at; found = path }
      break
    }
  }
  return found
}

/** How many lines a box needs for what stands in it, when so many letters fit one line. */
export const linesOf = (draft: string, per: number): number => draft.split('\n').reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / per)), 0)

interface BoxKey {
  key: string
  shiftKey: boolean
  ctrlKey: boolean
  altKey: boolean
  preventDefault: () => void
  target: unknown
  nativeEvent?: { isComposing?: boolean }
}

/**
 * A key pressed in a box he writes to an agent in: Enter sends; the key for a new line makes one (Shift and
 * Enter make a line by themselves; any other key he chose for it is given the line here).
 */
export function boxKey(e: BoxKey | null | undefined, draft: string, write: (text: string) => void, send: () => void): void {
  if (!e || e.nativeEvent?.isComposing) return
  if (pressed(e, 'k_line')) {
    if (!(e.key === 'Enter' && e.shiftKey && !e.ctrlKey && !e.altKey)) {
      e.preventDefault()
      const el = e.target as { selectionStart: number; selectionEnd: number }
      write(draft.slice(0, el.selectionStart) + '\n' + draft.slice(el.selectionEnd))
    }
    return
  }
  if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); send() }
}

/**
 * Whether a paused agent goes on by itself when its tokens are back: what he said for this conversation alone,
 * then what he set for all of them, then its model, then its subscription. The node decides it by the same
 * four steps (Engine.cs, Resumes); here it is only shown. all: his setting for all conversations.
 */
export function resumesOf(c: Pick<Conversation, 'resume' | 'model'>, all: unknown, sub: Subscription | undefined): boolean {
  if (typeof c.resume === 'boolean') return c.resume
  if (all === false) return false
  const model = sub ? sub.models.find((m) => m.name === c.model) : undefined
  return (model ? model.resume : sub ? sub.resume : true) !== false
}
