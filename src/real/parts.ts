/**
 * A turn of an agent as it happened: it works, says something, works again, says something again.
 * The node keeps one text and one list of steps; each step knows how much of the text stood when it began,
 * and the turn knows where a new message begins. From that the turn is cut into its messages, each with
 * the steps the agent took before it.
 */
import type { Item, Step } from './node'

export interface Part {
  /** The steps taken before this was said, each with its place among all steps of the turn. */
  steps: { step: Step; k: number }[]
  /** What it said then. Empty for steps nothing was said after. */
  text: string
  /** How long those steps took, or null when that is not known (no steps, or the turn still runs). */
  ms: number | null
  /** When it began to say this (ms), or null when the node did not keep that. */
  at: number | null
}

/** What a step was, said afterwards: for one, and for several ("#" is their number). */
const DID: Record<string, [string, string]> = {
  'Reading…': ['read a file', 'read # files'], 'Searching…': ['searched', 'searched # times'], 'Fetching…': ['fetched a page', 'fetched # pages'],
  'Editing…': ['edited a file', 'edited # files'], 'Writing…': ['wrote a file', 'wrote # files'], 'Running…': ['ran a command', 'ran # commands'],
  'Testing…': ['ran the tests', 'ran the tests # times'], 'Building…': ['built it', 'built it # times'], 'Planning…': ['planned', 'planned'], 'Thinking…': ['thought', 'thought'],
}
const QUIET = ['Planning…', 'Thinking…']
const ON_FILES = ['Reading…', 'Editing…', 'Writing…']

/**
 * What the agent did in some steps, as one short line: "Read 2 files, searched, ran a command and 3 more".
 * The kinds stand in the order they came, three at most; thinking and planning are named only when nothing else was done.
 */
export function didOf(steps: Step[]): string {
  const groups: { word: string; steps: Step[] }[] = []
  for (const step of steps) {
    const word = DID[step.word] ? step.word : 'Running…'
    const group = groups.find((g) => g.word === word)
    if (group) group.steps.push(step)
    else groups.push({ word, steps: [step] })
  }
  const loud = groups.filter((g) => !QUIET.includes(g.word))
  const named = (loud.length ? loud : groups.slice(0, 1)).map((g) => {
    // The same file read or edited three times is one file.
    const n = ON_FILES.includes(g.word) ? new Set(g.steps.map((x) => x.file || x.text)).size : g.steps.length
    return { text: n === 1 ? DID[g.word][0] : DID[g.word][1].replace('#', String(n)), steps: g.steps.length }
  })
  const first = named.slice(0, 3)
  const more = named.slice(3).reduce((a, g) => a + g.steps, 0)
  const line = first.map((g) => g.text).join(', ') + (more ? ' and ' + more + ' more' : '')
  return line ? line[0].toUpperCase() + line.slice(1) : ''
}

export function partsOf(turn: Item): Part[] {
  const text = turn.text || ''
  const at = (n: number | undefined) => Math.max(0, Math.min(text.length, n || 0))
  const marks = [...new Set([0, ...turn.steps.map((x) => at(x.said)), ...(turn.cuts || []).map(at)])].sort((a, b) => a - b)
  const parts: Part[] = []
  let waiting: { step: Step; k: number }[] = []
  marks.forEach((from, i) => {
    turn.steps.forEach((step, k) => { if (at(step.said) === from) waiting.push({ step, k }) })
    const to = i + 1 < marks.length ? marks[i + 1] : text.length
    const said = text.slice(from, to).trim()
    if (!said) return
    const told = (turn.says || []).find((x) => x.from >= from && x.from < Math.max(to, from + 1))
    parts.push({ steps: waiting, text: said, ms: null, at: told ? told.at : null })
    waiting = []
  })
  if (waiting.length) parts.push({ steps: waiting, text: '', ms: null, at: null })

  // The steps of a part began with its first step and ended when the next part's steps began, or with the turn.
  const began = parts.map((p, i) => (i === 0 ? turn.at : p.steps.length ? p.steps[0].step.time || 0 : 0))
  parts.forEach((p, i) => {
    if (!p.steps.length || !began[i]) return
    const end = began.slice(i + 1).find((t) => t > 0) || turn.endedAt
    if (end && end >= began[i]) p.ms = end - began[i]
  })
  return parts
}

/** A file an agent changed, with everything it changed in it. */
export interface Changed {
  path: string
  /** The path as it is said inside the folder the agent works in. */
  rel: string
  added: number
  removed: number
  /** The changed lines as the node keeps them: each begins with "+", "-" or a space. */
  lines: string[]
}

/** A file's path as it is said inside the folder the agent works in: "~/Branchy/x" holds "/home/name/Branchy/x/a.py" as "a.py". */
export function relOf(folder: string, path: string): string {
  const p = String(path || '')
  const f = String(folder || '').replace(/\/+$/, '')
  const home = /^\/home\/[^/]+\//.exec(p)
  if (!f || f === '~') return home ? p.slice(home[0].length) : p
  if (f.startsWith('~/')) {
    const rest = home ? p.slice(home[0].length) : ''
    const tail = f.slice(2) + '/'
    return home && rest.startsWith(tail) ? rest.slice(tail.length) : p
  }
  return p.startsWith(f + '/') ? p.slice(f.length + 1) : p
}

/** The files some steps changed, each once, in the order they were first touched. A file changed twice holds both changes. */
export function changesOf(steps: Step[], folder: string): Changed[] {
  const found = new Map<string, Changed>()
  for (const x of steps || []) {
    if (!x || !x.lines || !x.lines.length) continue
    const path = x.file || x.text
    const f = found.get(path) || { path, rel: relOf(folder, path), added: 0, removed: 0, lines: [] }
    if (f.lines.length) f.lines.push(' …')
    f.lines.push(...x.lines)
    f.added += x.added || 0
    f.removed += x.removed || 0
    found.set(path, f)
  }
  return [...found.values()]
}
