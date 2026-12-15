/**
 * Everything the screens can ask of the hub, and how they stay in step with it. The hub answers
 * anyone who carries a session's secret; the secret is kept in this window's own storage, so each
 * window (or browser) on a computer is signed in by itself.
 */
import type { HubCall } from './call'
import { hub, type Chat, type Group, type GroupAsking, type GroupTask, type HubAdmin, type HubFile, type HubMessage, type HubState, type KnownAccount, type Person } from './hub'
import { go, nav } from './nav'
import { asAccount, nodeToken, nodeUrl } from './node'
import { flavor } from '../app/flavor'
import { readInvitation, whereWord } from './invitation'
import { takesOld } from './owned'
import { tell } from './tell'
import { under } from './under'

/** `?as=name` in the address keeps a second sign-in apart: two people can be tried on one computer. */
const who = new URLSearchParams(location.search).get('as')
const KEY = 'branchy.hub' + (who ? '.' + who : '')

interface Saved {
  url: string
  token: string
}

function saved(): Saved | null {
  try {
    const found = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null
    return found && typeof found.url === 'string' && typeof found.token === 'string' ? found : null
  } catch {
    return null
  }
}

/**
 * Remembers the sign-in. The hub of this computer's own service is remembered as "here", not by its
 * address: the service takes another port at every start.
 */
function remember(url: string, secret: string) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ url: url === nodeUrl ? '' : url, token: secret }))
  } catch {
    // It still works until the window closes.
  }
}

/**
 * The accounts that were signed in on this computer: what the start screen shows of each, and the
 * session of each while it is kept. "Sign out" ends an account's session and leaves its square;
 * "Go to the start" and "Switch" leave the session where it is.
 */
interface Kept extends Omit<KnownAccount, 'signedIn'> {
  token: string
}
const LIST = 'branchy.accounts' + (who ? '.' + who : '')

function kept(): Kept[] {
  try {
    const found = JSON.parse(localStorage.getItem(LIST) ?? '[]') as Kept[]
    return Array.isArray(found) ? found.filter((a) => a && typeof a.id === 'string' && typeof a.name === 'string' && typeof a.token === 'string' && typeof a.url === 'string') : []
  } catch {
    return []
  }
}

/** Keeps the list, and tells the screens of it: never a session's secret. */
function keepAll(list: Kept[]) {
  try {
    localStorage.setItem(LIST, JSON.stringify(list))
  } catch {
    // It still works until the window closes.
  }
  hub.setState({ accounts: list.map((a) => ({ id: a.id, name: a.name, tag: a.tag, picture: a.picture, email: a.email, url: a.url, signedIn: a.token.length > 0 })) })
}

const urlOf = (a: { url: string }) => a.url || nodeUrl
/** One account on one hub: the same id on another hub is another account. */
const same = (a: Kept, id: string, url: string) => a.id === id && urlOf(a) === url

/** What the start screen is to open as he arrives on it: "add", or "in:" and an account's id. Asked by "Switch". */
export const startAsk = { what: '' }

/**
 * The name this window gives itself on the hub: a call is with one window of a person, and what the
 * two computers say to each other to find one another is meant for that window alone. Made anew
 * with every start, and it says nothing about him.
 */
export const screenId = [...crypto.getRandomValues(new Uint8Array(16))].map((n) => n.toString(16).padStart(2, '0')).join('')

/** What the hub says of a call, for whoever keeps the call (calling.ts). */
export type CallWord =
  | { type: 'call'; call: HubCall }
  | { type: 'callSignal'; call: string; screen: string; data: unknown }
  | { type: 'callEnded'; call: string; chat: string; why: string; by: string }
  /** The whole state was read: the call he is in or that rings for him, as the hub knew it when it was asked. */
  | { type: 'state'; call: HubCall | null; asked: number }
  /** He leaves the account he is in: whatever call this window is in ends. */
  | { type: 'left' }
let callWords: (word: CallWord) => void = () => {}
/** Who keeps the call says where the hub's words about calls go. */
export const onCallWord = (take: (word: CallWord) => void) => {
  callWords = take
}

/**
 * What the hub says of reading another person's agents on a task, for whoever keeps that (theirs.ts): somebody
 * on a task of his asks to read his agents there (the hub does not say who), or what he asked to read is here,
 * or nobody answered.
 */
export type ReadWord =
  | { type: 'agentsAsked'; ask: string; group: string; task: string }
  | { type: 'agentsRead'; ask: string; state: 'here' | 'away'; data?: unknown }
let readWords: (word: ReadWord) => void = () => {}
/** Who keeps the reading says where the hub's words about it go. */
export const onReadWord = (take: (word: ReadWord) => void) => {
  readWords = take
}

let token = ''
let socket: WebSocket | null = null
let started = false
let retry: ReturnType<typeof setTimeout> | undefined

