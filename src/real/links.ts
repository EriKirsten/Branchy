/** Links in an agent's answer that name a file on this computer. Kept apart from the screens so it can be tested alone. */

/**
 * What a link points at when it is a file on this computer: its path, without "file://", a line number
 * ("src/a.ts:12", "src/a.ts#L12") or a title. Nothing for an address of the web or anything that is no path.
 */
export function localPath(target: string): string {
  let path = target.trim().replace(/\s+"[^"]*"$/, '').replace(/^<(.*)>$/, '$1').replace(/^file:\/\//, '')
  if (/^[a-z][a-z0-9+-]*:/i.test(path) || path.startsWith('#') || path.startsWith('//')) return ''
  if (/%[0-9a-f]{2}/i.test(path)) { try { path = decodeURIComponent(path) } catch { /* it stays as written */ } }
  path = path.replace(/#L?\d+(-L?\d+)?$/, '').replace(/(\.[A-Za-z0-9]+):\d+(:\d+)?$/, '$1')
  return path.includes('/') || /\.[A-Za-z0-9]{1,8}$/.test(path) ? path : ''
}
