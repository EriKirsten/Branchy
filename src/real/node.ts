/**
 * The node as the screens see it: what it keeps (conversations, settings, subscriptions), kept in
 * step through its stream of changes, and everything the screens can ask of it.
 * Inside the window, the window says where the node is and gives the page its secret. In a browser
 * during development it is the service program started alone, on port 5311.
 */
import { createStore } from 'zustand/vanilla'
import { dropUnsent } from './drafts'
import type { UsedWindow } from './meter'
import { anyOld, mineOf, ownSkills, ownSubscriptions, skillsOf, subscriptionsOf, withMine, withSeen } from './owned'

export interface Step {
  id: string
  face: string
  word: string
  text: string
  file: string
  added: number
  removed: number
  lines: string[]
  output: string
  done: boolean
  /** How much of the turn's text stood when this step began. A turn kept before the node knew this has none. */
  said?: number
  /** When it began (ms). */
  time?: number
}

export interface Item {
  id: string
  seq: number
  /** offer: a lead wants to add an agent (model, account, why; the text is the job). question: a lead asks him (the text, for whom, the answers to choose from). */
  kind: 'me' | 'turn' | 'ask' | 'note' | 'offer' | 'question'
  at: number
  text: string
  files: string[]
  model: string
  state: 'working' | 'done' | 'stopped' | 'failed' | ''
  endedAt: number
  steps: Step[]
  /** Where in the text a new message of the agent begins. */
  cuts?: number[]
  /** When each message of the agent began: where in the text it begins, and the time (ms). */
  says?: { from: number; at: number }[]
  /** The agent's own list of what it is going to do, as it last wrote it. */
  plan?: { text: string; state: 'todo' | 'doing' | 'done' }[]
  /** On a message of his: the conversations he connected since the message before. */
  reads?: { id: string; title: string; model: string }[]
  error: string
  tool: string
  command: string
  answer: 'waiting' | 'allowed' | 'denied' | 'answered' | ''
  /** On a message that is not his: the model of the lead that gave this job. */
  by?: string
  account?: string
  why?: string
  for?: string
  options?: string[]
  many?: boolean
}

export interface Conversation {
  id: string
  title: string
  tool: string
  model: string
  account: string
  effort: string
  mode: string
  folder: string
  pinned: boolean
  createdAt: number
  updatedAt: number
  state: 'rest' | 'working' | 'approve' | 'asks' | 'replied' | 'stopped' | 'limit' | 'failed'
  word: string
  face: string
  step: string
  last: string
  workingSince: number
  /** His messages it has not read yet. given: the agent has it and reads it after the step it is at; otherwise it is kept for when it finishes. */
  queue: { id: string; text: string; files: string[]; given?: boolean }[]
  reads: string[]
  /** Of those, the ones a message of his already carries. */
  readsTold?: string[]
  limitUntil: number
  /** Whether it goes on by itself when the tokens are back, where he said so for it alone; nothing: as its model is set. */
  resume?: boolean | null
  /** He chose to wait for the used-up subscription. */
  waits?: boolean
  /** Branchy was closed under it and he is asked whether it goes on: "work" (it was working) or "wait" (its subscription came back meanwhile). */
  cut?: string
  /** The account whose conversation it is (its id on its hub); nothing while it is from before (owned.ts). */
  owner?: string
  /** The task of a group it is the work on (the hub's ids of both), or nothing. */
  group?: string
  groupTask?: string
  /** The account on the hub that put it there. */
  groupAs?: string
  /** What that task is, as the agent was told it. */
  brief?: string
  /** It leads other agents of his on its task: the models it may bring in, and whether it asks him first. */
  leads?: boolean
  may?: { model: string; account: string }[]
  mayAsk?: boolean
  /** The lead it works under (that conversation's id), and what the lead last gave it to do. */
  under?: string
  job?: string
  /** What its turns took so far: tokens as far as the tool says them, and the time it was at work. */
  tokens?: number
  workedMs?: number
}

export interface OwnedModel {
  name: string
  on: boolean
  own: string
  resume: boolean
  /** What the tool calls it, for a model Branchy learned from the tool. */
  id?: string
  /** The room a model on this computer takes. */
  size?: string
}

