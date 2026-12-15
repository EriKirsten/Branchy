/**
 * What he wrote and has not sent stays where he wrote it: the words and the files beside them, by
 * the place (a conversation, a task's box, a chat with people). It goes when he sends it, when he
 * empties the box, or when the conversation is deleted.
 *
 * It is held here while Branchy is open, and written into the window's own storage on this computer,
 * so it is still there after Branchy was closed. A file that was only chosen and not given to
 * anything yet cannot be written there: it is held while Branchy is open, and no longer.
 */
type Fields = Record<string, unknown>

const KEY = 'branchy.unsent'
/** No more places than this are written down; the ones he wrote in longest ago go first. */
const MOST = 200
/** Longer words than this are held but not written down. */
const LONGEST = 200_000

const held = new Map<string, Fields>()
const listeners = new Set<(place: string, fields: Fields) => void>()
let timer: ReturnType<typeof setTimeout> | null = null

const store = (): Storage | null => {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage
  } catch {
    return null
  }
}

/** True for what can be written down as it is: words, numbers, lists and plain things of them. Not a chosen file. */
function plain(value: unknown): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return true
  if (Array.isArray(value)) return value.every(plain)
  if (typeof value === 'object') return Object.getPrototypeOf(value) === Object.prototype && Object.values(value as Fields).every(plain)
  return false
}

const nothing = (value: unknown) => value === undefined || value === null || value === '' || value === false || (Array.isArray(value) && value.length === 0)
const empty = (fields: Fields) => Object.values(fields).every(nothing)

function same(a: Fields | undefined, b: Fields): boolean {
  if (!a) return false
  const names = Object.keys(b)
  return names.length === Object.keys(a).length && names.every((n) => a[n] === b[n])
}

function write() {
  timer = null
  const box = store()
  if (!box) return
  const out: Record<string, Fields> = {}
  for (const [place, fields] of [...held].slice(-MOST)) {
    const kept: Fields = {}
    for (const [name, value] of Object.entries(fields)) if (plain(value) && !(typeof value === 'string' && value.length > LONGEST)) kept[name] = value
    if (!empty(kept)) out[place] = kept
  }
  try {
    if (Object.keys(out).length) box.setItem(KEY, JSON.stringify(out))
    else box.removeItem(KEY)
  } catch {
    // The storage is full or closed: what he wrote is still held while Branchy is open.
  }
}

function later() {
  if (timer === null) timer = setTimeout(write, 250)
}

function read() {
  const box = store()
  if (!box) return
  try {
    const found = JSON.parse(box.getItem(KEY) ?? 'null') as Record<string, Fields> | null
    if (!found || typeof found !== 'object') return
    for (const [place, fields] of Object.entries(found)) if (fields && typeof fields === 'object' && plain(fields) && !empty(fields)) held.set(place, fields)
  } catch {
    // What stood there cannot be read: he starts with empty boxes.
  }
}

read()
// Closed before the next writing was due: it is written now.
if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { if (timer !== null) { clearTimeout(timer); write() } })

/** What he wrote at a place and did not send, or nothing. */
export const unsent = (place: string): Fields | null => (place ? held.get(place) ?? null : null)

/** Holds what stands in a place's box now. Nothing in it: the place is forgotten. */
export function holdUnsent(place: string, fields: Fields) {
  if (!place) return
  // Only what holds something is kept: an empty list or no words are not put back over a box's own beginning.
  const kept = Object.fromEntries(Object.entries(fields).filter(([, value]) => !nothing(value)))
  if (empty(kept)) {
    if (held.delete(place)) later()
    return
  }
  if (same(held.get(place), kept)) return
  // The place he wrote in last stands last.
  held.delete(place)
  held.set(place, kept)
  later()
}

/**
 * One more thing for a list at a place: a file that was given while he may have gone elsewhere. The
 * screen that shows the place, if one does, hears of it.
 */
export function addUnsent(place: string, name: string, value: unknown) {
  if (!place) return
  const fields = held.get(place) ?? {}
  const list = [...(Array.isArray(fields[name]) ? (fields[name] as unknown[]) : []), value]
  held.delete(place)
  held.set(place, { ...fields, [name]: list })
  later()
  for (const tell of listeners) tell(place, { [name]: list })
}

/** Forgets what was written at the places that match: their conversation is gone. */
export function dropUnsent(match: (place: string) => boolean) {
  let any = false
  for (const place of [...held.keys()]) if (match(place)) any = held.delete(place) || any
  if (any) later()
}

export function onUnsent(tell: (place: string, fields: Fields) => void): () => void {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

/** For the tests: everything forgotten, and read again from the storage. */
export function rereadUnsent() {
  if (timer !== null) { clearTimeout(timer); write() }
  held.clear()
  read()
}
