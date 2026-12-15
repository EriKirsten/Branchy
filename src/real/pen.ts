// The pen of the Studio (P): he circles a part by hand, in one of three inks. The loop stays on the studio as a
// thin line with its name ("Part 1"), stands in the message box as a small picture, and goes with the message as a
// picture of what he circled; then it is gone. His words of 14 December 2026: he circles what is wrong and it goes
// straight to the chat. Everything that needs no screen is decided here and tried in pen.test.ts; `pictureOf`
// draws the picture and is tried in a browser. No word is added to his message: the picture is a file he gives.

export type Point = [number, number]

/** A loop he drew on a level of a studio, in the studio's own measure. */
export interface Loop {
  id: string
  /** Its number: "Part 3". A number is not given twice while a loop holds it. */
  n: number
  /** The ink's name: t1, red or green. */
  ink: string
  /** The level it was drawn on ('' is the top). */
  in: string
  pts: Point[]
}

/** Where a thing lies and how large it is. */
export interface Lying {
  x: number
  y: number
  w: number
  h: number
}

/** A thing as the picture of a part draws it. */
export interface Drawn extends Lying {
  /** The name written with it; empty for a note. */
  name: string
  /** A note's words; empty for a file. */
  text: string
  /** The address of a picture that is drawn as it is; empty for everything else. */
  src: string
}

/** The three inks, in the order of the buttons: the name and what a button is called. */
export const INKS: [string, string][] = [['t1', 'White ink'], ['red', 'Red ink'], ['green', 'Green ink']]

const r1 = (v: number) => Math.round(v * 10) / 10

/** The line through his points as the path of a drawing: smooth between them, as the canvas draws it. */
export function lineOf(pts: Point[]): string {
  const first = pts[0]
  const end = pts.at(-1)
  if (!first || !end || pts.length < 2) return ''
  let d = 'M' + r1(first[0]) + ' ' + r1(first[1])
  for (let i = 1; i < pts.length - 1; i += 1) {
    const a = pts[i]
    const b = pts[i + 1]
    if (a && b) d += 'Q' + r1(a[0]) + ' ' + r1(a[1]) + ' ' + r1((a[0] + b[0]) / 2) + ' ' + r1((a[1] + b[1]) / 2)
  }
  return d + 'L' + r1(end[0]) + ' ' + r1(end[1])
}

/** The smallest box around his points. */
export function boxOf(pts: Point[]): Lying {
  if (!pts.length) return { x: 0, y: 0, w: 0, h: 0 }
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }
}

/** What he drew is a loop when it has more than three points and is more than 12 wide and 12 high: a mere press leaves nothing. */
export function isLoop(pts: Point[]): boolean {
  if (pts.length <= 3) return false
  const b = boxOf(pts)
  return b.w > 12 && b.h > 12
}

export const partName = (n: number) => 'Part ' + n

/** The number of the next loop: one more than the highest that is there. */
export const nextN = (loops: { n: number }[]) => loops.reduce((most, l) => Math.max(most, l.n), 0) + 1

/** The name of the file a part goes with the message as. */
export const fileOf = (n: number) => 'part-' + n + '.png'

/** Where the name of a loop stands: over its highest point. */
export function tagOf(pts: Point[]): Point {
  const top = pts.reduce<Point>((m, p) => (p[1] < m[1] ? p : m), pts[0] ?? [0, 0])
  return [Math.round(top[0] - 30), Math.round(boxOf(pts).y - 24)]
}

/** The piece of a thing that lies inside a box, or null when none does. */
function cut(thing: Lying, box: Lying): Lying | null {
  const x = Math.max(thing.x, box.x)
  const y = Math.max(thing.y, box.y)
  const r = Math.min(thing.x + thing.w, box.x + box.w)
  const b = Math.min(thing.y + thing.h, box.y + box.h)
  return r > x && b > y ? { x, y, w: r - x, h: b - y } : null
}

/**
 * The small picture of a part for the message box: the things inside the loop's box, cut at its edges, and the
 * loop's line, all fitted into `w` by `h` with `pad` around. `at` says which thing of the list a piece is of.
 */
