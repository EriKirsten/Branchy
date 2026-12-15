/**
 * Whether an address made with what a hub named stays under that hub's root.
 *
 * The screens put ids a hub handed them into the path of what they ask next ("/reads/" and the id of an ask, a
 * chat, a message, a file). A browser works ".." out before it sends, and what the screens ask a hub on another
 * machine goes through this computer's node with the node's own key. An id like "../../conversations/x/stop"
 * would so be a request to the node itself, signed. No real id holds a dot segment: an address that leaves the
 * root is not asked. It is read with the reader the browser itself uses, so both see the same address.
 */
export function under(root: string, path: string): boolean {
  if (!path.startsWith('/')) return false
  try {
    const from = new URL(root + '/', 'http://here')
    const to = new URL(root + path, 'http://here')
    return to.origin === from.origin && to.pathname.startsWith(from.pathname)
  } catch {
    return false
  }
}
