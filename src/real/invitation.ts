/**
 * An invitation as the owner of a hub hands it on: one line a person pastes, and their Branchy finds
 * his hub by itself (his words of 13 December 2026: a code to pass on instead of an address to type,
 * "like Radmin or Hamachi"). The hub's own code is good for one new account and says nothing about
 * where the hub is; this line puts the addresses the hub is reached at in front of it.
 *
 * It is written so that no address is read off it at a glance, and it hides nothing: whoever holds
 * the line can read the addresses out of it, and a Branchy that uses it talks to that computer
 * directly. No server of anybody's stands between the two, so the two computers must reach each
 * other (the same network, or one both joined).
 *
 * The reader is strict: a line that is not exactly this is no invitation, and an address in it is a
 * machine and a port and nothing else.
 */
export interface Invitation {
  /** Where the hub is reached, each as http://machine:port, in the order to try them. */
  addresses: string[]
  /** The hub's own code for one new account; none when the line only says where the hub is. */
  code: string
}

const MARK = 'B1.'
const MOST = 8
const ADDRESS = /^https?:\/\/([A-Za-z0-9.-]{1,253}|\[[0-9A-Fa-f:.]{2,45}\])(:\d{1,5})?$/
const CODE = /^[A-Za-z0-9-]{0,40}$/

const toText = (bytes: string) => btoa(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromText = (text: string) => atob(text.replace(/-/g, '+').replace(/_/g, '/'))

/** An address as it is kept: with http:// when it names no way, without a slash at its end. Nothing when it is no machine and port. */
function addressOf(typed: string): string | null {
  const bare = typed.trim().replace(/\/+$/, '')
  const whole = /^https?:\/\//i.test(bare) ? bare.replace(/^https?/i, (way) => way.toLowerCase()) : 'http://' + bare
  return ADDRESS.test(whole) ? whole : null
}

/** The line for these addresses and this code. Addresses that are numbers come first: a name may mean nothing on another network. Nothing ('') when no address is one. */
export function writeInvitation(addresses: string[], code: string): string {
  const known = [...new Set(addresses.map(addressOf).filter((a): a is string => a !== null))]
  const ordered = known.filter((a) => /\/\/[\d[]/.test(a)).concat(known.filter((a) => !/\/\/[\d[]/.test(a))).slice(0, MOST)
  if (!ordered.length || !CODE.test(code.trim())) return ''
  return MARK + toText(ordered.map((a) => a.replace(/^http:\/\//, '')).join(' ') + '|' + code.trim())
}

/** What a line he pasted holds, or nothing when it is no invitation. */
export function readInvitation(text: string): Invitation | null {
  const line = text.trim()
  if (!line.startsWith(MARK) || line.length > 1200 || !/^[A-Za-z0-9_-]+$/.test(line.slice(MARK.length))) return null
  let inside: string
  try {
    inside = fromText(line.slice(MARK.length))
  } catch {
    return null
  }
  const cut = inside.lastIndexOf('|')
  if (cut < 1) return null
  const code = inside.slice(cut + 1)
  const parts = inside.slice(0, cut).split(' ')
  const addresses = parts.map(addressOf)
  if (!CODE.test(code) || parts.length > MOST || addresses.some((a) => a === null)) return null
  return { addresses: addresses as string[], code }
}

/** What stands for a hub this window reached through an invitation, where its address would stand. */
export const INVITED = 'another computer, by invitation'

/**
 * How a hub on another machine is named on a screen: by its address, unless this window came to it
 * through an invitation. Then the address is not shown: who was handed a line was not handed an
 * address to read (his words of 13 December 2026: a code "that also sort of hides my IPv4").
 */
export const whereWord = (url: string, invited: string[]) => (invited.includes(url) ? INVITED : url.replace(/^https?:\/\//, ''))
