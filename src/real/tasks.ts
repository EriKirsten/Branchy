/**
 * What ties his own agents to the tasks of a group. An agent on a task is a conversation of the node
 * that knows the task it is the work on. The hub is told only its outside (the model, where it
 * stands, one word, tokens and time), from here, whenever that changes. Nothing of what the agent
 * reads, writes or runs is kept by the hub. One thing passes through it, kept nowhere: what the other
 * people on the task may read of the agent, when one of them asks (passed.ts, theirs.ts).
 */
import { MAKERS, lettersOf } from './groups'
import { hub, type GroupTask, type TaskAgent } from './hub'
import { HubError, hubActions } from './hubClient'
import { say } from './nav'
import { actions, isThere, node, type Conversation, type Subscription } from './node'

/** A conversation that is the work on a task of a group. */
export const onTask = (c: Conversation) => !!c.group && !!c.groupTask

/** The group a conversation works in, when he is in it under the account that put it on the task. */
export const groupOf = (c: Conversation) => (mine(c) ? hub.getState().groups.find((g) => g.id === c.group) : undefined)

/**
 * Where a conversation is opened. One on a task opens the task with that agent of his in front (the frame shows a
 * conversation that is the work on a task as the task): a task can hold several agents of his, and each is its own row.
 */
export const hrefOf = (c: Conversation) => '#/conversation/' + c.id

/** The letter of its group beside a conversation that works in one, and what that letter says. */
export const markOf = (c: Conversation) => {
  const group = groupOf(c)
  return group ? lettersOf(group) : ''
}
export const inLabelOf = (c: Conversation) => {
  const group = groupOf(c)
  return group ? 'In ' + group.name : ''
}

/**
 * The maker of a subscription as a group knows makers. A model on his own computer (and the made-up
 * agent of Branchy Dev) is "local": nothing of the group goes to a maker through it.
 */
export function makerOf(s: Subscription | undefined): string {
  if (!s || s.kind === 'local' || s.kind === 'example') return 'local'
  return MAKERS.find((m) => m[1].toLowerCase() === s.maker.toLowerCase())?.[0] ?? ''
}

/** Whether a group lets a subscription's models work in it. */
export const allowedIn = (allow: Record<string, boolean> | undefined, s: Subscription | undefined) => {
  const maker = makerOf(s)
  return maker === 'local' || (!!maker && !!allow && !!allow[maker])
}

/** Where an agent stands, as the group is told it. */
export function standOf(c: Conversation): string {
  if (c.state === 'working') return 'working'
  if (c.state === 'approve' || c.state === 'asks') return 'asks'
  if (c.state === 'stopped' || c.state === 'limit' || c.state === 'failed') return c.state
  return c.last || c.workedMs ? 'done' : 'idle'
}

/** The outside of a conversation on a task: all the hub ever keeps of it. */
export function outsideOf(c: Conversation) {
  const sub = node.getState().subscriptions.find((s) => s.id === c.account)
  const state = standOf(c)
  return { id: c.id, model: c.model, maker: makerOf(sub), state, word: state === 'working' ? c.word : '', face: state === 'working' ? c.face : '', tokens: c.tokens ?? 0, seconds: Math.floor((c.workedMs ?? 0) / 1000) }
}

/** Tokens as the canvas writes them: 48k, 1.20M; a dash for none. */
export const tokWord = (tokens: number) => {
  const k = Math.round(tokens / 1000)
  return !tokens ? '—' : k < 1 ? '<1k' : k >= 1000 ? (k / 1000).toFixed(2) + 'M' : k + 'k'
}

/** Time at work as the canvas writes it: 12m, 1h 05m; a dash for none. */
export const timeWord = (seconds: number) => {
  const m = Math.round(seconds / 60)
  return !seconds ? '—' : m < 1 ? '<1m' : m >= 60 ? Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm' : m + 'm'
}

/** The one word under an agent that does not work: the canvas's own words. */
export const STAND_WORDS: Record<string, string> = { working: '', asks: 'Asks', done: 'Finished', idle: 'Not started', stopped: 'Stopped', limit: 'Paused', failed: 'Did not finish' }

/** The agents of a task, his own first, each person's in the order they were put there. */
export const agentsOf = (task: GroupTask): TaskAgent[] => task.agents ?? []

// ---- telling the hub ----

/** What the hub was last told of a conversation, so it is told only what changed. */
const sent = new Map<string, string>()
const toldAt = new Map<string, number>()
const waiting = new Map<string, ReturnType<typeof setTimeout>>()
/** His conversations on tasks as last seen: one that is deleted here goes from its task. */
const known = new Map<string, { group: string; task: string }>()
const restedFor = new Map<string, number>()
const askedGone = new Map<string, number>()
const opening = new Set<string>()
/** Conversations that are leaving their task this moment: the hub is told nothing more of them. */
const leaving = new Set<string>()

const busy = (c: Conversation) => c.state === 'working' || c.state === 'approve' || c.state === 'asks'
const mine = (c: Conversation) => onTask(c) && !!hub.getState().me && c.groupAs === hub.getState().me?.id