/** An address as he typed it: without the slash at its end, and with http:// when he left it out. */
const clean = (url: string) => {
  const typed = url.trim().replace(/\/+$/, '')
  return typed && !/^https?:\/\//i.test(typed) ? 'http://' + typed : typed
}

/**
 * The hubs this window came to through an invitation: their address is not shown on a screen
 * (invitation.ts, `whereWord`). An address he types himself is shown again.
 */
const QUIET = 'branchy.invited' + (who ? '.' + who : '')
function quiet(): string[] {
  try {
    const found = JSON.parse(localStorage.getItem(QUIET) ?? '[]') as unknown
    return Array.isArray(found) ? found.filter((u): u is string => typeof u === 'string') : []
  } catch {
    return []
  }
}
function keepQuiet(url: string, on: boolean) {
  try {
    localStorage.setItem(QUIET, JSON.stringify(quiet().filter((u) => u !== url).concat(on ? [url] : []).slice(-20)))
  } catch {
    // Its address is shown then; nothing else depends on it.
  }
}
/** How a hub on another machine is named on a screen. */
export const hubWord = (url: string) => whereWord(url, quiet())

/**
 * What he wrote where a hub is asked for: an address, or an invitation that holds the addresses its
 * hub is reached at and the hub's code (invitation.ts). Nothing written means this computer's own.
 */
function wanted(typed: string): { urls: string[]; code: string; invited: boolean } {
  const invited = readInvitation(typed)
  return invited ? { urls: invited.addresses, code: invited.code, invited: true } : { urls: [clean(typed) || nodeUrl], code: '', invited: false }
}

export class HubError extends Error {
  /** `status` is what the hub answered with (403 refused, 404 gone); 0 when it could not be reached. */
  constructor(message: string, readonly needsCode = false, readonly status = 0) {
    super(message)
  }
}

/** What is said of a hub that does not answer. The node says the same of one on another machine (HubRelay.cs). */
const AWAY = 'The hub cannot be reached'
/** What is said when a hub ended the sign-in it was asked with. */
export const SIGNED_OUT = 'You are signed out'
/**
 * A hub that does not answer is named. A square of the start screen does not show where its account
 * lives, and "cannot be reached" alone leaves him guessing which machine is meant.
 */
const named = (e: unknown, url: string) => (e instanceof HubError && e.message === AWAY ? new HubError(AWAY + ': ' + (url === nodeUrl ? 'this computer' : url)) : e)

/**
 * The hub inside Branchy's own service is asked straight. A hub on another machine is asked through
 * the node on this computer, which passes it on: the window itself opens no line to another machine.
 */
const farOf = (url: string) => url !== nodeUrl
const rootOf = (url: string) => (farOf(url) ? nodeUrl + '/api/hub-relay' : nodeUrl + '/hub')
const throughOf = (url: string): Record<string, string> => (farOf(url) ? { 'x-branchy-hub': url, ...(nodeToken ? { 'x-branchy-token': nodeToken } : {}) } : {})
/** For an address that cannot carry a header: a picture, a stream. */
const inAddressOf = (url: string, secret: string) => (farOf(url) ? (nodeToken ? 'token=' + encodeURIComponent(nodeToken) + '&' : '') + 'hub=' + encodeURIComponent(url) + '&as=' : 'token=') + encodeURIComponent(secret)
const root = () => rootOf(hub.getState().url)
/** An address for a picture or a file, or none when the id in it leads out of the hub. */
const shown = (at: string, path: string) => (under(at, path) ? at + path : '')
const inAddress = () => inAddressOf(hub.getState().url, token)

/** Asks a hub with a session's secret (or without one). What the hub refuses comes back as a HubError with its status. */
async function ask<T>(url: string, secret: string, method: string, path: string, body?: unknown, raw?: Blob, leaving = false): Promise<T> {
  // An id a hub named is part of the path: it must not lead out of the hub (under.ts).
  if (!under(rootOf(url), path)) throw new HubError('The hub named something that is no id')
  let response: Response
  try {
    response = await fetch(rootOf(url) + path, {
      method,
      // What is said as the window closes still goes out.
      keepalive: leaving,
      headers: { ...(raw ? {} : { 'content-type': 'application/json' }), ...(secret ? { authorization: 'Bearer ' + secret } : {}), ...throughOf(url) },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    })
  } catch {
    throw new HubError(AWAY)
  }
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { error?: string; needsCode?: boolean } | null
    throw new HubError(problem?.error ?? 'The hub answered ' + response.status, problem?.needsCode === true, response.status)
  }
  const text = await response.text()
  return (text ? JSON.parse(text) : undefined) as T
}

