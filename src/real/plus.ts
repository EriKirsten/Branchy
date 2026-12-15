/**
 * The "+" beside a message box: one menu for what goes with a message and for how it is answered
 * (his words of 13 December 2026). The Terminal's box and the Studio's box both show these rows; what
 * a row does is the screen's, because each opens its own list. A row that leads to a list says so with
 * `more`; a row that stands for a choice says the choice he has now.
 */
export interface PlusRow {
  name: string
  /** What is chosen now, for a row that stands for a choice. */
  now: string
  /** It opens a list. */
  more: boolean
  /** A line stands over it: a new part of the menu begins. */
  rule: boolean
  /** Its drawing, as the path of a 24 by 24 picture. */
  d: string
  run: () => void
}

/** What the rows do. A screen that cannot connect a conversation leaves `connect` out, and the row with it. */
export interface PlusDoes {
  files: () => void
  folder: () => void
  connect?: () => void
  skills: () => void
  model: () => void
  mode: () => void
}

const DRAWN = {
  files: 'M14 3H7a2 2 0 00-2 2v14a2 2 0 002 2h10a2 2 0 002-2V8zM14 3v5h5',
  folder: 'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2z',
  connect: 'M16 12a4 4 0 11-8 0 4 4 0 018 0zM16 8v5a2.5 2.5 0 005 0v-1a9 9 0 10-3.5 7.1',
  skills: 'M15 4L9 20',
  model: 'M12 3l2.4 6.6L21 12l-6.6 2.4L12 21l-2.4-6.6L3 12l6.6-2.4z',
  mode: 'M12 3l7 3v5c0 4.5-3 8.5-7 10-4-1.5-7-5.5-7-10V6z',
}

/**
 * The rows, in their order: what goes with the message, then what the message may lean on, then how
 * it is answered. `skillsName` is "Skills and commands" where the box knows commands, "Skills" where
 * it does not.
 */
export function plusRows(does: PlusDoes, now: { model: string; effort: string; mode: string }, skillsName = 'Skills and commands'): PlusRow[] {
  const row = (name: string, d: string, run: () => void, more = false, said = ''): PlusRow => ({ name, now: said, more, rule: false, d, run })
  const parts: PlusRow[][] = [
    [row('Add files…', DRAWN.files, does.files), row('Add a folder…', DRAWN.folder, does.folder)],
    [...(does.connect ? [row('Connect a conversation', DRAWN.connect, does.connect, true)] : []), row(skillsName, DRAWN.skills, does.skills, true)],
    [row('Model', DRAWN.model, does.model, true, [now.model, now.effort].filter(Boolean).join(' ')), row('What it may do', DRAWN.mode, does.mode, true, now.mode)],
  ]
  return parts.flatMap((part, i) => part.map((r, k) => ({ ...r, rule: i > 0 && k === 0 })))
}
