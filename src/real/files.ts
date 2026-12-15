/**
 * Files he gives to a conversation and files a conversation shows: choosing them, putting them into
 * the conversation's folder, and where a picture or a text can be read from.
 */
import { nodeToken, nodeUrl } from './node'

/** Opens the computer's own file chooser. Resolves with nothing when he closes it. */
export function pickFiles(accept = ''): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.multiple = true
    if (accept) input.accept = accept
    input.onchange = () => resolve(Array.from(input.files ?? []))
    input.oncancel = () => resolve([])
    input.click()
  })
}

/** The most files a folder gives at once. */
export const FOLDER_MOST = 100

/**
 * Of the files a chosen folder holds, the ones that are given: those in it and below, without hidden
 * names and without the folders tools fill (the same a studio leaves out), up to `most`. `left` says
 * how many more there were.
 */
export function folderFiles(list: File[], most = FOLDER_MOST): { files: File[]; left: number } {
  const skipped = (part: string) => part.startsWith('.') || part === 'node_modules' || part === '__pycache__'
  // The first part is the name of the folder he chose: it is his choice, whatever it is called.
  const shown = list.filter((f) => !(f.webkitRelativePath || f.name).split('/').slice(f.webkitRelativePath ? 1 : 0).some(skipped))
  return { files: shown.slice(0, most), left: Math.max(0, shown.length - most) }
}

/** Opens the computer's own chooser for a folder. Resolves with its files (see `folderFiles`), or with none when he closes it. */
export function pickFolder(): Promise<{ files: File[]; left: number }> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.webkitdirectory = true
    input.onchange = () => resolve(folderFiles(Array.from(input.files ?? [])))
    input.oncancel = () => resolve({ files: [], left: 0 })
    input.click()
  })
}

/** What Branchy says when a folder held more files than it gives at once; nothing when it did not. */
export const leftWords = (left: number) => (left > 0 ? 'A folder gives up to ' + FOLDER_MOST + ' files at once: ' + left + (left === 1 ? ' was' : ' were') + ' left out' : '')

/**
 * A picture made small and square for a person's circle: its middle, 256 points wide. Throws when
 * the file is not a picture the screen can read.
 */
export async function squareOf(file: File, side = 256): Promise<Blob> {
  const bitmap = await createImageBitmap(file)
  try {
    const canvas = document.createElement('canvas')
    canvas.width = side
    canvas.height = side
    const pen = canvas.getContext('2d')
    if (!pen) throw new Error('No picture can be drawn here')
    const part = Math.min(bitmap.width, bitmap.height)
    pen.drawImage(bitmap, (bitmap.width - part) / 2, (bitmap.height - part) / 2, part, part, 0, 0, side, side)
    return await new Promise<Blob>((done, fail) => canvas.toBlob((made) => (made ? done(made) : fail(new Error('The picture could not be made'))), 'image/webp', 0.9))
  } finally {
    bitmap.close()
  }
}

export interface Kept {
  /** Where it lies, from the conversation's folder. */
  path: string
  name: string
  size: number
}

/** A file of a kit that waits in an agent's box beside the kit's prompt: the node holds it under this id. */
export interface FromKit {
  kitFile: string
  name: string
  size: number
}
export const isFromKit = (file: unknown): file is FromKit => !!file && typeof file === 'object' && typeof (file as FromKit).kitFile === 'string'

/** Gives the node a file for a kit. It answers the id it keeps it under; a kit saved with that id holds it. */
export async function keepForKit(file: File): Promise<{ id: string; name: string; size: number }> {
  const response = await fetch(nodeUrl + '/api/kits/files?name=' + encodeURIComponent(file.name), {
    method: 'POST',
    headers: nodeToken ? { 'x-branchy-token': nodeToken } : {},
    body: file,
  })
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(problem?.error ?? 'The file could not be kept')
  }
  return (await response.json()) as { id: string; name: string; size: number }
}

/** Puts one file into the conversation's folder (under .branchy/files) so its agent can read it: one he chose, or one of a kit. */
export async function keep(conversation: string, file: File | FromKit): Promise<Kept> {
  const response = isFromKit(file)
    ? await fetch(nodeUrl + '/api/conversations/' + conversation + '/files/kit?file=' + encodeURIComponent(file.kitFile), {
        method: 'POST',
        headers: nodeToken ? { 'x-branchy-token': nodeToken } : {},
      })
    : await fetch(nodeUrl + '/api/conversations/' + conversation + '/files?name=' + encodeURIComponent(file.name), {
        method: 'POST',
        headers: nodeToken ? { 'x-branchy-token': nodeToken } : {},
        body: file,
      })
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(problem?.error ?? 'The file could not be kept')
  }
  return (await response.json()) as Kept
}

/**
 * The files of a paste: a copied picture, or files copied in Windows. None when words were pasted, so
 * words go into the box as ever. A picture off the clipboard has no name of its own and gets one.
 */
