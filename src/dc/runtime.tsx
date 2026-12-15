/**
 * Draws a screen of the design canvas with React.
 *
 * A screen arrives from `build/dc-plugin.ts` as styles, a tree and a class with `renderVals()`. The
 * tree is the canvas's own template: `{{holes}}` filled from what `renderVals` returns, `<sc-if>`,
 * `<sc-for>`, and `<dc-import>` for a piece inside a screen. Nothing here knows any one screen.
 */
import { cloneElement, Component, createElement, Fragment, isValidElement, type CSSProperties, type ReactElement, type ReactNode } from 'react'

export type DcNode = string | { t: string; a: [string, string][]; c: DcNode[]; id: number }

export interface DcDef {
  name: string
  title: string
  width: number
  height: number
  props: string[]
  plain: boolean
  css: string
  tree: DcNode[]
  make: (base: typeof DCLogic) => typeof DCLogic
}

type Vals = Record<string, unknown>
type Scope = Vals[]

/** Where a link of the canvas (`T3Term.dc.html`) leads in the app. Set once by the app. */
let follow: (file: string) => void = () => {}
export const setLinkHandler = (handler: (file: string) => void) => {
  follow = handler
}

const registry = new Map<string, typeof DCLogic>()
/** The same screens with real logic behind them; where one exists it is used while the real program shows. */
const real = new Map<string, typeof DCLogic>()
let showReal = false
export const setReal = (on: boolean) => {
  showReal = on
}
const styles = new Set<string>()

/** Every screen and piece must be made known before it is drawn; a piece is found by its name. */
export function register(def: DcDef, logic?: (base: typeof DCLogic) => typeof DCLogic): typeof DCLogic {
  const made = (logic ?? def.make)(DCLogic)
  ;(made as unknown as { def: DcDef }).def = def
  ;(made as unknown as { displayName: string }).displayName = def.name
  registry.set(def.name, made)
  return made
}
export const piece = (name: string) => (showReal ? (real.get(name) ?? registry.get(name)) : registry.get(name))
export const hasReal = (name: string) => real.has(name)

/** A screen of the canvas with other logic behind it: the same picture, his own data. */
export function registerReal(def: DcDef, logic: (base: typeof DCLogic) => typeof DCLogic): typeof DCLogic {
  const made = logic(DCLogic)
  ;(made as unknown as { def: DcDef }).def = def
  ;(made as unknown as { displayName: string }).displayName = def.name + ' (real)'
  real.set(def.name, made)
  return made
}

/** Styles go into the page once per screen, the first time it is drawn. */
function putStyles(def: DcDef) {
  if (styles.has(def.name) || typeof document === 'undefined') return
  styles.add(def.name)
  if (!def.css) return
  const el = document.createElement('style')
  el.setAttribute('data-dc', def.name)
  el.textContent = def.css
  document.head.appendChild(el)
}

const HOLE = /\{\{([\w.]+)\}\}/g
const WHOLE = /^\{\{([\w.]+)\}\}$/

function look(path: string, scope: Scope): unknown {
  if (path === 'true') return true
  if (path === 'false') return false
  const parts = path.split('.')
  let value: unknown
  for (let i = scope.length - 1; i >= 0; i -= 1) {
    if (Object.prototype.hasOwnProperty.call(scope[i], parts[0])) {
      value = scope[i][parts[0]]
      break
    }
  }
  for (let i = 1; i < parts.length; i += 1) value = value == null ? undefined : (value as Vals)[parts[i]]
  return value
}

const text = (value: unknown) => (value == null || typeof value === 'function' || typeof value === 'object' ? '' : String(value))
const fill = (template: string, scope: Scope) => (template.includes('{{') ? template.replace(HOLE, (_, path: string) => text(look(path, scope))) : template)
/** One hole alone keeps what it is (a function, a list, true); anything else becomes text. */
const value = (template: string, scope: Scope): unknown => {
  const whole = WHOLE.exec(template)
  return whole ? look(whole[1], scope) : fill(template, scope)
}