/** Asks the hub he is on, as the account he is signed in with. */
async function call<T>(method: string, path: string, body?: unknown, raw?: Blob, leaving = false): Promise<T> {
  const secret = token
  try {
    return await ask<T>(hub.getState().url, secret, method, path, body, raw, leaving)
  } catch (e) {
    if (e instanceof HubError && e.status === 401 && secret && !path.startsWith('/sessions')) {
      // The session ended somewhere else.
      if (secret === token) forget()
      throw new HubError(SIGNED_OUT)
    }
    throw e
  }
}

/** Asks as one of the accounts kept on this computer, whether he is in it or not. A session that ended is taken off its square. */
async function askAs<T>(id: string, method: string, path: string, body?: unknown, raw?: Blob): Promise<T> {
  const account = kept().find((a) => a.id === id)
  if (!account || !account.token) throw new HubError('Sign in to this account first')
  try {
    return await ask<T>(urlOf(account), account.token, method, path, body, raw)
  } catch (e) {
    if (e instanceof HubError && e.status === 401 && !path.startsWith('/sessions')) {
      if (account.token === token) forget()
      else keepAll(kept().map((a) => (a.id === id && a.token === account.token ? { ...a, token: '' } : a)))
      throw new HubError(SIGNED_OUT)
    }
    throw e
  }
}

type Whole = Pick<HubState, 'me' | 'owner' | 'hubOwner' | 'email' | 'twoStep' | 'reach' | 'sessions' | 'people' | 'chats' | 'groups'> & { phone?: string; call?: HubCall | null }

/** He is in no account any more: the start screen shows. The session he was in stays kept on its square. */
function leave() {
  // A call of this window ends with it, while the hub still knows who says so.
  callWords({ type: 'left' })
  token = ''
  remember(hub.getState().url, '')
  socket?.close()
  socket = null
  // Whoever comes in next starts on Home, not on a place of the account that was open.
  go('home')
  // In no account, no account's conversations.
  asAccount('')
  hub.setState({ state: 'signedOut', me: null, owner: false, hubOwner: '', admin: null, email: '', phone: '', twoStep: false, sessions: [], people: [], chats: [], groups: [], messages: {}, tasks: {} })
}

/** The session he was in is over: its square stays, and asks for the password the next time. */
function forget() {
  const over = token
  if (over) keepAll(kept().map((a) => (a.token === over ? { ...a, token: '' } : a)))
  leave()
}

/** The account he is in gets its square, or what its square shows is brought up to date. */
function noteMe(me: Person, email: string) {
  if (!token) return
  const url = hub.getState().url
  const mine: Kept = { id: me.id, name: me.name, tag: me.tag, picture: me.picture ?? 0, email, url: url === nodeUrl ? '' : url, token }
  const list = kept()
  keepAll(list.some((a) => same(a, me.id, url)) ? list.map((a) => (same(a, me.id, url) ? mine : a)) : [...list, mine])
}

const byRecent = (chats: Chat[]) => [...chats].sort((a, b) => b.lastAt - a.lastAt)

async function load() {
  const asked = Date.now()
  // The call is not the hub store's to keep: it goes to whoever keeps the call.
  const { call: inCall, ...whole } = await call<Whole>('GET', '/state')
  const open = Object.keys(hub.getState().messages)
  const withTasks = Object.keys(hub.getState().tasks)
  // What only the owner is told is asked for only by the owner.
  const admin = whole.owner ? await call<HubAdmin>('GET', '/owner').catch(() => null) : null
  // The node's store shows this account's conversations from here on, before the screens are told the account.
  const at = hub.getState().url
  asAccount(whole.me?.id ?? '', takesOld({ here: !at || at === nodeUrl, owner: whole.owner, hubOwner: whole.hubOwner }))
  // A hub from before groups says nothing of them.
  hub.setState({ ...whole, phone: whole.phone ?? '', admin, chats: byRecent(whole.chats), groups: whole.groups ?? [], state: 'signedIn' })
  if (whole.me) noteMe(whole.me, whole.email)
  // A hub from before calls says nothing of one.
  callWords({ type: 'state', call: inCall ?? null, asked })
  for (const chat of open) void hubActions.open(chat)
  for (const group of withTasks) void hubActions.openTasks(group)
}

type Change =
  | { type: 'message'; message: HubMessage }
  | { type: 'removed'; chat: string; message: string }
  | { type: 'chat'; chat: Chat }
  | { type: 'group'; group: Group }
  | { type: 'task'; task: GroupTask }
  | { type: 'taskGone'; group: string; task: string }
  | { type: 'gone'; chat: string }
  | { type: 'person'; person: Person }
  | { type: 'state' }
  | { type: 'signedOut' }
  | Exclude<CallWord, { type: 'state' } | { type: 'left' }>
  | ReadWord