export function pasted(e: { clipboardData?: DataTransfer | null; preventDefault?: () => void } | null | undefined): File[] {
  const data = e?.clipboardData
  const files = Array.from(data?.files ?? [])
  if (!data || !files.length || data.getData('text/plain')) return []
  e?.preventDefault?.()
  const at = new Date()
  const two = (n: number) => String(n).padStart(2, '0')
  const stamp = at.getFullYear() + two(at.getMonth() + 1) + two(at.getDate()) + '-' + two(at.getHours()) + two(at.getMinutes()) + two(at.getSeconds())
  return files.map((f, i) => (/^image\.[a-z0-9]+$/i.test(f.name) ? new File([f], 'pasted-' + stamp + (i ? '-' + (i + 1) : '') + '.' + f.name.split('.').pop(), { type: f.type }) : f))
}

/** Where a downloaded copy lies: its whole path, the name it got, and the name of the folder of downloads. */
export interface Saved {
  path: string
  name: string
  folder: string
}

/** Has the node put a copy of a file into his folder of downloads; answers where it lies now. */
export async function saveCopy(name: string, body: Blob): Promise<Saved> {
  const response = await fetch(nodeUrl + '/api/downloads?name=' + encodeURIComponent(name), {
    method: 'POST',
    headers: nodeToken ? { 'x-branchy-token': nodeToken } : {},
    body,
  })
  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(problem?.error ?? 'The file could not be saved')
  }
  return (await response.json()) as Saved
}

/**
 * Has the node put a copy of a file a screen shows into his folder of downloads; answers where it lies now.
 * The file is fetched here and handed to the node: its own address carries a secret and belongs to the
 * service, so it is never given to a link or to the normal browser.
 */
export async function saveFrom(name: string, src: string): Promise<Saved> {
  const answer = await fetch(src)
  if (!answer.ok) throw new Error('This file could not be read')
  return saveCopy(name, await answer.blob())
}

/** The words of a file that is a text, as far as a screen reads them. Nothing when it holds what no text holds; throws when it cannot be read. */
export async function wordsOf(src: string): Promise<string | null> {
  const response = await fetch(src, { headers: { range: 'bytes=0-400000' } })
  if (!response.ok) throw new Error('This file could not be read')
  const text = await response.text()
  return text.slice(0, 4000).includes('\u0000') ? null : text
}

/**
 * Copies a file as far as the clipboard takes one: a text as its words, a picture as a picture, anything
 * else by its name. Answers what was copied, as the line says it. words: the text when the screen has
 * read it already, null when the file is no text after all; left out, it is read here.
 */
export async function copyFile(name: string, src: string, words?: string | null): Promise<string> {
  const kind = kindOf(name)
  if (kind === 'text') {
    const text = words === undefined ? await wordsOf(src) : words
    if (text !== null) {
      await navigator.clipboard.writeText(text)
      return 'Text copied'
    }
  } else if (kind === 'image') {
    const blob = await (await fetch(src)).blob()
    // The clipboard takes a PNG; another kind of picture is drawn once and copied as one.
    const png = blob.type === 'image/png' ? blob : await new Promise<Blob>((done, fail) => {
      createImageBitmap(blob).then((bitmap) => {
        const canvas = document.createElement('canvas')
        canvas.width = bitmap.width
        canvas.height = bitmap.height
        const pen = canvas.getContext('2d')
        if (!pen) { fail(new Error('No picture can be drawn here')); return }
        pen.drawImage(bitmap, 0, 0)
        canvas.toBlob((made) => (made ? done(made) : fail(new Error('The picture could not be copied'))), 'image/png')
      }, fail)
    })
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
    return 'Picture copied'
  }
  await navigator.clipboard.writeText(name)
  return 'Name copied'
}

/** The address a file of a conversation can be read from (a picture's src, a text to fetch). */
export const fileUrl = (conversation: string, path: string) =>
  nodeUrl + '/api/conversations/' + conversation + '/file?path=' + encodeURIComponent(path) + (nodeToken ? '&token=' + encodeURIComponent(nodeToken) : '')

/** The address a file he opened with Branchy from Windows can be read from: its whole path on this computer. */
export const outsideUrl = (path: string) => nodeUrl + '/api/file?path=' + encodeURIComponent(path) + (nodeToken ? '&token=' + encodeURIComponent(nodeToken) : '')

/** Files chosen on Home wait here until the new conversation's screen takes them. */
let handed: { conversation: string; files: File[]; draft: string } | null = null
export const handOver = (conversation: string, files: File[], draft: string) => {
  handed = { conversation, files, draft }
}
export const takeHanded = (conversation: string) => {
  if (!handed || handed.conversation !== conversation) return null
  const found = handed
  handed = null
  return found
}

export const sizeWord = (bytes: number) => (bytes < 1024 ? bytes + ' B' : bytes < 1048576 ? Math.round(bytes / 1024) + ' KB' : (bytes / 1048576).toFixed(bytes < 10485760 ? 1 : 0) + ' MB')

const KINDS: Record<string, string> = {
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', svg: 'image', bmp: 'image', avif: 'image',
  mp4: 'video', webm: 'video', mov: 'video', mkv: 'video',
  mp3: 'sound', wav: 'sound', ogg: 'sound', flac: 'sound', m4a: 'sound',
  glb: 'model', gltf: 'model', fbx: 'model', obj: 'model', blend: 'model',
  pdf: 'pdf', zip: 'pack', '7z': 'pack', gz: 'pack', tar: 'pack',
}
/** image, video, sound, model, pdf, pack, or text for everything else. */
export const kindOf = (name: string) => KINDS[(name.split('.').pop() ?? '').toLowerCase()] ?? 'text'
