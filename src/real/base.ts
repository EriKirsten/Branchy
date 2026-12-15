/**
 * What the real logic of every screen shares: it draws again whenever the node, the hub, a call or
 * the place he is in changes, and a few ways of saying things (a time, a face, a subscription's name).
 */
import type { DCLogic } from '../dc/runtime'
import { call } from './call'
import { hub } from './hub'
import { nav } from './nav'
import { addUnsent, dropUnsent, holdUnsent, onUnsent, unsent } from './drafts'
import { node, type Conversation, type Subscription } from './node'

type Base = typeof DCLogic

/**
 * A screen that follows the stores. `mounted`, `updated` and `unmounted` are for a screen's own
 * start, each new drawing and end.
 *
 * A screen with a box to write in says in `unsentAt` where what he writes there is held while it is
 * not sent: each place with the names of its fields of the state (the words, the files beside
 * them). They are put back when he comes to the place again, and held again whenever they change.
 */
export function withStores(base: Base): Base {
  return class extends base {
    private undo: (() => void)[] = []
    private places: string[] = []
    private gone = false
    mounted?(): void
    updated?(): void
    unmounted?(): void
    unsentAt?(): [string, string[]][]

    /** Puts back what was written at a place he comes to. Answers which of the places that was. */
    private takeUnsent(): Set<number> {
      const fresh = new Set<number>()
      const at = this.unsentAt?.() ?? []
      at.forEach(([place, names], i) => {
        const before = this.places[i]
        if (before === place) return
        this.places[i] = place
        if (!place) return
        const kept = unsent(place)
        if (kept) {
          fresh.add(i)
          this.setState(Object.fromEntries(names.filter((n) => kept[n] !== undefined && kept[n] !== null).map((n) => [n, kept[n]])))
        } else if (before) {
          // The box is the same and its place has a new name (an agent was put on the task): what stands in it goes along.
          dropUnsent((p) => p === before)
        }
      })
      return fresh
    }

    componentDidMount() {
      // In development React starts every screen twice (it ends the first start at once): this is a start again.
      this.gone = false
      const again = () => this.forceUpdate()
      this.undo = [
        node.subscribe(again), nav.subscribe(again), hub.subscribe(again), call.subscribe(again),
        // A file that was given to this place while it was being sent there: it stands in the box now.
        onUnsent((place, fields) => { if (!this.gone && this.places.includes(place)) this.setState(fields) }),
      ]
      this.takeUnsent()
      this.mounted?.()
    }

    componentDidUpdate() {
      const fresh = this.takeUnsent()
      const state = this.state || {}
      const at = this.unsentAt?.() ?? []
      at.forEach(([place, names], i) => {
        // What was just put back is not in the state yet: holding the state now would forget it.
        if (place && !fresh.has(i)) holdUnsent(place, Object.fromEntries(names.map((n) => [n, state[n]])))
      })
      this.updated?.()
    }

    /** One more file for a list of a box here, also when he has gone elsewhere before it was through. */
    addToUnsent(index: number, name: string, value: unknown) {
      const place = this.places[index]
      if (place) addUnsent(place, name, value)
      else if (!this.gone) this.setState((s) => ({ [name]: [...(Array.isArray(s?.[name]) ? (s[name] as unknown[]) : []), value] }))
    }

    /** What stood in a box here was sent as he leaves the screen: it is forgotten at once. */
    sentUnsent(index: number) {
      const place = this.places[index]
      if (place) holdUnsent(place, {})
    }

    componentWillUnmount() {
      this.gone = true
      this.undo.forEach((u) => u())
      this.unmounted?.()
    }
  }
}

/** What the face of a conversation's agent does. */
export function faceOf(c: Conversation): string {
  if (c.state === 'working') return c.face || 'think'
  if (c.state === 'approve' || c.state === 'asks') return 'ask'
  if (c.state === 'stopped') return 'stop'
  if (c.state === 'limit' || c.state === 'failed') return 'rest'
  return ''
}

/** The one word on soft red when a conversation needs him. */
export function wordOf(c: Conversation): string {
  if (c.state === 'approve') return 'Approve'
  if (c.state === 'asks') return 'Asks'
  if (c.state === 'replied') return 'Replied'
  return ''
}

/** The name the face is drawn from: the model, or a shell. */
export const whoOf = (c: Conversation) => (c.tool === 'shell' ? 'Shell' : c.model || 'Agent')

/** A subscription as it is named everywhere: what the maker calls it, then his own name in quotes. */
export function subName(s: Subscription | undefined): string {
  if (!s) return ''
  const plan = s.plan || s.maker
  return s.name ? plan + ' “' + s.name + '”' : plan
}

const two = (n: number) => String(n).padStart(2, '0')
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FULL_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export const clock = (ms: number) => {
  const d = new Date(ms)
  return two(d.getHours()) + ':' + two(d.getMinutes())
}

const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/** For a list: the time today, the weekday within a week, else the date. */
export function shortWhen(ms: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  const now = new Date()
  if (sameDay(d, now)) return clock(ms)
  if (now.getTime() - ms < 6 * 86400000) return DAYS[d.getDay()]
  return d.getDate() + ' ' + MONTHS[d.getMonth()]
}

/** For Info: "Mon 23 Nov, 09:12", or "Today, 14:21". */
export function longWhen(ms: number): string {
  if (!ms) return ''
  const d = new Date(ms)
  return (sameDay(d, new Date()) ? 'Today' : DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()]) + ', ' + clock(ms)
}

/** The line that divides a conversation by day. */
export function dayLine(ms: number): string {
  const d = new Date(ms)
  const now = new Date()
  if (sameDay(d, now)) return 'Today'
  return FULL_DAYS[d.getDay()] + ' ' + d.getDate() + ' ' + FULL_MONTHS[d.getMonth()]
}

/** How long something ran: "0:48", "12:40", "1:02:10". */
export function ran(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return (h ? h + ':' + two(m) : String(m)) + ':' + two(s % 60)
}

export const greeting = () => {
  const h = new Date().getHours()
  return h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}
