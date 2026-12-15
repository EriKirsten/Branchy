/**
 * Every screen and piece of the design canvas, made known to the runtime, and the map from a
 * board of the canvas (`PopT3TermAsk.dc.html`) to the screen and state it shows.
 */
import shared from 'virtual:dc-shared'
import rows from '../../design/canvas/t3-src/_rows.json'
import { register, type DcDef } from './runtime'

const sources = import.meta.glob<DcDef>('../../design/canvas/t3-src/*.txt', { query: '?dc', import: 'default', eager: true })

export const defs: Record<string, DcDef> = {}
for (const def of Object.values(sources)) {
  defs[def.name] = def
  register(def)
}

if (typeof document !== 'undefined' && !document.querySelector('style[data-dc="shared"]')) {
  const el = document.createElement('style')
  el.setAttribute('data-dc', 'shared')
  el.textContent = shared
  document.head.appendChild(el)
}

export interface Board {
  screen: string
  start: string
}

type Row = { screen: string; states: [string, string, string, boolean, string, string][] }

/** Board file name without `.dc.html` -> what it shows. */
export const boards: Record<string, Board> = {}
for (const row of rows as unknown as Row[]) {
  boards[row.screen] = { screen: row.screen, start: '' }
  for (const state of row.states) boards[state[0]] = state[1] ? { screen: state[5] || row.screen, start: state[1] } : { screen: state[0], start: '' }
}

export const boardOf = (file: string): Board | null => boards[file.replace(/\.dc\.html$/, '')] ?? null