export interface Subscription {
  id: string
  maker: string
  tool: string
  kind: 'subscription' | 'key' | 'local' | 'example'
  /** The account whose subscription or key it is; nothing for what is the computer's, and for a sign-in nobody took yet (owned.ts). */
  owner?: string
  /** The end of a key, so he knows which one it is. */
  tail?: string
  plan: string
  name: string
  home: string
  resume: boolean
  models: OwnedModel[]
  signedIn: boolean | null
  /** How full it is in percent: the fuller of its windows that still runs; -1 when the tool has not said. */
  used: number
  resetsAt: number
  /** Its windows, as far as its tool said them (meter.ts). */
  windows?: UsedWindow[]
}

export interface Maker {
  name: string
  tool: string
  plan: string
  models: { name: string; id: string }[]
  answers: boolean
}

export interface Schedule {
  id: string
  /** Days of the week, Monday is 0; empty when it runs once on a date. */
  days: number[]
  /** 2026-12-04, or empty. */
  date: string
  times: string[]
  what: string
  model: string
  account: string
  /** The account that set it up; nothing while it is from before (owned.ts). */
  owner?: string
  on: boolean
  ranAt: number
  conversation: string
}

/** A skill of his: the name he calls it by after a slash (letters and dashes), and its text. */
export interface Skill {
  id: string
  name: string
  text: string
  at: number
  /** One that comes with Branchy: it cannot be changed or deleted. */
  locked?: boolean
  /** The account whose skill it is; nothing for one of Branchy's (owned.ts). */
  owner?: string
}

/** A file beside a prompt of a kit: the node keeps it under this id. */
export interface KitFile {
  id: string
  name: string
  size: number
}

/** One agent of a kit: its model, the subscription it runs on (or nothing: the first that has it), what it is told first, its effort, and the files that go with it. */
export interface KitAgent {
  model: string
  account: string
  prompt: string
  effort: string
  files?: KitFile[]
}

/** A kit of his: a team of agents set up once, to start a task from. */
export interface Kit {
  id: string
  name: string
  what: string
  agents: KitAgent[]
  /** Which agent leads the others (its place in the list), or -1: each on its own. */
  lead: number
  /** The names of his skills its agents get with their first message. */
  skills: string[]
  /** The tasks it starts with, one line each. */
  tasks: string[]
  at: number
  /** The account whose kit it is; nothing while it is from before (owned.ts). */
  owner?: string
}

/** One thing on a studio: a file of the conversation (its path there), and where it lies. */
export interface StudioThing {
  path: string
  x: number
  y: number
  /** False when its file is gone from the folder: it keeps its place and is not shown. */
  lies: boolean
  at: number
  /** He removed it and its file lies outside the conversation's folder: the file stays where it is, and it is not shown. */
  off?: boolean
  /** The folder it lies in, from the conversation's folder: '' is that folder itself. */
  in?: string
  /** It is a folder: he goes into it. */
  folder?: boolean
  /** A file: when it was last written (ms). One that was changed is read anew. */
  changed?: number
  /** A folder: how many things lie in it, counted to 999. */
  holds?: number
}

/** A note he wrote on a studio: its words, where it lies and how large it is. */
export interface StudioNote {
  id: string
  text: string
  x: number
  y: number
  w: number
  h: number
  at: number
  /** The folder he wrote it in, from the conversation's folder: '' is that folder itself. */
  in?: string
}

/** The studio of a conversation: what lies in its folder, level by level, each thing at a place. */
export interface Studio {
  conversation: string
  at: number
  changedAt: number
  things: StudioThing[]
  notes: StudioNote[]
}

export interface Sharing {
  on: boolean
  addresses: string[]
  problem: string
}