const styleCache = new Map<string, CSSProperties>()
function style(css: string): CSSProperties {
  const known = styleCache.get(css)
  if (known) return known
  const out: Record<string, string> = {}
  let depth = 0
  let start = 0
  const rules: string[] = []
  for (let i = 0; i < css.length; i += 1) {
    const ch = css[i]
    if (ch === '(') depth += 1
    else if (ch === ')') depth -= 1
    else if (ch === ';' && depth === 0) {
      rules.push(css.slice(start, i))
      start = i + 1
    }
  }
  rules.push(css.slice(start))
  for (const rule of rules) {
    const colon = rule.indexOf(':')
    if (colon < 0) continue
    const name = rule.slice(0, colon).trim()
    const val = rule.slice(colon + 1).trim()
    if (!name || !val) continue
    if (name.startsWith('--')) out[name] = val
    else out[name.replace(/^-(webkit|moz|ms)-/, (_, p: string) => (p === 'ms' ? 'ms-' : p[0].toUpperCase() + p.slice(1) + '-')).replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = val
  }
  if (styleCache.size > 4000) styleCache.clear()
  styleCache.set(css, out as CSSProperties)
  return out as CSSProperties
}

const RENAME: Record<string, string> = {
  class: 'className', for: 'htmlFor', tabindex: 'tabIndex', autofocus: 'autoFocus', maxlength: 'maxLength', minlength: 'minLength', readonly: 'readOnly',
  spellcheck: 'spellCheck', contenteditable: 'contentEditable', colspan: 'colSpan', rowspan: 'rowSpan', autocomplete: 'autoComplete', enterkeyhint: 'enterKeyHint',
  crossorigin: 'crossOrigin', srcset: 'srcSet', novalidate: 'noValidate', inputmode: 'inputMode',
}
// "controls" belongs here: written without a value it arrived as an empty word, which React reads as "no", and a video stood there without its play button.
const BOOLEAN = new Set(['autoFocus', 'readOnly', 'disabled', 'checked', 'multiple', 'hidden', 'draggable', 'spellCheck', 'contentEditable', 'required', 'open', 'selected', 'controls', 'loop', 'muted'])
/** In an SVG a colour written as an attribute cannot follow a variable; as a style it can. */
const PAINT = new Set(['fill', 'stroke', 'color', 'stop-color', 'flood-color'])

function props(node: Exclude<DcNode, string>, scope: Scope, inSvg: boolean): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  let css: CSSProperties | undefined
  for (const [raw, template] of node.a) {
    if (raw.startsWith('hint-')) continue
    const v = value(template, scope)
    if (raw === 'style') {
      css = { ...css, ...style(text(v)) }
      continue
    }
    if (inSvg && PAINT.has(raw) && typeof v === 'string' && v.includes('var(')) {
      css = { ...css, [raw.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())]: v }
      continue
    }
    let name = RENAME[raw] ?? raw
    if (inSvg && name.includes('-') && !name.startsWith('aria-') && !name.startsWith('data-')) name = name.replace(/[-:]([a-z])/g, (_, c: string) => c.toUpperCase())
    if (BOOLEAN.has(name)) {
      out[name] = v === '' || v === true || v === 'true'
      continue
    }
    if (/^on[A-Z]/.test(name)) {
      if (typeof v === 'function') out[name] = v
      continue
    }
    out[name] = v
  }
  if (css) out.style = css
  return out
}

/** A pop-up, a dialog and the dim behind one leave: faster and smaller than they came (`.out` in the shared styles). */
const LEAVES = /(^|\s)(pop|dlg|shade)(\s|$)/
const OUT_MS = 150
const leaves = new WeakMap<object, boolean>()
/**
 * Whether what an `sc-if` draws is such a thing: it lies right below it, or one element deeper (the dim and its
 * dialog in what places them), also where a piece is what it draws (the list of models). Nothing deeper counts,
 * so a part of a screen that goes is gone at once.
 */
function leaving(node: Exclude<DcNode, string>): boolean {
  let known = leaves.get(node)
  if (known === undefined) {
    const has = (list: DcNode[], deep: number): boolean =>
      list.some((n) => {
        if (typeof n === 'string' || n.t === 'sc-if' || n.t === 'sc-for') return false
        if (n.t === 'dc-import') {
          const made = registry.get(n.a.find((a) => a[0] === 'name')?.[1] ?? '')
          return !!made && has((made as unknown as { def: DcDef }).def.tree, deep)
        }
        return LEAVES.test(n.a.find((a) => a[0] === 'class')?.[1] ?? '') || (deep > 0 && has(n.c, deep - 1))
      })
    known = has(node.c, 1)
    leaves.set(node, known)
  }
  return known
}

/** What was drawn last, once more as something that leaves: it takes no click and no key, and its pop-ups get `out`. */
function gone(node: ReactNode, top: boolean): ReactNode {
  if (!isValidElement(node)) return node
  const el = node as ReactElement<Record<string, unknown>>
  // A piece draws itself: it is told that it leaves, and does this to what it draws.
  if (typeof el.type === 'function' && 'def' in el.type) return cloneElement(el, { leaves: true })
  // A dialog under a condition of its own inside what leaves: it leaves with it.
  if (el.type === Leave) return cloneElement(el, { on: false, drawn: null })
  if (el.type !== Fragment && typeof el.type !== 'string') return el
  const kids = el.props.children
  const list = (Array.isArray(kids) ? kids : kids === undefined ? [] : [kids]) as ReactNode[]
  const inner = list.map((kid) => gone(kid, top && el.type === Fragment))
  if (el.type === Fragment) return cloneElement(el, undefined, ...inner)
  const more: Record<string, unknown> = {}
  if (top) more.inert = true
  const cls = el.props.className
  if (typeof cls === 'string' && LEAVES.test(cls)) more.className = cls + ' out'
  return inner.length ? cloneElement(el, more, ...inner) : cloneElement(el, more)
}

