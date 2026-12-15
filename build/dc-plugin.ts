/**
 * Lets the app use the screens of the design canvas as they are.
 *
 * A screen of the canvas is a short source in `design/canvas/t3-src/<Name>.txt` with the parts
 * `@title @size @props @plain @css @body @logic`. Imported as `<Name>.txt?dc`, this plugin turns one
 * into a module: its styles, its template as a tree, and its logic as a class. `src/dc/runtime.tsx`
 * draws that tree with React. Colours and fonts, written as `$names` in a source, become CSS
 * variables here, so one screen can be shown in every appearance.
 */
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

export type DcNode = string | { t: string; a: [string, string][]; c: DcNode[]; id: number }

const TOKENS = ['ground', 'panel', 'lift', 'raised', 'pick', 'hair', 'frame', 'strong', 't1', 't2', 't3', 't4', 'green', 'red', 'gtint', 'rtint', 'out', 'font', 'serif', 'mono']
const TOKEN = new RegExp('\\$(' + [...TOKENS].sort((a, b) => b.length - a.length).join('|') + ')\\b', 'g')

/** What the canvas build writes for each name, for the one piece that must not follow the appearance. */
export const INK: Record<string, string> = {
  ground: '#08090a', panel: '#0f1011', lift: '#131416', raised: '#17181b', pick: '#1d1e22', hair: '#1c1d21', frame: '#2a2c31', strong: '#3b3e45',
  t1: '#f7f8f8', t2: '#d4d5d9', t3: '#9c9da1', t4: '#85878f', green: '#4cc38a', red: '#eb5757', gtint: 'rgba(76,195,138,.13)', rtint: 'rgba(235,87,87,.14)',
  out: 'cubic-bezier(.23,1,.32,1)',
  font: "'Inter', 'Segoe UI', system-ui, sans-serif", serif: "'Cormorant Garamond', Georgia, serif", mono: "'IBM Plex Mono', Consolas, monospace",
}