export interface NodeState {
  /** False until the node answered the first time. */
  ready: boolean
  /** True while the node cannot be reached. */
  lost: boolean
  dev: boolean
  settings: Record<string, unknown>
  /** Whether other computers may use the hub of this computer, the addresses they type, and what stands in the way. */
  sharing: Sharing
  /** The conversations of the account that is signed in, and below its subscriptions, schedules, skills, kits and studios (owned.ts). */
  conversations: Conversation[]
  /** The items of the conversations that were opened. */
  items: Record<string, Item[]>
  subscriptions: Subscription[]
  makers: Maker[]
  schedules: Schedule[]
  skills: Skill[]
  kits: Kit[]
  /** The studios of his conversations; a conversation without one is not in the list. */
  studios: Studio[]
  version: string
  /** Models that are loading into the program that runs models on this computer. */
  pulls: { name: string; percent: number; size: string }[]
  /** A sign-in the node did not take (the account is here already), with why. */
  refused: { id: string; why: string } | null
}

interface Injected {
  url: string
  token: string
}
// (Read without a window too, so what is built on this file can be tried by a test.)
const injected = typeof window === 'undefined' ? undefined : (window as unknown as { branchyService?: Injected }).branchyService
const base = injected?.url ?? 'http://127.0.0.1:5311'
const token = injected?.token ?? ''
const headers: Record<string, string> = { 'content-type': 'application/json', ...(token ? { 'x-branchy-token': token } : {}) }

export const nodeUrl = base
export const nodeToken = token

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(problem?.error ?? 'The service answered ' + response.status)
  }
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

export const node = createStore<NodeState>(() => ({ ready: false, lost: false, dev: false, settings: {}, sharing: { on: false, addresses: [], problem: '' }, conversations: [], items: {}, subscriptions: [], makers: [], schedules: [], skills: [], kits: [], studios: [], version: '', pulls: [], refused: null }))

const byRecent = (list: Conversation[]) => [...list].sort((a, b) => b.updatedAt - a.updatedAt)

// ---- whose is what (owned.ts): the node hands over the conversations, schedules, studios, skills, kits and
// subscriptions of every account that uses this Branchy; the store shows the ones of the account that is signed in.
let who = ''
let takes = false
let taking = false
let everything: Conversation[] = []
let everySchedule: Schedule[] = []
let everyStudio: Studio[] = []
let everySkill: Skill[] = []
let everyKit: Kit[] = []
let everySubscription: Subscription[] = []

/** Puts into the store what the account that is signed in sees. */
function show() {
  const s = node.getState()
  const conversations = byRecent(mineOf(everything, who))
  const shown = new Set(conversations.map((c) => c.id))
  // A list that did not change stays the list it was: a screen that watches it is not told of a change.
  const kept = <T,>(before: T[], now: T[]) => (before.length === now.length && before.every((x, i) => x === now[i]) ? before : now)
  node.setState({
    conversations,
    schedules: kept(s.schedules, mineOf(everySchedule, who)),
    studios: kept(s.studios, everyStudio.filter((x) => shown.has(x.conversation))),
    skills: kept(s.skills, skillsOf(everySkill, who)),
    kits: kept(s.kits, mineOf(everyKit, who)),
    subscriptions: kept(s.subscriptions, subscriptionsOf(everySubscription, who)),
  })
}

/** What was made before conversations knew their account becomes this account's, when it is the one that takes it. */
function takeOld() {
  if (!who || !takes || taking || !node.getState().ready || !anyOld(everything, everySchedule, ownSkills(everySkill), everyKit, ownSubscriptions(everySubscription))) return
  taking = true
  // The node answers with a change for each one, and those bring them into the lists.
  void call('POST', '/api/owned/take', { owner: who }).catch(() => {}).finally(() => { taking = false })
}

/**
 * Says which account is signed in ('' for none), and whether it takes what is left from before conversations
 * knew their account. Called before the hub's store names the account, so nobody sees the new account with
 * the lists of the one before.
 */
export function asAccount(account: string, takesOld = false) {
  takes = !!account && takesOld
  if (account !== who) {
    who = account
    show()
  }
  takeOld()
}

/** Whether the node has a conversation, whoever's it is. */
export const isThere = (id: string) => everything.some((c) => c.id === id)

/** How many agents are at work on this computer, of every account: what a restart of Branchy stops. */
export const atWorkHere = () => everything.filter((c) => c.state === 'working' || c.state === 'approve').length

