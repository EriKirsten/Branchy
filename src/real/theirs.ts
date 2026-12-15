/**
 * Reading the agents another person has on a task he is on too, and letting his own be read.
 *
 * An agent runs on its owner's computer, and only that Branchy has what it said. So the window that wants to read
 * asks the hub; the hub asks the owner's windows; one of them builds what may be read from its node (passed.ts, the
 * one place that decides what that is) and gives it to the hub, which hands it to the window that asked and keeps
 * none of it (the hub's TaskReads.cs). Nothing is kept here either beyond the window: what was read is held in
 * memory while Branchy is open, and is asked for again whenever a screen opens it.
 *
 * It follows along without asking in a circle: a screen that reads asks again only when the hub says something of
 * that person's agents on that task changed (where one stands, its word: tasks.ts tells that already) or that the
 * person came or went, and not more often than every few seconds.
 */
import { createStore } from 'zustand/vanilla'
import { hub } from './hub'
import { HubError, hubActions, onReadWord, type ReadWord } from './hubClient'
import { say } from './nav'
import { actions, node } from './node'
import { passedOf, readPassed, type Own, type PassedAgent } from './passed'
import { agentsOf } from './tasks'

/** What this window has of one person's agents on one task. */
export interface Their {
  /** asking: nothing is here yet. here: what was passed on. away: no window of theirs answered. */
  state: 'asking' | 'here' | 'away'
  agents: PassedAgent[]
}

export const theirs = createStore<{ reads: Record<string, Their> }>(() => ({ reads: {} }))

/** Not more often than this for one person on one task (ms). */
export const AGAIN_MS = 4000
/** How long this window waits for the hub's word after it asked (ms): longer than the hub waits for an answer. */
const WAIT_MS = 15000
const TRIES_MOST = 3

interface Watch {
  group: string
  task: string
  person: string
  /** What the hub said of their agents there when this window last asked. */
  asked: string
  askedAt: number
  /** The ask that is on its way, or nothing. */
  ask: string
  busy: boolean
  timer?: ReturnType<typeof setTimeout>
  wait?: ReturnType<typeof setTimeout>
  tries: number
}

const watches = new Map<string, Watch>()
const byAsk = new Map<string, string>()
/** The hub's words for asks this window does not know yet: an answer can be here before the hub's "asked" is. */
const early = new Map<string, Extract<ReadWord, { type: 'agentsRead' }>>()

export const theirKey = (task: string, person: string) => task + ':' + person

/** What this window has of a person's agents on a task, or nothing when it never asked. */
export const theirOf = (task: string, person: string): Their | undefined => theirs.getState().reads[theirKey(task, person)]

const put = (key: string, their: Their | null) => {
  const reads = { ...theirs.getState().reads }
  if (their) reads[key] = their
  else delete reads[key]
  theirs.setState({ reads })
}

/** What the hub says of a person's agents on a task this moment: it changes when one of them does, and when the person comes or goes. */
function standing(group: string, task: string, person: string): string {
  const h = hub.getState()
  const found = (h.tasks[group] || []).find((t) => t.id === task)
  const who = h.people.find((p) => p.id === person)
  return (who && who.online ? 'on' : 'off') + '|' + (found ? agentsOf(found).filter((a) => a.owner === person).map((a) => a.id + ':' + a.at).join(',') : '')
}

function done(w: Watch) {
  clearTimeout(w.wait)
  if (w.ask) byAsk.delete(w.ask)
  w.ask = ''
  w.busy = false
}

async function ask(key: string) {
  const w = watches.get(key)
  if (!w) return
  w.timer = undefined
  if (w.busy) return
  w.busy = true
  w.asked = standing(w.group, w.task, w.person)
  w.askedAt = Date.now()
  if (!theirOf(w.task, w.person)) put(key, { state: 'asking', agents: [] })
  try {
    const said = await hubActions.readAgents(w.group, w.task, w.person)
    if (said.state === 'away') {
      done(w)
      w.tries = 0
      put(key, { state: 'away', agents: [] })
      return
    }
    w.ask = said.id
    byAsk.set(said.id, key)
    // The hub's word did not come (the connection to it broke meanwhile): it is asked once more.
    w.wait = setTimeout(() => { done(w); again(key, '') }, WAIT_MS)
    const here = early.get(said.id)
    early.delete(said.id)
    if (here) arrived(here)
  } catch (e) {
    done(w)
    // They have no agent there any more, or he is not on the task: there is nothing to read.
    if (e instanceof HubError && (e.status === 404 || e.status === 403 || e.status === 400)) { put(key, null); watches.delete(key); return }
    again(key, e instanceof HubError ? e.message : '')
  }
}

