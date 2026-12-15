/**
 * The keys of the program. Each has a name ("Ctrl N") he can change in Settings; this file knows
 * the ones it starts with and whether a pressed key is one of them.
 */
import { node } from './node'

export const KEY_FIRST: Record<string, string> = {
  k_new: 'Ctrl N',
  k_switch: 'Ctrl K',
  k_fold: 'Ctrl B',
  k_places: 'Ctrl 1…5',
  k_stop: 'Esc',
  k_line: 'Shift Enter',
}

export const keyOf = (id: string): string => {
  const own = (node.getState().settings.keys ?? {}) as Record<string, string>
  return own[id] || KEY_FIRST[id] || ''
}

interface Pressed {
  key: string
  ctrlKey: boolean
  altKey: boolean
  shiftKey: boolean
}

const nameOf = (key: string) => (key === 'Escape' ? 'Esc' : key === ' ' ? 'Space' : key.length === 1 ? key.toUpperCase() : key)

/** The pressed keys as they are written in Settings: "Ctrl Shift P". Empty for a modifier alone. */
export function comboOf(e: Pressed): string {
  if (['Control', 'Shift', 'Alt', 'Meta', ''].includes(e.key)) return ''
  return [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : '', nameOf(e.key)].filter(Boolean).join(' ')
}

/** Whether what was pressed is the key with this id. */
export const pressed = (e: Pressed, id: string) => comboOf(e) === keyOf(id)

/** For "Ctrl 1…5": which of the five places was asked for, or -1. */
export function placePressed(e: Pressed): number {
  const combo = keyOf('k_places')
  const lead = combo.replace(/\s*1…5$/, '')
  if (lead === combo || !/^[1-5]$/.test(e.key)) return -1
  const now = [e.ctrlKey ? 'Ctrl' : '', e.altKey ? 'Alt' : '', e.shiftKey ? 'Shift' : ''].filter(Boolean).join(' ')
  return now === lead ? Number(e.key) - 1 : -1
}