type Change =
  | { type: 'conversation'; conversation: Conversation }
  | { type: 'item'; conversation: string; item: Item }
  | { type: 'removed'; id: string }
  | { type: 'settings'; settings: Record<string, unknown> }
  | { type: 'sharing'; sharing: Sharing }
  | { type: 'subscriptions'; subscriptions: Subscription[] }
  | { type: 'schedules'; schedules: Schedule[] }
  | { type: 'skills'; skills: Skill[] }
  | { type: 'kits'; kits: Kit[] }
  | { type: 'studios'; studios: Studio[] }
  | { type: 'pull'; name: string; percent: number; size?: string; done?: boolean; error?: string }
  | { type: 'signInRefused'; id: string; why: string }

function take(change: Change) {
  const s = node.getState()
  switch (change.type) {
    case 'conversation':
      everything = [change.conversation, ...everything.filter((c) => c.id !== change.conversation.id)]
      show()
      // One that names no account (a schedule from before made it) goes the way of the others from before.
      if (!change.conversation.owner) takeOld()
      break
    case 'item': {
      const known = s.items[change.conversation]
      if (!known) break
      const at = known.findIndex((i) => i.id === change.item.id)
      // Kept in the order of their places. A turn can move to a later place: when its agent read a message of his before it had said anything.
      const next = (at >= 0 ? known.map((i, k) => (k === at ? change.item : i)) : [...known, change.item]).sort((a, b) => a.seq - b.seq)
      node.setState({ items: { ...s.items, [change.conversation]: next } })
      break
    }
    case 'removed': {
      const items = { ...s.items }
      delete items[change.id]
      everything = everything.filter((c) => c.id !== change.id)
      node.setState({ items })
      show()
      // What he had written to it and not sent goes with it.
      dropUnsent((place) => place === 'conv:' + change.id || place === 'work:' + change.id || place === 'studio:' + change.id)
      break
    }
    case 'settings':
      node.setState({ settings: change.settings })
      break
    case 'sharing':
      node.setState({ sharing: change.sharing })
      break
    case 'subscriptions':
      everySubscription = change.subscriptions
      show()
      // A sign-in the node found on this computer is nobody's yet: it goes the way of the others from before.
      takeOld()
      break
    case 'schedules':
      everySchedule = change.schedules
      show()
      break
    case 'skills':
      everySkill = change.skills
      show()
      break
    case 'kits':
      everyKit = change.kits
      show()
      break
    case 'studios':
      everyStudio = change.studios
      show()
      break
    case 'pull': {
      const rest = s.pulls.filter((p) => p.name !== change.name)
      node.setState({ pulls: change.done ? rest : rest.concat({ name: change.name, percent: change.percent, size: change.size ?? '' }) })
      if (change.done && change.error) pullFailed(change.name, change.error)
      break
    }
    case 'signInRefused':
      node.setState({ refused: { id: change.id, why: change.why } })
      break
  }
}

/** Set by the screens: a model that did not load is told to him. */
let pullFailed: (name: string, why: string) => void = () => {}
export const onPullFailed = (tell: (name: string, why: string) => void) => {
  pullFailed = tell
}

let socket: WebSocket | null = null
let started = false

async function load() {
  const state = await call<Omit<NodeState, 'ready' | 'lost' | 'items' | 'pulls' | 'refused'>>('GET', '/api/state')
  // What is open stays open across a reconnect: its items are fetched again. That is not him looking at them: an
  // answer he has not seen keeps its mark (the screen that shows a conversation says "seen" itself).
  const open = Object.keys(node.getState().items)
  everything = state.conversations
  everySchedule = state.schedules ?? []
  everyStudio = state.studios ?? []
  everySkill = state.skills ?? []
  everyKit = state.kits ?? []
  everySubscription = state.subscriptions ?? []
  const before = node.getState()
  // What is an account's is put in by show(): until then the lists stay as they were, never those of every account.
  node.setState({ ...state, skills: before.skills, kits: before.kits, subscriptions: before.subscriptions, studios: before.studios, schedules: before.schedules, conversations: before.conversations, ready: true, lost: false })
  show()
  takeOld()
  // A conversation that was deleted while Branchy was closed takes what he had written to it along.
  const there = new Set(state.conversations.map((c) => c.id))
  dropUnsent((place) => (place.startsWith('conv:') && !there.has(place.slice(5))) || (place.startsWith('studio:') && !there.has(place.slice(7))) || (place.startsWith('work:') && !place.startsWith('work:task:') && !there.has(place.slice(5))))
  for (const id of open) void actions.read(id)
}

