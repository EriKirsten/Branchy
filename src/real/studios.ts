/**
 * His studios as the screens read them: which studio the Studio place shows, what lies on one level
 * of one, how much room a thing takes there, and where the agent's pointer stands. What a studio
 * is and which things lie on it is the node's to say (service/Branchy.Service/Studios.cs): the
 * conversation's folder, level by level. Nothing here adds a thing or invents one.
 */
import { kindOf } from './files'
import { node, type Studio, type StudioNote, type StudioThing } from './node'

/**
 * The things that lie on a studio: the ones that are there and that he did not take off. One that is gone keeps its
 * place with the node and is not shown. With a level, the things of that folder of the conversation's folder
 * ('' is the folder itself); without one, the things of every level the node has looked at.
 */
export const lyingOn = (studio: Studio, level?: string): StudioThing[] => studio.things.filter((t) => t.lies && !t.off && (level === undefined || (t.in ?? '') === level))

/** His notes on a studio; with a level, the ones he wrote there. */
export const notesOn = (studio: Studio, level?: string): StudioNote[] => (studio.notes || []).filter((k) => level === undefined || (k.in ?? '') === level)

/** "3 things", "1 thing". */
export const thingsWord = (count: number) => count + (count === 1 ? ' thing' : ' things')

/** How many things a folder holds, as its tile says it. The node counts to 999 and no further. */
export const holdsWord = (count: number) => (count <= 0 ? 'Empty' : count >= 999 ? '999+ things' : thingsWord(count))

/** The folders that lead to a level, from the top: each with its name and the level it is. */
export const crumbsOf = (level: string): { name: string; level: string }[] => (level ? level.split('/') : []).map((name, i, all) => ({ name, level: all.slice(0, i + 1).join('/') }))

/**
 * A path of a conversation, from the conversation's folder: "penitent/video/run.mp4". The record names a
 * file whole ("/home/he/Branchy/ab12/penitent/video/run.mp4") or from the folder; the node lists it from
 * the folder. Nothing when it is a whole path that does not lie in that folder, or cannot be told.
 */
