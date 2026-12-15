/**
 * The hub as the screens see it: his account, the people he knows, and the conversations with them.
 * The hub is what people share; it may run on this computer or on another machine.
 */
import { createStore } from 'zustand/vanilla'

export interface Person {
  id: string
  name: string
  tag: string
  /** Online, Away, Busy or Offline: what they chose to show. */
  status: string
  /** Whether a screen of theirs is connected right now. */
  online: boolean
  /** Whether they are in a call that is on. A hub from before calls says nothing. */
  inCall?: boolean
  /** When they chose their picture; nothing (or 0) while they have none. A hub from before pictures says nothing. */
  picture?: number
  /** A few words they wrote about themselves. A hub from before that says nothing. */
  bio?: string
}

/**
 * An account that was signed in on this computer, as the start screen and "Switch" show it. Its
 * session's secret stays in the hub client; the screens only learn whether one is kept.
 */
export interface KnownAccount {
  id: string
  name: string
  tag: string
  picture: number
  email: string
  /** Where its hub is; empty for the hub of this computer. */
  url: string
  /** Whether its sign-in is still kept here: then it opens without its password. */
  signedIn: boolean
}

export interface HubFile {
  id: string
  name: string
  size: number
}

export interface HubMessage {
  id: string
  chat: string
  from: string
  at: number
  text: string
  files: HubFile[]
  /** The message this one answers; empty when none. */
  replyTo: string
  editedAt: number
  /** Who reacted with what: emoji -> ids of people. */
  reactions: Record<string, string[]>
  pinned: boolean
  /** Not a message of a person: "Lena joined", "Tim left". */
  note: boolean
  /** An invitation to a group, in a conversation of two. */
  card?: GroupCard | null
  /** An answer of an agent its owner shared into a group's chat: the task it worked on, that task's title then, the model, the text. */
  shared?: { task: string; from: string; model: string; text: string; key: string } | null
}

/** An invitation to a group as it stands in a conversation: open, joined, back (taken back) or gone (the group was deleted). */
export interface GroupCard {
  group: string
  name: string
  sign: string
  about: string
  state: string
}

/** A group: a conversation of many with a name, a sign, a role for each member and a set-up. */
export interface Group {
  id: string
  kind: string
  name: string
  /** One of the signs a group is shown with: a, b, c, d, bag, code, pen, chart; or pic, its own picture. */
  sign: string
  /** When its picture was chosen; nothing (or 0) while it has none. A hub from before a group's picture says nothing. */
  picture?: number
  about: string
  members: string[]
  /** Each member's role: Owner, Admin, Manager, Contributor or Viewer. */
  roles: Record<string, string>
  /** His own role in it. */
  role: string
  /** Who was asked in and did not answer yet. */
  invited: { id: string; name: string; tag: string; by: string; at: number; role?: string }[]
  /** The code to join it, told only to who runs the group. */
  code?: string
  /** The makers of models whose agents may work in it. */
  allow: Record<string, boolean>
  /** Whether skills may be made from its tasks. */
  skills: boolean
  /** Whether skills may be used in its tasks. On, unless who runs the group said no. */
  skillsUse?: boolean
  /** Whether he keeps it at the top of his own list. */
  pinned: boolean
  /** How many tasks it has, the archived ones left out. Nothing from a hub that knows no tasks yet. */
  tasks?: number
  unread: number
  last: string
  lastAt: number
  typing: Record<string, number>
  readAt: Record<string, number>
}

/**
 * An agent somebody put on a task, as the group sees it: only its outside. It runs on its owner's
 * computer; the hub has nothing of its conversation, its folder or its files. (What the people on
 * the task read of it is asked from its owner's Branchy and only passes through the hub: theirs.ts.)
 */
export interface TaskAgent {
  /** The id its owner's computer gave it: there it is a conversation. */
  id: string
  owner: string
  model: string
  /** A maker a group allows or not, or "local" for a model on its owner's computer. */
  maker: string
  /** idle (not started), working, asks, done, stopped, limit (used up) or failed. */
  state: string
  /** One word for what it does while it works ("Reading…"), and which face goes with it. */
  word: string
  face: string
  tokens: number
  seconds: number
  at: number
}

/** A task of a group: what is to be done, who made it, who else is on it, and where it stands. */
export interface GroupTask {
  id: string
  group: string
  title: string
  about: string
  tag: string
  /** todo (not started), work, pause, done or arch (archived). It is at work from when somebody writes to their agent on it. */
  state: string
  maker: string
  /** Who else is on it, beside its maker. */
  people: string[]
  madeAt: number
  movedAt: number
  movedBy: string
  /** The agents the people on it put there. Nothing from a hub from before agents. */
  agents?: TaskAgent[]
}

/** What somebody who was asked into a group sees of it before joining. */
export interface GroupAsking {
  id: string
  name: string
  sign: string
  picture?: number
  about: string
  from: string
  people: { id: string; name: string }[]
  allow: Record<string, boolean>
}

export interface Chat {
  id: string
  /** direct or circle. */
  kind: string
  /** A circle's own name; empty for a conversation of two. */
  name: string
  members: string[]
  /** Messages of others he has not seen. */
  unread: number
  last: string
  lastAt: number
  /** Until when each member was seen typing (milliseconds). */
  typing: Record<string, number>
  /** How far each member has read (the time of the last message they saw). */
  readAt: Record<string, number>
}

export interface Session {
  id: string
  device: string
  lastAt: number
  current: boolean
}

/** What only the owner of a hub is told: the rule for new accounts, the open invitations, everyone on it. */
export interface HubAdmin {
  inviteOnly: boolean
  invitations: { id: string; madeAt: number; until: number }[]
  accounts: { id: string; name: string; tag: string; email: string; me: boolean; files: number; lastAt: number }[]
}

export interface HubState {
  /** Where the hub is. */
  url: string
  /** unknown until it was asked the first time; lost when it cannot be reached. */
  state: 'unknown' | 'signedOut' | 'signedIn' | 'lost'
  /** He is in no account and the hub does not answer: the start screen stays, and says so. */
  away: boolean
  me: Person | null
  /** Whether a new account on this hub needs an invitation (told before signing in). */
  invite: boolean
  /** The hub's code of an invitation he pasted that led here: it waits for the account he makes. */
  invitation: string
  /** Whether the hub is his. */
  owner: boolean
  /** The name of the hub's owner; empty while nobody took it. */
  hubOwner: string
  /** Filled only for the owner. */
  admin: HubAdmin | null
  email: string
  /** His phone number, if he gave one. Told to nobody else. */
  phone: string
  /** The accounts that were signed in on this computer. */
  accounts: KnownAccount[]
  twoStep: boolean
  reach: string
  sessions: Session[]
  people: Person[]
  chats: Chat[]
  groups: Group[]
  /** The messages of the conversations and groups that were opened. */
  messages: Record<string, HubMessage[]>
  /** The tasks of the groups that were opened. */
  tasks: Record<string, GroupTask[]>
}

export const hub = createStore<HubState>(() => ({ url: '', state: 'unknown', away: false, me: null, invite: false, invitation: '', owner: false, hubOwner: '', admin: null, email: '', phone: '', accounts: [], twoStep: false, reach: '', sessions: [], people: [], chats: [], groups: [], messages: {}, tasks: {} }))