/** An ask that did not get through (this window is not connected to the hub yet, too many at once) is tried again a few times. */
function again(key: string, why: string) {
  const w = watches.get(key)
  if (!w || w.timer) return
  w.tries += 1
  // After that it waits for the next change, and he is told why in the hub's own words.
  if (w.tries > TRIES_MOST) { if (why) say(why); return }
  w.timer = setTimeout(() => void ask(key), AGAIN_MS)
}

/**
 * A screen reads a person's agents on a task: called whenever it draws them. Asks when this window has never asked,
 * when `fresh` (the screen has just opened them), or when the hub said since that something of them changed; never
 * more often than every few seconds, and never by itself.
 */
export function readTheirs(group: string, task: string, person: string, fresh = false) {
  const key = theirKey(task, person)
  let w = watches.get(key)
  if (!w) {
    w = { group, task, person, asked: '', askedAt: 0, ask: '', busy: false, tries: 0 }
    watches.set(key, w)
    fresh = true
  }
  if (!fresh && w.asked === standing(group, task, person)) return
  w.tries = 0
  // One is on its way or waits already: when it is back, what changed meanwhile is asked for.
  if (w.busy || w.timer) return
  w.timer = setTimeout(() => void ask(key), Math.max(0, AGAIN_MS - (Date.now() - w.askedAt)))
}

function arrived(word: Extract<ReadWord, { type: 'agentsRead' }>) {
  const key = byAsk.get(word.ask)
  const w = key ? watches.get(key) : undefined
  if (!key || !w || w.ask !== word.ask) {
    if ([...watches.values()].some((x) => x.busy && !x.ask)) early.set(word.ask, word)
    return
  }
  done(w)
  w.tries = 0
  const passed = word.state === 'here' ? readPassed(word.data) : null
  put(key, passed ? { state: 'here', agents: passed.agents } : { state: 'away', agents: [] })
  // Something of them changed while this was on its way: once more, in a moment.
  if (w.asked !== standing(w.group, w.task, w.person) && !w.timer) w.timer = setTimeout(() => void ask(key), AGAIN_MS)
}

// ---- his own agents, read by somebody else on the task ----

/**
 * Somebody on a task asks to read his agents there. This window answers when its node has them: with what
 * passed.ts lets pass of the agents the task shows as his, read from the node this moment. A window whose node
 * has none of them says nothing: another window of his may have them.
 */
async function answer(word: Extract<ReadWord, { type: 'agentsAsked' }>) {
  const me = hub.getState().me
  if (!me || !node.getState().ready) return
  if (!hub.getState().tasks[word.group]) await hubActions.openTasks(word.group)
  const task = (hub.getState().tasks[word.group] || []).find((t) => t.id === word.task)
  if (!task) return
  const owns: Own[] = []
  for (const agent of agentsOf(task).filter((a) => a.owner === me.id)) {
    const known = node.getState().conversations.find((c) => c.id === agent.id && c.group === word.group && c.groupTask === word.task && c.groupAs === me.id)
    if (!known) continue
    const c = await actions.read(known.id)
    if (!c || c.groupTask !== word.task) continue
    owns.push({ id: c.id, model: c.model, leads: !!c.leads, folder: c.folder, items: node.getState().items[c.id] || [] })
  }
  if (!owns.length) return
  // Somebody else of his windows was faster, or nobody waits any more: both are fine.
  await hubActions.answerRead(word.ask, passedOf(owns)).catch(() => {})
}

/** Starts reading and being read. Returns what ends it. */
export function startTheirs() {
  onReadWord((word) => {
    if (word.type === 'agentsAsked') void answer(word).catch(() => {})
    else arrived(word)
  })
  // Another account in this window: what the one before read is not his.
  let who = hub.getState().me?.id ?? ''
  const off = hub.subscribe((h) => {
    const now = h.me?.id ?? ''
    if (now === who) return
    who = now
    for (const w of watches.values()) { clearTimeout(w.timer); done(w) }
    watches.clear()
    byAsk.clear()
    early.clear()
    theirs.setState({ reads: {} })
  })
  return () => {
    off()
    onReadWord(() => {})
  }
}
