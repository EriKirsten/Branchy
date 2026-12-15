/**
 * The skills in the list that opens when a box begins with a slash: his own, then the ones that come
 * with Branchy, each with the line that says what it does.
 */
import type { Skill } from './node'

/** What a skill does, in one line: the first line of its text. */
export const whatOf = (text: string) => text.trim().split('\n')[0].replace(/^#+\s*/, '').replace(/\.$/, '')

export interface SlashRow {
  name: string
  note: string
  locked: boolean
  pick: (e?: { currentTarget?: Element | null }) => void
}
export interface SlashPart {
  name: string
  gap: string
  rows: SlashRow[]
}

/**
 * The parts of the list for what stands in a box: nothing unless it is a slash and the beginning of a
 * name. A pressed row is written into the box by `write`, and the cursor is put back behind it.
 */
export function skillParts(skills: Skill[], draft: string, write: (words: string) => void): SlashPart[] {
  if (!/^\/[a-z0-9-]*$/.test(draft)) return []
  const rows = (locked: boolean): SlashRow[] =>
    skills
      .filter((k) => !!k.locked === locked && ('/' + k.name).startsWith(draft))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((k) => ({
        name: '/' + k.name,
        note: whatOf(k.text),
        locked,
        pick: (e) => {
          const box = e?.currentTarget?.closest('.box')?.querySelector('textarea') ?? null
          write('/' + k.name + ' ')
          setTimeout(() => { if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length) } }, 0)
        },
      }))
  return [{ name: 'Your skills', rows: rows(false) }, { name: 'Comes with Branchy', rows: rows(true) }].filter((g) => g.rows.length).map((g, i) => ({ ...g, gap: i ? '6px' : '0' }))
}

/** The skill a message begins with ("/name", or "/skill" and the name), or nothing. */
export function skillAt(skills: Skill[], text: string): string {
  const found = text.trim().match(/^\/(?:skill\s+)?([a-z0-9-]+)/)
  return found && skills.some((k) => k.name === found[1]) ? found[1] : ''
}