function take(change: Change) {
  const s = hub.getState()
  switch (change.type) {
    case 'message': {
      const m = change.message
      const known = s.messages[m.chat]
      if (known) {
        const at = known.findIndex((x) => x.id === m.id)
        hub.setState({ messages: { ...s.messages, [m.chat]: at >= 0 ? known.map((x, i) => (i === at ? m : x)) : [...known, m] } })
      }
      const fresh = !known || !known.some((x) => x.id === m.id)
      if (fresh && m.from !== s.me?.id && !m.note) {
        const route = nav.getState().route
        const from = s.people.find((p) => p.id === m.from)?.name ?? 'A person'
        const said = m.card ? 'invites you to ' + m.card.name : m.text || (m.files.length ? 'sent ' + m.files[0].name : '')
        const group = s.groups.find((g) => g.id === m.chat)
        // The chat of a task carries the task's id.
        const task = group ? undefined : Object.values(s.tasks).flat().find((t) => t.id === m.chat)
        if (group) tell('person', group.name, from + ': ' + said, route.place === 'group' && route.id === m.chat)
        else if (task) tell('person', task.title, from + ': ' + said, route.place === 'task' && route.id === task.id)
        else tell('person', from, said, route.place === 'person' && route.id === m.chat)
      }
      break
    }
    case 'removed': {
      const known = s.messages[change.chat]
      if (known) hub.setState({ messages: { ...s.messages, [change.chat]: known.filter((x) => x.id !== change.message) } })
      break
    }
    case 'chat':
      hub.setState({ chats: byRecent([change.chat, ...s.chats.filter((c) => c.id !== change.chat.id)]) })
      break
    case 'group':
      hub.setState({ groups: s.groups.some((g) => g.id === change.group.id) ? s.groups.map((g) => (g.id === change.group.id ? change.group : g)) : [...s.groups, change.group] })
      break
    case 'task': {
      const t = change.task
      const known = s.tasks[t.group]
      if (known) hub.setState({ tasks: { ...s.tasks, [t.group]: known.some((x) => x.id === t.id) ? known.map((x) => (x.id === t.id ? t : x)) : [...known, t] } })
      break
    }
    case 'taskGone': {
      const known = s.tasks[change.group]
      if (known) hub.setState({ tasks: { ...s.tasks, [change.group]: known.filter((x) => x.id !== change.task) } })
      break
    }
    case 'gone': {
      const messages = { ...s.messages }
      const tasks = { ...s.tasks }
      delete messages[change.chat]
      delete tasks[change.chat]
      hub.setState({ chats: s.chats.filter((c) => c.id !== change.chat), groups: s.groups.filter((g) => g.id !== change.chat), messages, tasks })
      break
    }
    case 'person':
      hub.setState({
        // What is told of himself changes him, and never puts him among the people he knows.
        people: s.me?.id === change.person.id ? s.people : s.people.some((p) => p.id === change.person.id) ? s.people.map((p) => (p.id === change.person.id ? change.person : p)) : [...s.people, change.person],
        me: s.me?.id === change.person.id ? change.person : s.me,
      })
      if (s.me?.id === change.person.id) noteMe(change.person, s.email)
      break
    case 'state':
      void load().catch(() => {})
      break
    case 'signedOut':
      forget()
      break
    case 'call':
    case 'callSignal':
    case 'callEnded':
      callWords(change)
      break
    case 'agentsAsked':
    case 'agentsRead':
      readWords(change)
      break
  }
}

function listen() {
  socket?.close()
  const mine = new WebSocket(root().replace(/^http/, 'ws') + '/events?' + inAddress() + '&screen=' + screenId)
  socket = mine
  mine.onmessage = (event) => take(JSON.parse(event.data as string) as Change)
  mine.onclose = () => {
    if (socket !== mine || !token) return
    hub.setState({ state: 'lost' })
    clearTimeout(retry)
    retry = setTimeout(() => void connect(), 2000)
  }
}

/** The first of these addresses at which a hub answers, or nothing: all are asked at once, since one that is not reachable takes seconds to say so. */
async function firstThere(urls: string[]): Promise<string> {
  try {
    return await Promise.any(urls.map((url) => ask<unknown>(url, '', 'GET', '/health').then(() => url)))
  } catch {
    return ''
  }
}

/** Asks the hub what anyone may know: that it is there, and whether a new account needs an invitation. */
async function front() {
  const said = await call<{ invite?: boolean } | undefined>('GET', '/health')
  hub.setState({ invite: said?.invite === true })
}