/** A few colours the sources write out; they get a name too, so a light appearance can change them. */
const LITERALS: [RegExp, string][] = [
  [/#26272c\b/gi, 'var(--b-tip)'],
  [/#f27f7f\b/gi, 'var(--b-redtext)'],
  [/#e8e9ec\b/gi, 'var(--b-face)'],
  [/#6c6e75\b/gi, 'var(--b-facemid)'],
  [/#45474e\b/gi, 'var(--b-unlit)'],
  [/#ffffff\b/gi, 'var(--b-mainhover)'],
  [/rgba\(8,9,10,\.88\)/g, 'var(--b-veil)'],
]

export function withTokens(text: string, literal: boolean): string {
  if (literal) return text.replace(TOKEN, (_, name: string) => INK[name])
  let out = text.replace(TOKEN, (_, name: string) => 'var(--b-' + name + ')')
  for (const [from, to] of LITERALS) out = out.replace(from, to)
  return out
}

/** The boards are drawn 1440 by 900; in the window a screen takes the room it gets. */
const fluid = (text: string) =>
  text.replace(/(\b(?:min-)?height:\s*)900px/g, '$1var(--b-h, 900px)').replace(/(\bwidth:\s*)1440px/g, '$1var(--b-w, 1440px)')

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'])
const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', hellip: '…', mdash: '—', ndash: '–',
  times: '×', rarr: '→', larr: '←', uarr: '↑', darr: '↓', copy: '©', minus: '−', ldquo: '“', rdquo: '”',
  lsquo: '‘', rsquo: '’', bull: '•', check: '✓',
}
export const decode = (text: string) =>
  text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (all, code: string) => {
    if (code[0] === '#') return String.fromCodePoint(code[1] === 'x' || code[1] === 'X' ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10))
    return ENTITIES[code] ?? all
  })

/** A small, forgiving reader for the templates: tags, attributes in quotes, text. No scripts, no styles. */
export function parseTemplate(html: string): DcNode[] {
  let id = 0
  const root: DcNode[] = []
  const stack: { t: string; c: DcNode[] }[] = [{ t: '', c: root }]
  const top = () => stack[stack.length - 1]
  let i = 0
  const n = html.length
  while (i < n) {
    const lt = html.indexOf('<', i)
    if (lt < 0) {
      top().c.push(decode(html.slice(i)))
      break
    }
    if (lt > i) top().c.push(decode(html.slice(i, lt)))
    if (html.startsWith('<!--', lt)) {
      const end = html.indexOf('-->', lt)
      i = end < 0 ? n : end + 3
      continue
    }
    if (html[lt + 1] === '/') {
      const gt = html.indexOf('>', lt)
      const name = html.slice(lt + 2, gt).trim()
      // Close up to the matching tag; a stray closing tag is ignored.
      for (let k = stack.length - 1; k > 0; k -= 1) {
        if (stack[k].t === name) {
          stack.length = k
          break
        }
      }
      i = gt + 1
      continue
    }
    const open = /^<([A-Za-z][\w:-]*)/.exec(html.slice(lt, lt + 80))
    if (!open) {
      top().c.push('<')
      i = lt + 1
      continue
    }
    const tag = open[1]
    const attrs: [string, string][] = []
    let k = lt + open[0].length
    let selfClosed = false
    for (;;) {
      while (k < n && /\s/.test(html[k])) k += 1
      if (k >= n) break
      if (html[k] === '>') {
        k += 1
        break
      }
      if (html[k] === '/' && html[k + 1] === '>') {
        selfClosed = true
        k += 2
        break
      }
      const nameMatch = /^[^\s=>/]+/.exec(html.slice(k, k + 120))
      if (!nameMatch) {
        k += 1
        continue
      }
      const name = nameMatch[0]
      k += name.length
      while (k < n && /\s/.test(html[k])) k += 1
      if (html[k] !== '=') {
        attrs.push([name, ''])
        continue
      }
      k += 1
      while (k < n && /\s/.test(html[k])) k += 1
      const quote = html[k]
      if (quote === '"' || quote === "'") {
        const end = html.indexOf(quote, k + 1)
        attrs.push([name, decode(html.slice(k + 1, end))])
        k = end + 1
      } else {
        const bare = /^[^\s>]+/.exec(html.slice(k, k + 400))
        attrs.push([name, decode(bare ? bare[0] : '')])
        k += bare ? bare[0].length : 0
      }
    }
    id += 1
    const node = { t: tag, a: attrs, c: [] as DcNode[], id }
    top().c.push(node)
    if (!selfClosed && !VOID.has(tag.toLowerCase())) stack.push(node)
    i = k
  }
  return root
}

export interface DcSource {
  name: string
  title: string
  width: number
  height: number
  props: string[]
  plain: boolean
  css: string
  body: string
  logic: string
}

export function readSource(name: string, text: string): DcSource {
  const part: Record<string, string[]> = {}
  let current = ''
  for (const line of text.split('\r').join('').split('\n')) {
    const m = /^@(title|size|props|plain|css|body|logic)\b ?(.*)$/.exec(line)
    if (m) {
      current = m[1]
      part[current] = m[2] ? [m[2]] : []
    } else if (current) part[current].push(line)
  }
  const get = (key: string) => (part[key] ?? []).join('\n').trim()
  const size = (get('size') || '1440 900').split(' ').map(Number)
  return {
    name,
    title: get('title'),
    width: size[0],
    height: size[1],
    props: get('props').split(' ').filter(Boolean),
    plain: part.plain !== undefined,
    css: get('css'),
    body: get('body'),
    logic: get('logic') || 'renderVals() {\nreturn {};\n}',
  }
}

/** The JavaScript module for one source. */
export function toModule(source: DcSource): string {
  const literal = source.name === 'T3Look'
  const css = fluid(withTokens(source.css, literal))
  const tree = parseTemplate(fluid(withTokens(source.body, literal)))
  // On the canvas a board may be shown smaller or larger, and some logic measures that. In the window it is never scaled.
  const logic = withTokens(source.logic, literal).split('(b.height / 900)').join('1')
  const head = { name: source.name, title: source.title, width: source.width, height: source.height, props: source.props, plain: source.plain, css }
  return (
    'const def = ' + JSON.stringify(head) + ';\n' +
    'def.tree = ' + JSON.stringify(tree) + ';\n' +
    'def.make = function (DCLogic) {\nreturn class Component extends DCLogic {\n' + logic + '\n};\n};\n' +
    'export default def;\n'
  )
}

export function dcPlugin(): Plugin {
  return {
    name: 'branchy-dc',
    enforce: 'pre',
    // The real logic of a screen (src/real/*.dc.ts) is written with the same $names as the canvas.
    transform(code, id) {
      return id.split('?')[0].endsWith('.dc.ts') ? { code: withTokens(code, false), map: null } : null
    },
    load(id) {
      const [file, query] = id.split('?')
      if (query !== 'dc' || !file.endsWith('.txt')) return null
      const name = file.split(/[\\/]/).pop()!.replace(/\.txt$/, '')
      this.addWatchFile(file)
      return { code: toModule(readSource(name, readFileSync(file, 'utf8'))), map: null }
    },
  }
}

/** The shared styles of the canvas (`_shared.css`), with the names turned into variables: `import css from 'virtual:dc-shared'`. */
export function sharedCssPlugin(): Plugin {
  const file = resolve(process.cwd(), 'design/canvas/t3-src/_shared.css')
  const inner = '\0dc-shared'
  return {
    name: 'branchy-dc-shared',
    resolveId(id) {
      return id === 'virtual:dc-shared' ? inner : null
    },
    load(id) {
      if (id !== inner) return null
      this.addWatchFile(file)
      const css = fluid(withTokens(readFileSync(file, 'utf8').split('\r').join(''), false))
      return { code: 'export default ' + JSON.stringify(css) + ';\n', map: null }
    },
  }
}

