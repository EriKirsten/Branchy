/**
 * Where he is in the real program, and the small things every real screen shares: going somewhere,
 * and saying plainly that something is not built yet.
 */
import { createStore } from 'zustand/vanilla'
import { studioFor } from './studios'

export interface Route {
  /** home, terminal, conversation, groups, group, studio, market, settings or person. */
  place: string
  /** The conversation, person or group that is open. */
  id: string
  /** What stands open on arrival (the list of models for a new conversation, a part of Settings). */
  open: string
  /** Counts up with every visit, so going to the same place again starts it afresh. */
  visit: number
}

export interface NavState {
  route: Route
  /** A short line at the foot of the window; it goes away by itself. */
  notice: string
  noticeAt: number
}

export const nav = createStore<NavState>(() => ({ route: { place: 'home', id: '', open: '', visit: 0 }, notice: '', noticeAt: 0 }))

export function go(place: string, id = '', open = '') {
  nav.setState({ route: { place, id, open, visit: nav.getState().route.visit + 1 } })
}

let timer: ReturnType<typeof setTimeout> | undefined
export function say(notice: string) {
  nav.setState({ notice, noticeAt: Date.now() })
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => nav.setState({ notice: '' }), 3200)
}

/** For what the design shows and the program cannot do yet. */
export const notBuilt = (what: string) => say(what + ': not built yet')

/** The boards of the design canvas that lead somewhere in the real program. */
const BOARDS: Record<string, () => void> = {
  T3Home: () => go('home'),
  T3Terms: () => go('terminal'),
  PopT3TermsNew: () => go('terminal', '', 'new'),
  T3Market: () => go('market'),
  T3Settings: () => go('settings'),
  T3Groups: () => go('groups'),
  T3Group: () => go('groups'),
  // A new group is made on the screen of a group; with none yet, it stands alone there.
  PopT3GroupNewgroup: () => go('group', '', 'new'),
  // "Open studio" in a conversation leads to that conversation's studio; from anywhere else to the Studio place.
  T3Board: () => {
    const at = nav.getState().route
    go('studio', at.place === 'conversation' ? at.id : '')
  },
  // "Terminal" in the Studio leads back to the conversation whose studio he is in.
  T3Term: () => {
    const at = nav.getState().route
    const studio = at.place === 'studio' ? studioFor(at.id) : undefined
    if (studio) go('conversation', studio.conversation)
    else go('terminal')
  },
  T3Work: () => notBuilt('Tasks'),
  PopT3MarketSkills: () => go('market', '', 'skills'),
  // What a conversation outside a group does with a kit of several agents is not decided.
  KitTalk: () => notBuilt('A conversation from a kit'),
  // A task is made from the kit as it is kept, so what he changed is saved first.
  KitSave: () => say('Save the kit first'),
}

/** A link of a real screen: `#/place/id/open`, or a board of the canvas that has a real counterpart. */
export function followReal(href: string) {
  if (href.startsWith('#/')) {
    const [place, id = '', open = ''] = href.slice(2).split('/')
    go(place, decodeURIComponent(id), open)
    return
  }
  const board = href.replace(/\.dc\.html$/, '')
  const known = BOARDS[board]
  if (known) known()
  else notBuilt('This')
}