function listen() {
  socket = new WebSocket(base.replace(/^http/, 'ws') + '/api/events' + (token ? '?token=' + encodeURIComponent(token) : ''))
  socket.onmessage = (event) => take(JSON.parse(event.data as string) as Change)
  socket.onclose = () => {
    node.setState({ lost: true })
    setTimeout(() => void connect(), 1500)
  }
}

async function connect() {
  try {
    await load()
    listen()
  } catch {
    node.setState({ lost: true })
    setTimeout(() => void connect(), 2000)
  }
}

/** Starts talking to the node. Safe to call more than once. */
export function startNode() {
  if (started) return
  started = true
  void connect()
}

/** A studio as the node just answered it stands among the others at once; the node's own word follows. */
function keepStudio(studio: Studio): Studio {
  everyStudio = [...everyStudio.filter((s) => s.conversation !== studio.conversation), studio]
  show()
  return studio
}

export const actions = {
  /**
   * Fetches a conversation's items. An answer he has not seen stays unseen: for an agent he is not
   * reading this moment, and for what is fetched again after the connection came back.
   */
  async read(id: string): Promise<Conversation | null> {
    try {
      const found = await call<{ conversation: Conversation; items: Item[] }>('GET', '/api/conversations/' + id)
      node.setState({ items: { ...node.getState().items, [id]: found.items } })
      return found.conversation
    } catch {
      // It was deleted meanwhile.
      return null
    }
  },
  /** Fetches a conversation's items and marks an unseen answer as seen: he opened it. */
  async open(id: string): Promise<void> {
    const found = await actions.read(id)
    if (found && found.state === 'replied') await call('POST', '/api/conversations/' + id + '/seen').catch(() => {})
  },
  seen: (id: string) => call<void>('POST', '/api/conversations/' + id + '/seen').catch(() => {}),
  create: (request: { tool?: string; model?: string; account?: string; effort?: string; mode?: string; folder?: string; title?: string; group?: string; groupTask?: string; groupAs?: string; brief?: string; leads?: boolean; may?: { model: string; account: string }[]; mayAsk?: boolean }) =>
    // A conversation is the account's that makes it.
    call<Conversation>('POST', '/api/conversations', { ...request, owner: who }),
  change: (id: string, change: Partial<Pick<Conversation, 'title' | 'pinned' | 'model' | 'account' | 'effort' | 'mode' | 'folder' | 'reads'>> & { offTask?: boolean; resume?: boolean; waits?: boolean; cut?: ''; under?: string }) =>
    call<Conversation>('PATCH', '/api/conversations/' + id, change),
  remove: (id: string) => call<void>('DELETE', '/api/conversations/' + id),
  send: (id: string, text: string, files: string[] = [], queue = false) => call<void>('POST', '/api/conversations/' + id + '/messages', { text, files, queue }),
  takeQueued: (id: string, queued: string, now: boolean) => call<void>('POST', '/api/conversations/' + id + '/queue/' + queued + (now ? '?now=true' : '')),
  answer: (id: string, ask: string, allow: boolean, always = false) => call<void>('POST', '/api/conversations/' + id + '/answer', { ask, allow, always }),
  /** A lead asked to add an agent: his yes or no. */
  offer: (id: string, item: string, allow: boolean) => call<void>('POST', '/api/conversations/' + id + '/offer', { item, allow }),
  /** A lead asked him something: his answer, which is his next message to it. */
  reply: (id: string, item: string, text: string) => call<void>('POST', '/api/conversations/' + id + '/reply', { item, text }),
  /** Opens a file of a conversation on his computer: how is open, with (he chooses the program) or reveal (shown in its folder). */
  openFile: (id: string, path: string, how: 'open' | 'with' | 'reveal') => call<void>('POST', '/api/conversations/' + id + '/open', { path, how }),
  /** A file he opened with Branchy from Windows: in its program, with a program he chooses, or shown in its folder. */
  openOutside: (path: string, how: 'open' | 'with' | 'reveal') => call<void>('POST', '/api/open', { path, how }),
  renameFile: (id: string, path: string, name: string) => call<{ path: string; name: string }>('POST', '/api/conversations/' + id + '/rename-file', { path, name }),
  folders: (path = '') => call<{ folder: string; folders: string[] }>('GET', '/api/folders' + (path ? '?path=' + encodeURIComponent(path) : '')),
  stop: (id: string) => call<void>('POST', '/api/conversations/' + id + '/stop'),
  goOn: (id: string) => call<void>('POST', '/api/conversations/' + id + '/continue'),
  settings: (change: Record<string, unknown>) => {
    // Shown at once; the node's answer follows.
    node.setState({ settings: { ...node.getState().settings, ...change } })
    return call<Record<string, unknown>>('PATCH', '/api/settings', change).catch(() => {})
  },
  subscriptions: (list: Subscription[]) => {
    // His subscriptions, as he just changed them. The node is given his list and his account, and leaves what the others have.
    everySubscription = withSeen(everySubscription, list, who)
    show()
    return call<void>('PUT', '/api/subscriptions' + (who ? '?owner=' + encodeURIComponent(who) : ''), list).catch(() => {})
  },
  /** Looks at the computer again: sign-ins, how full the subscriptions are, the models on this computer. Answers the account's own. */
  refreshSubscriptions: () =>
    call<Subscription[]>('POST', '/api/subscriptions/refresh').then((list) => {
      everySubscription = list
      show()
      takeOld()
      return node.getState().subscriptions
    }),
  /** Starts a maker's own sign-in in a terminal; the subscription appears once he is signed in, and is the account's that is signed in here. */
  signIn: (maker: string) => call<{ id: string; terminal: string }>('POST', '/api/subscriptions/sign-in', { maker, owner: who }),
  cancelSignIn: (id: string) => call<void>('DELETE', '/api/subscriptions/sign-in/' + id).catch(() => {}),
  addKey: (maker: string, key: string, name: string) => call<Subscription>('POST', '/api/subscriptions/key', { maker, key, name, owner: who }),
  pull: (name: string) => call<void>('POST', '/api/local/pull', { name }),
  schedules: (list: Schedule[]) => {
    // His schedules, as he just changed them, among those of the other accounts: the node keeps one list.
    everySchedule = withMine(everySchedule, list, who)
    show()
    return call<void>('PUT', '/api/schedules', everySchedule).catch(() => {})
  },
  /** Keeps a skill: a new one without an id, or the one with that id changed. The node says what is wrong with it. */
  saveSkill: (skill: { id?: string; name: string; text: string }) => call<Skill>('POST', '/api/skills', { ...skill, owner: who }),
  deleteSkill: (id: string) => call<void>('DELETE', '/api/skills/' + id),
  saveKit: (kit: { id?: string; name: string; what: string; agents: KitAgent[]; lead: number; skills: string[]; tasks: string[] }) => call<Kit>('POST', '/api/kits', { ...kit, owner: who }),
  deleteKit: (id: string) => call<void>('DELETE', '/api/kits/' + id),
  /** The agents he has on one task, as a kit would have them. Nothing is kept. */
  kitFrom: (group: string, task: string) => call<{ agents: KitAgent[]; lead: number; skills: string[] }>('GET', '/api/kits/from/' + encodeURIComponent(group) + '/' + encodeURIComponent(task) + (who ? '?owner=' + encodeURIComponent(who) : '')),
  /** Makes the studio of a conversation: what it made or was given so far lies on it. */
  makeStudio: (id: string) => call<Studio>('POST', '/api/conversations/' + id + '/studio').then(keepStudio),
  /** Has the node look at one level of a studio again ('' is the top): what lies in that folder now lies on it then. */
  lookStudio: (id: string, level = '') => call<Studio>('GET', '/api/conversations/' + id + '/studio' + (level ? '?level=' + encodeURIComponent(level) : '')).then(keepStudio),
  /** A file he dropped onto a studio: the node puts it into the folder he looks at, where he dropped it. Answers the path it lies under. */
  dropOnStudio: async (id: string, level: string, file: File, at: { x: number; y: number }) => {
    const response = await fetch(base + '/api/conversations/' + id + '/studio/files?name=' + encodeURIComponent(file.name) + '&level=' + encodeURIComponent(level) + '&x=' + Math.round(at.x) + '&y=' + Math.round(at.y), { method: 'POST', headers: token ? { 'x-branchy-token': token } : {}, body: file })
    if (!response.ok) {
      const problem = (await response.json().catch(() => null)) as { error?: string } | null
      throw new Error(problem?.error ?? 'The file could not be kept')
    }
    const made = (await response.json()) as { path: string; studio: Studio }
    keepStudio(made.studio)
    return made.path
  },
  /** Where he dragged things of a studio to: a file by its path, a note by its id, each with its new place. */
  placeThings: (id: string, places: { path?: string; note?: string; x: number; y: number }[]) => call<Studio>('PATCH', '/api/conversations/' + id + '/studio', { places }).then(keepStudio),
  /** A note he wrote on a studio. The node answers which note it made. */
  addNote: (id: string, note: { text: string; x: number; y: number; w: number; h: number; in?: string }) => call<{ note: string; studio: Studio }>('POST', '/api/conversations/' + id + '/studio/notes', note).then((made) => { keepStudio(made.studio); return made.note }),
  /** What he wrote into a note that is there, and how high it is now. */
  writeNote: (id: string, note: string, change: { text: string; h?: number }) => call<Studio>('PATCH', '/api/conversations/' + id + '/studio/notes/' + encodeURIComponent(note), change).then(keepStudio),
  /** Removes things on a studio: a file or a folder leaves the conversation's folder (the node puts it into .branchy/removed there), a note is gone. */
  removeThings: (id: string, paths: string[], notes: string[]) => call<Studio>('POST', '/api/conversations/' + id + '/studio/remove', { paths, notes }).then(keepStudio),
  /** Puts things of a studio into a folder of it ('' is the top): the files go into that folder, a note is written there. */
  putInto: (id: string, paths: string[], notes: string[], to: string) => call<Studio>('POST', '/api/conversations/' + id + '/studio/into', { paths, notes, to }).then(keepStudio),
  /** Another name for a file or a folder of a studio. Answers the path it has now. */
  nameThing: (id: string, path: string, name: string) => call<{ path: string; studio: Studio }>('POST', '/api/conversations/' + id + '/studio/name', { path, name }).then((made) => { keepStudio(made.studio); return made.path }),
  deleteStudio: (id: string) => call<void>('DELETE', '/api/conversations/' + id + '/studio'),
  /** A model writes a draft of a skill, from his sentence or from one of his conversations. Nothing is kept. */
  draftSkill: (ask: { model: string; account: string; name?: string; ask?: string; from?: string }) => call<{ name: string; text: string }>('POST', '/api/skills/draft', { ...ask, owner: who }),
  checkAgents: (accounts: { id: string; tool: string; home: string | null }[]) =>
    call<{ tools: { tool: string; installed: boolean; version: string | null }[]; accounts: { id: string; signedIn: boolean | null; plan: string | null }[] }>('POST', '/api/agents/check', { accounts }),
  startTerminal: (run: string, folder: string, tag: string, more?: { home?: string | null; session?: string | null; signIn?: boolean }) =>
    call<{ id: string; run: string; folder: string; tag: string | null; running: boolean; exitCode: number | null }>('POST', '/api/terminals', { run, folder, tag, columns: 100, rows: 30, ...more }),
  terminals: () => call<{ id: string; run: string; folder: string; tag: string | null; running: boolean; exitCode: number | null }[]>('GET', '/api/terminals'),
  closeTerminal: (id: string) => call<void>('DELETE', '/api/terminals/' + id),
  terminalSocket: (id: string) => new WebSocket(base.replace(/^http/, 'ws') + '/api/terminals/' + id + '/io' + (token ? '?token=' + encodeURIComponent(token) : '')),
}