export function smallOf(pts: Point[], things: Lying[], w: number, h: number, pad: number): { things: (Lying & { at: number })[]; d: string } {
  const b = boxOf(pts)
  const k = Math.min((w - 2 * pad) / Math.max(b.w, 1), (h - 2 * pad) / Math.max(b.h, 1))
  const ox = (w - b.w * k) / 2 - b.x * k
  const oy = (h - b.h * k) / 2 - b.y * k
  const pieces: (Lying & { at: number })[] = []
  things.forEach((thing, at) => {
    const q = cut(thing, b)
    if (q) pieces.push({ x: r1(q.x * k + ox), y: r1(q.y * k + oy), w: r1(q.w * k), h: r1(q.h * k), at })
  })
  return { things: pieces, d: lineOf(pts.map((p): Point => [p[0] * k + ox, p[1] * k + oy])) }
}

/** The edge left around a part in its picture, and the longest side a picture may have. */
const EDGE = 16
const MOST = 1600

/** How large the picture of a part is, and how many of its dots one of the studio's is: twice, less for a very large part. */
export function sizeOf(pts: Point[]): { w: number; h: number; k: number } {
  const b = boxOf(pts)
  const w = b.w + 2 * EDGE
  const h = b.h + 2 * EDGE
  return { w, h, k: Math.min(2, MOST / Math.max(w, h)) }
}

/** A picture's file read for drawing, or null when it cannot be read. */
export async function loadPicture(src: string): Promise<ImageBitmap | null> {
  try {
    const answer = await fetch(src)
    return answer.ok ? await createImageBitmap(await answer.blob()) : null
  } catch {
    return null
  }
}

/** The words of a thing, broken into lines no wider than `width`, as many as `most`. */
function linesIn(ctx: CanvasRenderingContext2D, words: string, width: number, most: number): string[] {
  const lines: string[] = []
  for (const paragraph of words.split('\n')) {
    let line = ''
    for (const word of paragraph.split(' ')) {
      const next = line ? line + ' ' + word : word
      if (line && ctx.measureText(next).width > width) {
        lines.push(line)
        line = word
      } else line = next
    }
    lines.push(line)
  }
  return lines.slice(0, Math.max(1, most))
}

/**
 * The picture of a part, as a file for the message: the ground, every thing that reaches into the loop's box (a
 * picture as it is, a note with its words, any other file as a tile with its name), and his line in its ink.
 * `colour` gives the colour of a name of the appearance (ground, raised, pick, frame, t1, t2, red, green).
 */
export async function pictureOf(loop: Pick<Loop, 'n' | 'ink' | 'pts'>, things: Drawn[], colour: (name: string) => string, load: (src: string) => Promise<ImageBitmap | null> = loadPicture): Promise<File> {
  const b = boxOf(loop.pts)
  const { w, h, k } = sizeOf(loop.pts)
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(w * k))
  canvas.height = Math.max(1, Math.round(h * k))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('The picture could not be drawn')
  const frame: Lying = { x: b.x - EDGE, y: b.y - EDGE, w, h }
  ctx.scale(k, k)
  ctx.translate(-frame.x, -frame.y)
  ctx.fillStyle = colour('ground')
  ctx.fillRect(frame.x, frame.y, w, h)
  ctx.textBaseline = 'top'
  ctx.font = '12px "Segoe UI", system-ui, sans-serif'
  for (const thing of things) {
    if (!cut(thing, frame)) continue
    const picture = thing.src ? await load(thing.src) : null
    ctx.beginPath()
    ctx.roundRect(thing.x, thing.y, thing.w, thing.h, 8)
    ctx.fillStyle = colour(thing.text ? 'pick' : 'raised')
    ctx.fill()
    if (picture) {
      ctx.save()
      ctx.clip()
      ctx.drawImage(picture, thing.x, thing.y, thing.w, thing.h)
      ctx.restore()
      picture.close()
    } else {
      ctx.fillStyle = colour('t2')
      linesIn(ctx, thing.text || thing.name, thing.w - 16, Math.floor((thing.h - 12) / 16)).forEach((line, i) => ctx.fillText(line, thing.x + 8, thing.y + 8 + i * 16, thing.w - 16))
    }
    ctx.lineWidth = 1
    ctx.strokeStyle = colour('frame')
    ctx.stroke()
    // A picture says nothing of what it is called: its name stands under it.
    if (picture && thing.name) {
      ctx.fillStyle = colour('t2')
      ctx.fillText(thing.name, thing.x, thing.y + thing.h + 4, Math.max(thing.w, 120))
    }
  }
  ctx.strokeStyle = colour(loop.ink)
  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke(new Path2D(lineOf(loop.pts)))
  const blob = await new Promise<Blob | null>((done) => { canvas.toBlob(done, 'image/png') })
  if (!blob) throw new Error('The picture could not be drawn')
  return new File([blob], fileOf(loop.n), { type: 'image/png' })
}