export function relOf(folder: string, path: string): string | null {
  if (!path.startsWith('/') && !path.startsWith('~')) return path.replace(/^\.\//, '')
  const root = folder.trim().replace(/\/+$/, '')
  if (!root) return null
  if (path.startsWith(root + '/')) return path.slice(root.length + 1)
  // A folder that begins at his home: the whole path holds it after the name of his home.
  if (!root.startsWith('~/')) return null
  const tail = root.slice(1) + '/'
  const at = path.indexOf(tail)
  return at > 0 && /^\/home\/[^/]+$|^\/root$/.test(path.slice(0, at)) ? path.slice(at + tail.length) : null
}

/** The level a file lies in, by its path from the conversation's folder. */
export const levelOf = (rel: string): string => (rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : '')

/**
 * Where the agent's pointer stands on the level he looks at, for the step it is at: on the file it reads or
 * changes, at the place of a file it is making that is not there yet, or on the folder that leads to its
 * file. Nowhere when its step has no file, or its file lies above or beside what he looks at.
 */
export interface Aim { at: 'thing' | 'folder' | 'new' | ''; path: string; writes: boolean }
export function aimOf(step: { face: string; file: string } | null | undefined, folder: string, level: string, things: StudioThing[]): Aim {
  const none: Aim = { at: '', path: '', writes: false }
  if (!step || !step.file) return none
  const writes = step.face === 'write'
  const rel = relOf(folder, step.file)
  const here = things.filter((t) => (t.in ?? '') === level)
  const same = here.find((t) => !t.folder && (t.path === step.file || (rel !== null && relOf(folder, t.path) === rel)))
  if (same) return { at: 'thing', path: same.path, writes }
  if (rel === null) return none
  const lies = levelOf(rel)
  if (lies === level) return writes ? { at: 'new', path: rel, writes } : none
  if (level && !lies.startsWith(level + '/')) return none
  const next = (level ? level + '/' : '') + lies.slice(level ? level.length + 1 : 0).split('/')[0]
  const door = here.find((t) => t.folder && relOf(folder, t.path) === next)
  return door ? { at: 'folder', path: door.path, writes } : none
}

// Where the node lays a new thing (Studios.cs): the first free place of rows of three. Said here once more, for
// the place of a file that is being made and is not there yet.
const LAY = { left: 40, top: 96, step: 252, row: 224, across: 3, wide: 216, high: 206 }
export function freePlace(things: { x: number; y: number }[], notes: { x: number; y: number; w: number; h: number }[]): [number, number] {
  for (let n = 0; ; n += 1) {
    const x = LAY.left + LAY.step * (n % LAY.across)
    const y = LAY.top + LAY.row * Math.floor(n / LAY.across)
    if (things.some((t) => Math.abs(t.x - x) < LAY.wide && Math.abs(t.y - y) < LAY.high)) continue
    if (notes.some((k) => k.x < x + LAY.wide && k.x + k.w > x && k.y < y + LAY.high && k.y + k.h > y)) continue
    return [x, y]
  }
}

/** The studio the Studio place shows: the one of that conversation; without one, the studio that changed last. Nothing when he has none. */
export function studioFor(conversation: string, list: Studio[] = node.getState().studios): Studio | undefined {
  return list.find((s) => s.conversation === conversation) ?? [...list].sort((a, b) => b.changedAt - a.changedAt)[0]
}

/** How a thing is drawn: a picture and a video show themselves; a folder is its sign alone, a sound a bar to play it; a document, a 3D file and a text get a drawing of their kind; anything else its name alone. */
export type Tile = 'picture' | 'film' | 'folder' | 'sound' | 'pdf' | 'cube' | 'text' | 'plain'
export const tileOf = (path: string, folder = false): Tile => {
  if (folder) return 'folder'
  const kind = kindOf(path)
  return kind === 'image' ? 'picture' : kind === 'video' ? 'film' : kind === 'sound' ? 'sound' : kind === 'pdf' ? 'pdf' : kind === 'model' ? 'cube' : kind === 'text' ? 'text' : 'plain'
}

/** The room a thing takes, as the canvas draws its kinds; a picture's and a video's is its own once it is known. */
export const ROOM: Record<Tile, [number, number]> = { picture: [200, 136], film: [200, 136], folder: [104, 76], sound: [220, 48], pdf: [130, 170], cube: [160, 130], text: [150, 180], plain: [160, 130] }

/**
 * The folder he holds things over: the one that lies on top where his pointer is, and is not among what he
 * holds. Nothing ('') when no folder lies there.
 */
export function folderAt(folders: { id: string; x: number; y: number; w: number; h: number }[], point: [number, number], held: string[]): string {
  const under = [...folders].reverse().find((f) => !held.includes(f.id) && point[0] >= f.x && point[0] <= f.x + f.w && point[1] >= f.y && point[1] <= f.y + f.h)
  return under ? under.id : ''
}

/**
 * The thing that came onto a level since it was last seen and that he did not put there himself: the last of
 * them. Nothing ('') when none came, or when the level was not seen before.
 */
export function cameOn(before: string[] | null, now: string[], own: string[]): string {
  if (!before) return ''
  const came = now.filter((key) => !before.includes(key) && !own.includes(key))
  return came.length ? came[came.length - 1] : ''
}

/** What a picked thing is called over the box: a folder says that it is one. */
export const chipName = (name: string, folder: boolean): string => (folder ? name + ' folder' : name)

/** The part of a file's name before its ending: what is marked when he gives it another name. */
export const stemOf = (name: string): number => (name.lastIndexOf('.') > 0 ? name.lastIndexOf('.') : name.length)

/** A note as the canvas puts one down, how high one can get as he writes, and how many characters it takes (the node's limit: Studios.cs, NoteLongest). */
export const NOTE = { w: 170, h: 76, highest: 1200, longest: 2000 }

/** What a note is called where a thing has a name: how it begins, on one line. */
export const noteName = (text: string): string => text.replace(/\s+/g, ' ').trim().slice(0, 28) || 'Note'

const ext = (path: string) => (path.includes('.') ? (path.split('.').pop() ?? '').toLowerCase() : '')

/** What a file is, in two words, for the head of its menu. */
export function kindWord(path: string): string {
  const kind = kindOf(path)
  const e = ext(path)
  if (kind === 'image') return e.toUpperCase() + ' picture'
  if (kind === 'pdf') return 'PDF document'
  if (kind === 'model') return e === 'blend' ? 'Blender file' : '3D file'
  if (kind === 'video') return e.toUpperCase() + ' video'
  if (kind === 'sound') return e.toUpperCase() + ' sound'
  if (kind === 'pack') return e.toUpperCase() + ' file'
  return e === 'md' ? 'Markdown text' : e === 'csv' || e === 'tsv' ? 'Table' : 'Text'
}

/**
 * The way a file opens from its menu, as the canvas names them: a .blend and a .glb in Blender, a .pdf in the PDF
 * reader, each through the program Windows has for it; anything else in the viewer.
 */
export type Way = 'Open' | 'Open in Blender' | 'Open in the PDF reader'
export const wayOf = (path: string): Way => {
  const e = ext(path)
  return e === 'blend' || e === 'glb' ? 'Open in Blender' : e === 'pdf' ? 'Open in the PDF reader' : 'Open'
}

/** His message from the studio: the notes he picked go as their text, each a paragraph of its own, before what he wrote. No word is added. */
export const sentText = (notes: string[], draft: string): string => notes.map((t) => t.trim()).concat(draft.trim()).filter(Boolean).join('\n\n')

/** A picture as large as it is, made smaller until it fits 200 by 190; never smaller than 48 a side, so it can be taken hold of. */
export function fitted(width: number, height: number): [number, number] {
  if (!(width > 0) || !(height > 0)) return ROOM.picture
  const k = Math.min(1, 200 / width, 190 / height)
  return [Math.max(48, Math.round(width * k)), Math.max(48, Math.round(height * k))]
}