async function connect() {
  clearTimeout(retry)
  try {
    if (token) {
      await load()
      listen()
    } else {
      await front()
      hub.setState({ state: 'signedOut', away: false })
    }
  } catch (e) {
    if (e instanceof HubError && e.message === SIGNED_OUT) return
    // In no account he stays on the start screen, whether the hub answers or not: nobody is let into
    // Branchy without one. (A hub that did not answer counted as "lost" for everybody once, and "lost"
    // shows the program: a notebook opened on Home without an account, and "Go to the start" fell
    // back to Home when the hub's answer did not come, 12 December 2026.)
    hub.setState(token ? { state: 'lost' } : { state: 'signedOut', away: true })
    retry = setTimeout(() => void connect(), 3000)
  }
}

/** Starts talking to the hub: the one this window used last, else the one in Branchy's own service. Safe to call more than once. */
export function startHub() {
  if (started) return
  started = true
  const found = saved()
  token = found?.token ?? ''
  // Signed in nowhere, a window that was given a hub starts there: Branchy Test at the hub of the
  // Branchy beside it, so the two are connected without an address to type (13 December 2026).
  const at = (!token && flavor.hub) || found?.url || nodeUrl
  hub.setState({ url: at })
  keepAll(kept())
  // The account whose sign-in is kept is known before its hub answers: with the hub away he still has
  // his conversations, and not those of another account of this Branchy.
  asAccount((token && kept().find((a) => a.token === token && urlOf(a) === at)?.id) || '')
  void connect()
}

function enter(url: string, answer: { token: string }) {
  token = answer.token
  hub.setState({ url })
  remember(url, token)
  return connect()
}

const device = () => (/Windows/.test(navigator.userAgent) ? 'Windows' : /Linux/.test(navigator.userAgent) ? 'Linux' : /Mac/.test(navigator.userAgent) ? 'Mac' : 'A computer')

