/**
 * Makes updates go on the screens' side (update.ts decides, the window's Updater.cs works).
 *
 * It listens to what the window says of a new version and keeps it for Settings. And it asks the hub he is signed
 * in to: a hub passes on the version its own computer holds (the hub's Releases.cs), so a computer with no project
 * folder gets its versions from the computer that has one. The hub's note and a ticket for the package go to the
 * window, which believes none of it unchecked: the maker's signature first, then every byte of the package.
 *
 * The hub of this computer's own service is not asked: what it would pass on lies in this computer's own folder,
 * and the window looks there itself. In a browser there is no window and nothing here does anything.
 */
import { createStore } from 'zustand/vanilla'
import { hub } from './hub'
import { hubActions } from './hubClient'
import { nodeUrl } from './node'
import { HUB_EVERY_MS, noteOf, offers, statusOf, type ReleaseNote, type UpdateStatus } from './update'

interface WindowApi {
  updateState?: () => void
  checkUpdate?: () => void
  offerUpdate?: (offer: { url: string; ticket: string; note: ReleaseNote }) => void
  restart?: () => void
}

const api = (window as unknown as { branchyWindow?: WindowApi }).branchyWindow

export const update = createStore<{ status: UpdateStatus | null }>(() => ({ status: null }))

let offered = ''
let asking = false

async function askHub(asked: boolean) {
  const h = hub.getState()
  if (!api?.offerUpdate || asking || h.state !== 'signedIn' || !h.url || h.url === nodeUrl) return
  asking = true
  try {
    const note = noteOf(await hubActions.release())
    if (!note || !offers(note, update.getState().status, offered, asked)) return
    const { ticket } = await hubActions.releaseTicket()
    offered = note.version
    api.offerUpdate({ url: h.url, ticket, note })
  } catch {
    // The hub is away, is one from before hubs passed versions on, or gave its tickets for this hour: the next ask tries again.
  } finally {
    asking = false
  }
}

/** Listens to the window and asks the hub when he is signed in to one elsewhere. Returns what undoes it. */
export function startUpdates(): () => void {
  if (!api?.updateState) return () => {}
  const onSaid = (e: Event) => {
    const status = statusOf((e as CustomEvent<unknown>).detail)
    if (!status) return
    const first = !update.getState().status
    update.setState({ status })
    if (first) void askHub(false)
  }
  window.addEventListener('branchy-update', onSaid)
  api.updateState()
  let signedIn = hub.getState().state === 'signedIn'
  const stopHub = hub.subscribe((h) => {
    const now = h.state === 'signedIn'
    if (now && !signedIn) void askHub(false)
    signedIn = now
  })
  const timer = setInterval(() => void askHub(false), HUB_EVERY_MS)
  return () => {
    window.removeEventListener('branchy-update', onSaid)
    stopHub()
    clearInterval(timer)
  }
}

export const updateActions = {
  /** "Check for updates": the window looks into its own folder (or its project folder), and the hub is asked. */
  check: () => {
    api?.checkUpdate?.()
    void askHub(true)
  },
  /** "Restart now": Branchy starts again as the version that waits. Its service starts anew, so agents that work stop. */
  restart: () => api?.restart?.(),
}
