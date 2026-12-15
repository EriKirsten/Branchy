/**
 * Branchy keeping itself up to date, as the screens see it: every decision about it that needs no window.
 *
 * The window does the work (desktop/Branchy.Desktop/Updater.cs): it finds a new version, checks that the maker
 * signed it, puts it beside the one that runs, and says where it stands. The screens show that in Settings, About
 * ("Version", with "Check for updates" and, once a version waits, "Restart now"), and they do one thing the window
 * cannot: ask the hub he is signed in to (updating.ts makes that go). What the window said and what a hub handed
 * on are read strictly here, the row's words and its button are decided here, and so is whether a note of the hub
 * goes to the window; update.test.ts tries each.
 */
export type UpdateState = 'off' | 'checking' | 'current' | 'building' | 'fetching' | 'installing' | 'ready' | 'failed'

/** Where the window stands. `version` is the version that runs; for "ready" `detail` is the version that waits. */
export interface UpdateStatus {
  state: UpdateState
  detail: string
  version: string
}

/** The note that goes with a packed version, as the hub hands it on (the window's Release.cs reads it the same way). */
export interface ReleaseNote {
  version: string
  made: number
  size: number
  sha256: string
  signature: string
}

const STATES: UpdateState[] = ['off', 'checking', 'current', 'building', 'fetching', 'installing', 'ready', 'failed']

/** What the window said, read strictly: a state it knows and plain text, or nothing. */
export function statusOf(said: unknown): UpdateStatus | null {
  if (!said || typeof said !== 'object') return null
  const { state, detail, version } = said as Record<string, unknown>
  const known = STATES.find((s) => s === state)
  if (!known || typeof version !== 'string') return null
  return { state: known, detail: typeof detail === 'string' ? detail.slice(0, 400) : '', version: version.slice(0, 60) }
}

/** A note as a hub hands it on, or nothing when it is not one. The window checks it again, and its signature. */
export function noteOf(said: unknown): ReleaseNote | null {
  if (!said || typeof said !== 'object') return null
  const { version, made, size, sha256, signature } = said as Record<string, unknown>
  if (typeof version !== 'string' || !/^[a-z0-9]+(-[a-z0-9]+)?$/.test(version) || version.length > 40) return null
  if (typeof made !== 'number' || !Number.isSafeInteger(made) || made <= 0 || typeof size !== 'number' || !Number.isSafeInteger(size) || size <= 0) return null
  if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(sha256) || typeof signature !== 'string' || !signature || signature.length > 400) return null
  return { version, made, size, sha256, signature }
}

/** The words under "Version" in Settings. */
export function lineOf(status: UpdateStatus | null): string {
  if (!status) return ''
  const words: Record<UpdateState, string> = {
    off: status.detail,
    checking: 'Checking…',
    current: 'Up to date',
    building: 'Building the new version…',
    fetching: 'Getting the new version…',
    installing: 'Putting the new version in place…',
    ready: 'A new version is ready',
    failed: status.detail || 'The new version could not be taken',
  }
  const line = words[status.state]
  // Which version runs stands beside it while nothing else is to be said: he asked more than once which one he is
  // on. Beside a version that waits stands that one's name, not the one that runs.
  if (status.state === 'current') return line + ' · ' + status.version
  return status.state === 'ready' && status.detail ? line + ' · ' + status.detail : line
}

/** What the button beside it does: nothing while the window works, the restart once a version waits. */
export function buttonOf(status: UpdateStatus | null): '' | 'Check for updates' | 'Restart now' {
  if (!status || status.state === 'off') return ''
  if (status.state === 'ready') return 'Restart now'
  return status.state === 'current' || status.state === 'failed' ? 'Check for updates' : ''
}

/**
 * Whether a note of the hub is handed to the window. Not the version that runs, not the one that waits already,
 * not while the window works, and not the one this window handed over before, unless that did not work or he asks.
 */
export function offers(note: ReleaseNote, status: UpdateStatus | null, offered: string, asked: boolean): boolean {
  if (!status || status.state === 'off') return false
  if (note.version === status.version) return false
  if (status.state === 'ready' && status.detail === note.version) return false
  if (status.state !== 'current' && status.state !== 'failed' && status.state !== 'ready') return false
  return asked || status.state === 'failed' || offered !== note.version
}

/** Between two asks of the hub by itself (ms). */
export const HUB_EVERY_MS = 30 * 60 * 1000