export const hubActions = {
  /**
   * Looks for a hub at another address, or at the addresses of an invitation: the first of them that
   * answers is where this window is from then on. Says whether one answered. An invitation's code
   * waits for the account he makes.
   */
  async look(typed: string) {
    const { urls, code, invited } = wanted(typed)
    const found = await firstThere(urls)
    if (!found) return false
    keepQuiet(found, invited)
    hub.setState({ url: found, invitation: code })
    try {
      await front()
    } catch {
      // It answered a moment ago; the start screen says when it does not.
    }
    hub.setState({ state: 'signedOut', away: false })
    remember(found, '')
    return true
  },
  async signUp(name: string, email: string, password: string, invitation = '') {
    const url = hub.getState().url
    await enter(url, await call<{ token: string }>('POST', '/accounts', { name, email, password, invitation, device: device() }))
    hub.setState({ invitation: '' })
  },
  /** Throws a HubError with needsCode when the account wants the six digits of its authenticator. */
  async signIn(email: string, password: string, code = '') {
    const url = hub.getState().url
    await enter(url, await call<{ token: string }>('POST', '/sessions', { email, password, code, device: device() }))
  },
  async signOut() {
    await call('DELETE', '/sessions/current').catch(() => {})
    forget()
  },
  /**
   * Signs out here and points this window at a hub on another machine (an address, or an invitation
   * that holds its addresses), or (nothing typed) back at this computer's own. The start screen then
   * opens "Add account" at once, at that hub: being signed out without a word looked like a failure
   * (his words of 13 December 2026: "it only logged me out").
   */
  async moveTo(typed: string) {
    const { urls, code, invited } = wanted(typed)
    if (urls.some((url) => !/^https?:\/\/[^/]+$/.test(url))) throw new HubError('Write it like http://name-or-address:port, or paste an invitation')
    // Nothing tries the hub he leaves again while this goes on.
    clearTimeout(retry)
    const next = await firstThere(urls)
    if (!next) {
      if (hub.getState().state !== 'signedIn') void connect()
      throw new HubError(code ? 'The hub of this invitation does not answer' : 'No hub answers at that address')
    }
    // The hub he leaves is told, not waited for: it may be switched off, which is why he leaves.
    void call('DELETE', '/sessions/current').catch(() => {})
    startAsk.what = 'add'
    forget()
    keepQuiet(next, invited)
    hub.setState({ url: next, invitation: code })
    remember(next, '')
    void connect()
  },
  me: (change: { name?: string; status?: string; bio?: string; phone?: string }) =>
    call<void>('PATCH', '/me', change).then(() => {
      if (change.phone !== undefined) hub.setState({ phone: change.phone.trim() })
    }),

  // ---- the accounts of this computer: the start screen, and "Switch" ----
  /** Leaves the account he is in without signing out: the start screen shows, and his square opens again without the password. */
  toStart(open = '') {
    startAsk.what = open
    leave()
    void connect()
  },
  /** Goes into another account whose sign-in is kept here. The one he leaves stays signed in. */
  async switchTo(id: string) {
    const next = kept().find((a) => a.id === id)
    if (!next || !next.token) throw new HubError('Sign in to this account first')
    // Its hub is asked before he leaves where he is: one that does not answer, or that ended this
    // sign-in, lets nobody in, and the screen he is on says why. (Going in first opened Branchy
    // without a name and said nothing; a sign-in that had ended put him back on the start screen
    // without a word: a notebook, 13 December 2026.)
    try {
      await askAs<Whole>(id, 'GET', '/state')
    } catch (e) {
      throw named(e, urlOf(next))
    }
    clearTimeout(retry)
    leave()
    token = next.token
    // Whose conversations show is known before the hub's answer is read once more.
    asAccount(next.id)
    hub.setState({ url: urlOf(next), state: 'unknown' })
    remember(urlOf(next), token)
    await connect()
  },
  /** Signs in to an account of the start screen with its password. With `go` false only its sign-in is kept: he stays on the start screen. */
  async signInTo(id: string, password: string, code = '', go = true) {
    const account = kept().find((a) => a.id === id)
    if (!account) throw new HubError('That account is not on this computer any more')
    const answer = await ask<{ token: string }>(urlOf(account), '', 'POST', '/sessions', { email: account.email, password, code, device: device() }).catch((e) => { throw named(e, urlOf(account)) })
    keepAll(kept().map((a) => (a.id === id && urlOf(a) === urlOf(account) ? { ...a, token: answer.token } : a)))
    if (go) await hubActions.switchTo(id)
  },
  /** What an account says of itself, for "Edit profile" on the start screen. */
  profileOf: async (id: string) => {
    const whole = await askAs<Whole>(id, 'GET', '/state')
    return { name: whole.me?.name ?? '', tag: whole.me?.tag ?? '', picture: whole.me?.picture ?? 0, bio: whole.me?.bio ?? '', email: whole.email, phone: whole.phone ?? '' }
  },
  /** Changes an account from the start screen. The start screen's square follows. */
  async changeProfile(id: string, change: { name?: string; phone?: string; bio?: string }, picture?: Blob) {
    await askAs<void>(id, 'PATCH', '/me', change)
    if (picture) await askAs<void>(id, 'POST', '/me/picture', undefined, picture)
    const now = await hubActions.profileOf(id)
    keepAll(kept().map((a) => (a.id === id ? { ...a, name: now.name, tag: now.tag, picture: now.picture, email: now.email } : a)))
  },
  async changeEmailOf(id: string, email: string, password: string) {
    await askAs<void>(id, 'POST', '/me/email', { email, password })
    const now = await hubActions.profileOf(id)
    keepAll(kept().map((a) => (a.id === id ? { ...a, email: now.email } : a)))
  },
  /** Where the picture of an account of this computer is read from; empty when its sign-in is not kept or it has none. */
  accountPicture(id: string) {
    const account = kept().find((a) => a.id === id)
    return account && account.token && account.picture ? shown(rootOf(urlOf(account)), '/people/' + account.id + '/picture?v=' + account.picture + '&' + inAddressOf(urlOf(account), account.token)) : ''
  },
  /** Takes an account off this computer: its square goes, and its sign-in here is ended on its hub. The account itself stays. */
  async removeFromHere(id: string) {
    const account = kept().find((a) => a.id === id)
    if (!account) return
    if (account.token) void ask(urlOf(account), account.token, 'DELETE', '/sessions/current').catch(() => {})
    if (account.token && account.token === token) leave()
    keepAll(kept().filter((a) => !(a.id === account.id && a.url === account.url)))
  },
  /** His picture, made small by the screen first. The people who share a conversation with him see it. */
  picture: (image: Blob) => call<void>('POST', '/me/picture', undefined, image),
  /** Where a person's picture is read from. `chosen` is when they chose it: another picture is another address. */
  pictureUrl: (id: string, chosen: number) => shown(root(), '/people/' + id + '/picture?v=' + chosen + '&' + inAddress()),
  reach: (reach: string) => {
    hub.setState({ reach })
    return call<void>('PATCH', '/me', { reach })
  },
  changeEmail: (email: string, password: string) => call<void>('POST', '/me/email', { email, password }).then(load),
  changePassword: (current: string, next: string) => call<void>('POST', '/me/password', { current, next }).then(load),
  twoStepStart: (password: string) => call<{ secret: string; uri: string }>('POST', '/me/two-step/start', { password }),
  twoStepOn: (code: string) => call<void>('POST', '/me/two-step/on', { code }).then(load),
  twoStepOff: (password: string) => call<void>('POST', '/me/two-step/off', { password }).then(load),
  signOutSession: (id: string) => call<void>('DELETE', '/sessions/' + id).then(load),
  async deleteAccount(password: string) {
    await call('POST', '/me/delete', { password })
    const gone = token
    keepAll(kept().filter((a) => a.token !== gone))
    leave()
  },

  // ---- the owner of the hub ----
  /** Makes him the owner of a hub that has none. The code is wanted only by a hub on another machine. */
  claim: (password: string, code = '') => call<void>('POST', '/owner/claim', { password, code }).then(load),
  inviteOnly: (on: boolean) => call<void>('PATCH', '/owner', { inviteOnly: on }).then(load),
  /** A new invitation. Its code is told here once and never again. */
  async invite() {
    const made = await call<{ id: string; code: string; until: number }>('POST', '/owner/invitations')
    await load()
    return made
  },
  uninvite: (id: string) => call<void>('DELETE', '/owner/invitations/' + id).then(load),
  removeAccount: (id: string, password: string) => call<void>('POST', '/owner/accounts/' + id + '/remove', { password }).then(load),

  /** Adds a person by their tag (name#1234) and returns the conversation with them. */
  add: (tag: string) => call<Chat>('POST', '/people', { tag }),
  circle: (members: string[], name = '') => call<Chat>('POST', '/circles', { members, name }),
  addToCircle: (chat: string, person: string) => call<void>('POST', '/chats/' + chat + '/members', { person }),
  leave: (chat: string) => call<void>('POST', '/chats/' + chat + '/leave'),

  // ---- groups ----
  async newGroup(name: string, sign: string, about: string, people: string[], role?: string) {
    const made = await call<Group>('POST', '/groups', { name, sign, about, people, role })
    await load()
    return made
  },
  setUpGroup: (group: string, change: { name?: string; sign?: string; about?: string; allow?: Record<string, boolean>; skills?: boolean; skillsUse?: boolean }) => call<void>('PATCH', '/groups/' + group, change),
  /** A group's own picture, made small by the screen first. Only who runs the group sets it; the hub then shows the group by it. */
  groupPicture: (group: string, image: Blob) => call<void>('POST', '/groups/' + group + '/picture', undefined, image),
  /** Where a group's picture is read from. `chosen` is when it was chosen: another picture is another address. */
  groupPictureUrl: (id: string, chosen: number) => shown(root(), '/groups/' + id + '/picture?v=' + chosen + '&' + inAddress()),
  pinGroup: (group: string, pinned: boolean) => call<void>('POST', '/groups/' + group + '/pin', { pinned }),
  /** Asks somebody into a group: by their tag (name#1234), or somebody he knows by their id. */
  askIn: (group: string, who: { tag?: string; person?: string; role?: string }) => call<void>('POST', '/groups/' + group + '/invitations', who),
  takeBack: (group: string, account: string) => call<void>('DELETE', '/groups/' + group + '/invitations/' + account),
  /** What he sees of a group he was asked into, before joining. */
  asking: (group: string) => call<GroupAsking>('GET', '/groups/' + group + '/invitation'),
  async join(group: string) {
    const joined = await call<Group>('POST', '/groups/' + group + '/join')
    await load()
    return joined
  },
  /** Whoever has a group's code comes in as a viewer. */
  async joinByCode(code: string) {
    const joined = await call<Group>('POST', '/groups/join', { code })
    await load()
    return joined
  },
  role: (group: string, account: string, role: string) => call<void>('PATCH', '/groups/' + group + '/members/' + account, { role }),
  takeOut: (group: string, account: string) => call<void>('DELETE', '/groups/' + group + '/members/' + account),
  /** The owner deletes a group; its name is typed, and the hub looks at it too. */
  deleteGroup: (group: string, name: string) => call<void>('POST', '/groups/' + group + '/delete', { name }),

  // ---- the tasks of a group ----
  /** Fetches a group's tasks; from then on the hub tells what changes in them. */
  async openTasks(group: string) {
    try {
      const tasks = await call<GroupTask[]>('GET', '/groups/' + group + '/tasks')
      hub.setState({ tasks: { ...hub.getState().tasks, [group]: tasks } })
    } catch {
      // The group is gone, the hub is away, or it is a hub from before tasks.
    }
  },
  newTask: (group: string, task: { title: string; about: string; tag: string; people: string[] }) => call<GroupTask>('POST', '/groups/' + group + '/tasks', task),
  /** Puts an agent of his own on a task, or says where it stands now. Only its outside goes to the hub. */
  putAgent: (group: string, task: string, agent: { id: string; model: string; maker: string; state: string; word: string; face: string; tokens: number; seconds: number }) =>
    call<void>('POST', '/groups/' + group + '/tasks/' + task + '/agents', agent),
  /** Takes an agent of his own off a task. */
  dropAgent: (group: string, task: string, agent: string) => call<void>('POST', '/groups/' + group + '/tasks/' + task + '/agents/' + encodeURIComponent(agent) + '/remove'),
  /** Moves a task to work, paused (pause), done or archived (arch), or brings an archived one back (back). */
  moveTask: (group: string, task: string, to: string) => call<void>('POST', '/groups/' + group + '/tasks/' + task + '/move', { to }),
  /** Its name is typed, and the hub looks at it too. */
  deleteTask: (group: string, task: string, name: string) => call<void>('POST', '/groups/' + group + '/tasks/' + task + '/delete', { name }),

  /** Fetches a conversation's messages and marks them read. */
  async open(chat: string) {
    try {
      const messages = await call<HubMessage[]>('GET', '/chats/' + chat + '/messages')
      hub.setState({ messages: { ...hub.getState().messages, [chat]: messages } })
      await call('POST', '/chats/' + chat + '/read')
    } catch {
      // It is gone, or the hub is away; the list says so.
    }
  },
  /** The chat of a task: the hub makes it when one of the people on the task first opens it; then it is read like any conversation. */
  async openTaskChat(group: string, task: string) {
    await call('POST', '/groups/' + group + '/tasks/' + task + '/chat')
    await hubActions.open(task)
  },
  read: (chat: string) => call<void>('POST', '/chats/' + chat + '/read').catch(() => {}),
  typing: (chat: string) => call<void>('POST', '/chats/' + chat + '/typing').catch(() => {}),
  send: (chat: string, text: string, files: string[] = [], replyTo = '') => call<HubMessage>('POST', '/chats/' + chat + '/messages', { text, files, replyTo }),
  /** Puts an answer of his agent into a group's chat, or into the chat of the task it worked on. The hub takes it only from somebody who is on that task, and the same answer once. */
  shareAnswer: (chat: string, answer: { task: string; model: string; text: string; key: string }) => call<HubMessage>('POST', '/chats/' + chat + '/messages', { text: '', files: [], replyTo: '', shared: answer }),
  edit: (chat: string, message: string, text: string) => call<void>('PATCH', '/chats/' + chat + '/messages/' + message, { text }),
  remove: (chat: string, message: string) => call<void>('DELETE', '/chats/' + chat + '/messages/' + message),
  react: (chat: string, message: string, emoji: string) => call<void>('POST', '/chats/' + chat + '/messages/' + message + '/react', { emoji }),
  pin: (chat: string, message: string, pinned: boolean) => call<void>('POST', '/chats/' + chat + '/messages/' + message + '/pin', { pinned }),
  // ---- a call with the other person of a conversation of two ----
  /** Calls them: every screen of theirs rings. Refused with a plain sentence when they are offline or in a call. */
  callStart: (chat: string) => call<HubCall>('POST', '/calls', { chat, screen: screenId }),
  /** Takes a call that rings here: this window is in it, and his other screens stop ringing. */
  callAnswer: (id: string) => call<HubCall>('POST', '/calls/' + id + '/answer', { screen: screenId }),
  callDecline: (id: string) => call<void>('POST', '/calls/' + id + '/decline'),
  /** What this computer says to the other to find it. The hub passes it on and keeps nothing of it. */
  callSignal: (id: string, data: unknown) => call<void>('POST', '/calls/' + id + '/signal', { screen: screenId, data }),
  /** Ends a call, or gives up one that rings. `why` is "failed" when the two computers did not find each other, "lost" when they lost each other. `leaving`: said as the window closes. */
  callEnd: (id: string, why = '', leaving = false) => call<void>('POST', '/calls/' + id + '/end', { why }, undefined, leaving),

  // ---- reading the agents another person has on a task ----
  /**
   * Asks to read the agents somebody has on a task he is on too. The hub asks their screens and hands what one of
   * them passes on to this window, keeping none of it; "away" at once when no screen of theirs is connected.
   */
  readAgents: (group: string, task: string, person: string) => call<{ id: string; state: 'asked' | 'away' }>('POST', '/groups/' + group + '/tasks/' + task + '/reads', { person, screen: screenId }),
  /** Answers such an ask for his own agents with what may be read of them (passed.ts). */
  answerRead: (ask: string, data: unknown) => call<void>('POST', '/reads/' + ask, { data }),

  // ---- a new version of Branchy, passed on by the hub ----
  /**
   * The note of the version of Branchy the hub's computer holds, as the hub hands it on (update.ts reads it), or
   * null when it holds none, or is a hub from before hubs passed versions on.
   */
  release: async (): Promise<unknown> => {
    try {
      return await call<unknown>('GET', '/release')
    } catch (e) {
      if (e instanceof HubError && e.status === 404) return null
      throw e
    }
  },
  /** A ticket the window fetches that version's package with: it never gets the sign-in. */
  releaseTicket: () => call<{ ticket: string }>('POST', '/release/ticket'),

  /** Puts a file on the hub so it can go with a message. */
  keep: (file: File) => call<HubFile>('POST', '/files?name=' + encodeURIComponent(file.name), undefined, file),
  fileUrl: (id: string) => shown(root(), '/files/' + id + '?' + inAddress()),
}