/** Puts a conversation's outside on its task now, and fails with the hub's own words when it may not be there. */
export async function putNow(c: Conversation) {
  const outside = outsideOf(c)
  await hubActions.putAgent(c.group as string, c.groupTask as string, outside)
  sent.set(c.id, JSON.stringify(outside))
  toldAt.set(c.id, Date.now())
  known.set(c.id, { group: c.group as string, task: c.groupTask as string })
}

/** The conversation leaves its task and stays, as one of his own. Work that is running is stopped first. */
async function letGo(c: Conversation) {
  sent.delete(c.id)
  known.delete(c.id)
  if (busy(c)) await actions.stop(c.id).catch(() => {})
  await actions.change(c.id, { offTask: true }).catch(() => {})
}

/** He takes his agent off a task: it goes from the hub, and the conversation stays among his terminals. */
export async function takeOff(c: Conversation) {
  // From here on nothing puts it back: the hub answers the removal with the task as it is now, without the agent.
  leaving.add(c.id)
  clearTimeout(waiting.get(c.id))
  waiting.delete(c.id)
  try {
    await hubActions.dropAgent(c.group as string, c.groupTask as string, c.id).catch((e) => {
      // It was not there any more: that is what he wanted.
      if (!(e instanceof HubError) || e.status !== 404) throw e
    })
    await letGo(c)
  } finally {
    leaving.delete(c.id)
  }
}

/** He deletes his agent: it goes from the task and from his terminals. The files in its folder stay. */
export async function deleteAgent(c: Conversation) {
  await takeOff(c)
  await actions.remove(c.id)
}

async function tell(id: string) {
  waiting.delete(id)
  const c = node.getState().conversations.find((x) => x.id === id)
  if (!c || !mine(c) || leaving.has(id) || hub.getState().state !== 'signedIn') return
  const outside = outsideOf(c)
  toldAt.set(id, Date.now())
  try {
    await hubActions.putAgent(c.group as string, c.groupTask as string, outside)
    sent.set(id, JSON.stringify(outside))
  } catch (e) {
    if (e instanceof HubError && (e.status === 404 || e.status === 403 || e.status === 400)) {
      // The task or the group is gone, he is no longer on it, or the group stopped allowing the model's maker.
      if (leaving.has(id)) return
      leaving.add(id)
      try {
        await letGo(c)
      } finally {
        leaving.delete(id)
      }
      say(e.message + '. “' + c.title + '” stays among your terminals')
    }
    // Anything else (the hub is away, too much at once) is tried again with the next change.
  }
}

/** Not more often than every two seconds for one conversation: a working agent changes its word many times. */
function soon(id: string) {
  if (waiting.has(id)) return
  const wait = Math.max(0, 2000 - (Date.now() - (toldAt.get(id) ?? 0)))
  waiting.set(id, setTimeout(() => void tell(id), wait))
}

function pass() {
  const h = hub.getState()
  const n = node.getState()
  if (h.state !== 'signedIn' || !h.me || !n.ready || n.lost) return
  // One that was deleted here has no agent on its task any more.
  for (const [id, at] of known) {
    // (Asked of the node's whole list: in another account of this Branchy it is not among the ones shown.)
    if (isThere(id)) continue
    known.delete(id)
    sent.delete(id)
    void hubActions.dropAgent(at.group, at.task, id).catch(() => {})
  }
  for (const c of n.conversations) {
    if (!mine(c) || leaving.has(c.id)) continue
    // The screen that made it tells the hub first; it is left alone for a moment.
    if (!sent.has(c.id) && !known.has(c.id) && Date.now() - c.createdAt < 5000) {
      setTimeout(pass, 5200)
      continue
    }
    known.set(c.id, { group: c.group as string, task: c.groupTask as string })
    const group = h.groups.find((g) => g.id === c.group)
    const tasks = h.tasks[c.group as string]
    if (group && !tasks) {
      if (!opening.has(group.id)) {
        opening.add(group.id)
        void hubActions.openTasks(group.id).finally(() => setTimeout(() => opening.delete(group.id), 30000))
      }
      continue
    }
    const task = tasks?.find((t) => t.id === c.groupTask)
    // Somebody paused the task: his agent on it rests.
    if (task && task.state === 'pause' && busy(c) && restedFor.get(c.id) !== task.movedAt) {
      restedFor.set(c.id, task.movedAt)
      void actions.stop(c.id).catch(() => {})
    }
    const now = JSON.stringify(outsideOf(c))
    const same = sent.get(c.id) === now && !!task && agentsOf(task).some((a) => a.owner === h.me?.id && a.id === c.id)
    if (same) continue
    // It looks gone from here (no such group, no such task): the hub is asked, and only its answer counts. Not more than twice a minute.
    if (sent.get(c.id) === now && (!group || !task)) {
      if (Date.now() - (askedGone.get(c.id) ?? 0) < 30000) continue
      askedGone.set(c.id, Date.now())
    }
    soon(c.id)
  }
}

/** Starts telling the hub of his agents on tasks. Returns what ends it. */
export function startTasks() {
  const undo = [node.subscribe(pass), hub.subscribe(pass)]
  pass()
  return () => undo.forEach((u) => u())
}
