// How full a subscription is, as Home writes it. A subscription has more than one window (five hours and seven
// days at Claude and at ChatGPT); the node keeps each with its own end (service/Branchy.Service/Meter.cs) and
// `used` is the fuller one that still runs. His words of 13 December 2026: he wants both shown. The bar stays
// the fuller window; beside it stands each window's number, the shorter window first, and what a reader of the
// screen is told names each with its length. There is room for no more beside a name like "ChatGPT Plus" (144
// dots for name and numbers, measured on 14 December 2026). meter.test.ts tries the words.

/** One window of a subscription, as the node hands it on. */
export interface UsedWindow {
  /** Its length in minutes: 300 is five hours, 10080 is seven days. */
  minutes: number
  used: number
  /** When it is empty again (ms); 0 when not known, or when it has ended. */
  resetsAt: number
}

/** A window's length, read out: "5 hours", "7 days". */
export function windowName(minutes: number): string {
  const many = (n: number, one: string) => n + ' ' + one + (n === 1 ? '' : 's')
  return minutes >= 1440 && minutes % 1440 === 0 ? many(minutes / 1440, 'day') : minutes >= 60 && minutes % 60 === 0 ? many(minutes / 60, 'hour') : many(minutes, 'minute')
}

/** The windows with a length, the shorter first. `filter` makes the list anew, so sorting it changes nobody else's. */
const sorted = (windows: UsedWindow[] | undefined): UsedWindow[] => (windows ?? []).filter((w) => w.minutes > 0).sort((a, b) => a.minutes - b.minutes)

/**
 * The words beside a subscription's bar: each window's number when the node knows more than one, the shorter
 * window first ("14% · 47%"), the one number when it knows no windows, and nothing when the tool has not said.
 */
export function usedWords(used: number, windows?: UsedWindow[]): string {
  if (used < 0) return ''
  const list = sorted(windows)
  return list.length > 1 ? list.map((w) => w.used + '%').join(' · ') : used + '%'
}

/** The same for a reader of the screen: "14 percent of 5 hours used, 47 percent of 7 days used". */
export function usedSaid(used: number, windows?: UsedWindow[]): string {
  if (used < 0) return ''
  const list = sorted(windows)
  return list.length > 1 ? list.map((w) => w.used + ' percent of ' + windowName(w.minutes) + ' used').join(', ') : used + ' percent used'
}