/**
 * An `sc-if` around a pop-up or a dialog. While its value holds it draws what any `sc-if` draws. When the value
 * turns false, what stood there last stays for a moment, the same elements, so nothing jumps while it leaves.
 */
class Leave extends Component<{ on: boolean; drawn: ReactNode[] | null }> {
  private last: ReactNode[] | null = null
  private timer = 0

  componentDidUpdate(before: { on: boolean }) {
    if (before.on === this.props.on) return
    window.clearTimeout(this.timer)
    if (this.props.on) return
    this.timer = window.setTimeout(() => {
      if (this.props.on) return
      this.last = null
      this.forceUpdate()
    }, OUT_MS)
  }

  componentWillUnmount() {
    window.clearTimeout(this.timer)
  }

  render(): ReactNode {
    const { on, drawn } = this.props
    if (on && drawn) {
      this.last = drawn
      return createElement(Fragment, null, ...drawn)
    }
    return this.last ? createElement(Fragment, null, ...this.last.map((node) => gone(node, true))) : null
  }
}

function draw(nodes: DcNode[], scope: Scope, inSvg: boolean, keyBase: string): ReactNode[] {
  const out: ReactNode[] = []
  for (const node of nodes) {
    if (typeof node === 'string') {
      // A hole that stands alone may hold something already drawn (an answer with its paragraphs and code).
      const whole = WHOLE.exec(node)
      const held = whole ? look(whole[1], scope) : undefined
      if (isValidElement(held)) {
        out.push(cloneElement(held, { key: keyBase + 'e' + out.length }))
        continue
      }
      const filled = fill(node, scope)
      if (filled) out.push(filled)
      continue
    }
    const key = keyBase + node.id
    if (node.t === 'sc-if') {
      const at = node.a.find((a) => a[0] === 'value')
      const on = !!(at && value(at[1], scope))
      if (leaving(node)) out.push(createElement(Leave, { key, on, drawn: on ? draw(node.c, scope, inSvg, '') : null }))
      else if (on) out.push(createElement(Fragment, { key }, ...draw(node.c, scope, inSvg, '')))
      continue
    }
    if (node.t === 'sc-for') {
      const list = value(node.a.find((a) => a[0] === 'list')?.[1] ?? '', scope)
      const as = node.a.find((a) => a[0] === 'as')?.[1] ?? 'item'
      if (Array.isArray(list)) list.forEach((item, i) => out.push(createElement(Fragment, { key: key + ':' + i }, ...draw(node.c, [...scope, { [as]: item }], inSvg, ''))))
      continue
    }
    if (node.t === 'dc-import') {
      const name = node.a.find((a) => a[0] === 'name')?.[1] ?? ''
      const made = piece(name)
      if (!made) {
        out.push(createElement('span', { key, style: { color: 'var(--b-redtext)' } }, 'Missing piece: ' + name))
        continue
      }
      const given: Record<string, unknown> = { key }
      for (const [raw, template] of node.a) {
        if (raw === 'name' || raw.startsWith('hint-')) continue
        given[raw.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())] = value(template, scope)
      }
      out.push(createElement(made as unknown as typeof Component, given))
      continue
    }
    const svg = inSvg || node.t === 'svg'
    const p = props(node, scope, svg)
    p.key = key
    if (node.t === 'a' && typeof p.href === 'string' && (/\.dc\.html$/.test(p.href) || p.href.startsWith('#'))) {
      // A link of the canvas leads to a place in the app. One that also does something (Send) does that
      // first; with "#" as its address it only does that.
      const file = p.href
      const own = p.onClick
      p.href = '#'
      p.onClick = (e: { preventDefault: () => void }) => {
        e.preventDefault()
        if (typeof own === 'function') (own as (e: unknown) => void)(e)
        if (file !== '#') follow(file)
      }
    }
    if ((node.t === 'input' || node.t === 'textarea') && 'value' in p && !p.onChange) p.readOnly = true
    if (node.t === 'input' || node.t === 'textarea') p.value = text(p.value)
    const children = node.c.length ? draw(node.c, scope, svg && node.t !== 'foreignObject', '') : []
    out.push(children.length ? createElement(node.t, p, ...children) : createElement(node.t, p))
  }
  return out
}

/** What every screen and piece of the canvas is built on: `this.props`, `this.state`, `setState`, `renderVals`. */
export class DCLogic extends Component<Record<string, unknown>, Record<string, unknown>> {
  renderVals(): Vals {
    return {}
  }

  render(): ReactNode {
    const def = (this.constructor as unknown as { def: DcDef }).def
    putStyles(def)
    const drawn = draw(def.tree, [this.renderVals()], false, '')
    return createElement(Fragment, null, ...(this.props.leaves === true ? drawn.map((node) => gone(node, true)) : drawn))
  }
}
