/**
 * An agent's answer as it is meant to be read: paragraphs, headings, lists, code, tables, links.
 * Small on purpose: it knows the Markdown that agents write, and shows anything else as plain text.
 *
 * An answer may name files on this computer: a picture ("![what](/home/me/out.png)") or a link to a file
 * ("[the model](out/zombie.glb)"). Where the screen says how such a file is read and opened (`files`), the
 * picture is shown and the link opens the file in the viewer. A picture from the web is never fetched: it
 * stays a link, so an answer cannot make the program call an address by itself.
 */
import { createElement, Fragment, useState, type CSSProperties, type ReactNode } from 'react'
import { kindOf } from './files'
import { localPath } from './links'

/** How the files an answer names are read and opened: given by the screen that shows the answer. */
export interface AnswerFiles {
  /** The address a file of this conversation is read from. */
  url: (path: string) => string
  /** Opens it in the viewer. */
  open: (path: string) => void
}

const code: CSSProperties = { fontFamily: 'var(--b-mono)', fontSize: '12px', padding: '1px 5px', borderRadius: 4, background: 'var(--b-pick)', color: 'var(--b-t1)' }
const block: CSSProperties = { margin: '8px 0', padding: '9px 12px', border: '1px solid var(--b-hair)', borderRadius: 6, background: 'var(--b-ground)', color: 'var(--b-t1)', fontFamily: 'var(--b-mono)', fontSize: '12px', lineHeight: '20px', overflowX: 'auto', whiteSpace: 'pre' }
const cell: CSSProperties = { padding: '5px 12px 5px 0', borderBottom: '1px solid var(--b-hair)', textAlign: 'left', verticalAlign: 'top' }

const link: CSSProperties = { color: 'var(--b-t1)', textDecoration: 'underline', textDecorationColor: 'var(--b-strong)' }
const fileLink: CSSProperties = { ...link, display: 'inline', padding: 0, border: 0, background: 'none', font: 'inherit', textAlign: 'left', textUnderlineOffset: 3, cursor: 'pointer', overflowWrap: 'anywhere' }

const INLINE = /(`[^`\n]+`)|(!\[[^\]\n]*\]\([^)\n]+\))|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\([^)\n]+\))|(https?:\/\/[^\s<>)\]]+)/g

const WEB = /^(https?:\/\/|mailto:)\S+$/

const nameOf = (path: string) => path.split('/').pop() || path

/** A picture an answer shows. One that cannot be read (it was moved, or is no picture after all) stays a link to the file. */
function Pic({ path, what, files }: { path: string; what: string; files: AnswerFiles }) {
  const [gone, setGone] = useState(false)
  if (gone) return <button type="button" style={fileLink} aria-haspopup="dialog" onClick={() => files.open(path)}>{what || nameOf(path)}</button>
  return (
    <button type="button" aria-haspopup="dialog" aria-label={'Open ' + nameOf(path)} onClick={() => files.open(path)} style={{ display: 'block', margin: '6px 0', padding: 0, border: 0, background: 'none', cursor: 'pointer', maxWidth: '100%' }}>
      <img src={files.url(path)} alt={what} loading="lazy" onError={() => setGone(true)} style={{ display: 'block', maxWidth: '100%', maxHeight: 360, borderRadius: 6, border: '1px solid var(--b-hair)' }} />
    </button>
  )
}

function inline(text: string, key: string, files?: AnswerFiles): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let n = 0
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0
    if (at > last) out.push(text.slice(last, at))
    const k = key + ':' + n++
    if (m[1]) out.push(<code key={k} style={code}>{m[1].slice(1, -1)}</code>)
    else if (m[3]) out.push(<strong key={k} style={{ fontWeight: 600, color: 'var(--b-t1)' }}>{inline(m[3].slice(2, -2), k, files)}</strong>)
    else if (m[4]) out.push(<em key={k}>{inline(m[4].slice(1, -1), k, files)}</em>)
    else if (m[2] || m[5]) {
      const whole = m[2] || m[5]
      const picture = !!m[2]
      const split = whole.lastIndexOf('](')
      const label = whole.slice(picture ? 2 : 1, split)
      const target = whole.slice(split + 2, -1).trim()
      const path = files ? localPath(target) : ''
      if (WEB.test(target)) out.push(<a key={k} href={target} target="_blank" rel="noreferrer" style={link}>{label || target}</a>)
      else if (path && files && picture && kindOf(path) === 'image') out.push(<Pic key={k} path={path} what={label} files={files} />)
      else if (path && files) out.push(<button key={k} type="button" style={fileLink} aria-haspopup="dialog" aria-label={'Open ' + nameOf(path)} onClick={() => files.open(path)}>{label || nameOf(path)}</button>)
      else out.push(whole)
    } else if (m[6]) out.push(<a key={k} href={m[6]} target="_blank" rel="noreferrer" style={link}>{m[6]}</a>)
    last = at + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())

export function Markdown({ text, files }: { text: string; files?: AnswerFiles }) {
  const lines = text.replace(/\r/g, '').split('\n')
  const out: ReactNode[] = []
  let i = 0
  const key = () => 'b' + out.length
  while (i < lines.length) {
    const line = lines[i]
    if (!line.trim()) {
      i += 1
      continue
    }
    const fence = /^\s*(```|~~~)/.exec(line)
    if (fence) {
      const body: string[] = []
      i += 1
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) body.push(lines[i++])
      i += 1
      out.push(<pre key={key()} className="scroll" style={block}>{body.join('\n')}</pre>)
      continue
    }
    const head = /^(#{1,4})\s+(.*)$/.exec(line)
    if (head) {
      const size = head[1].length === 1 ? 17 : head[1].length === 2 ? 15.5 : 14
      out.push(<div key={key()} role="heading" aria-level={head[1].length} style={{ margin: '14px 0 4px', fontSize: size, fontWeight: 600, color: 'var(--b-t1)', letterSpacing: '-0.01em' }}>{inline(head[2], key(), files)}</div>)
      i += 1
      continue
    }
    if (/^\s*([-*_])\s*\1\s*\1[\s\-*_]*$/.test(line)) {
      out.push(<div key={key()} aria-hidden="true" style={{ height: 1, margin: '12px 0', background: 'var(--b-hair)' }} />)
      i += 1
      continue
    }
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]) && lines[i + 1].includes('|')) {
      const headCells = cells(line)
      const rows: string[][] = []
      i += 2
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]))
      const k = key()
      out.push(
        <div key={k} className="scroll" style={{ margin: '8px 0', overflowX: 'auto' }}>
          <table style={{ borderCollapse: 'collapse', fontSize: 13 }}>
            <thead><tr>{headCells.map((c, n) => <th key={n} style={{ ...cell, fontWeight: 500, color: 'var(--b-t4)' }}>{inline(c, k + 'h' + n, files)}</th>)}</tr></thead>
            <tbody>{rows.map((r, y) => <tr key={y}>{r.map((c, n) => <td key={n} style={cell}>{inline(c, k + y + ':' + n, files)}</td>)}</tr>)}</tbody>
          </table>
        </div>,
      )
      continue
    }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line)
    if (item) {
      const ordered = /\d/.test(item[2])
      const items: { depth: number; mark: string; text: string }[] = []
      while (i < lines.length) {
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i])
        if (m) items.push({ depth: Math.floor(m[1].length / 2), mark: /\d/.test(m[2]) ? m[2].replace(')', '.') : '•', text: m[3] })
        else if (lines[i].trim() && /^\s{2,}/.test(lines[i]) && items.length) items[items.length - 1].text += ' ' + lines[i].trim()
        else break
        i += 1
      }
      const k = key()
      out.push(
        <div key={k} role="list" style={{ margin: '6px 0' }}>
          {items.map((it, n) => (
            <div key={n} role="listitem" style={{ display: 'flex', gap: 8, padding: '1px 0', marginLeft: it.depth * 18 }}>
              <span aria-hidden="true" className={ordered ? 'num' : undefined} style={{ flex: 'none', minWidth: 14, color: 'var(--b-t4)' }}>{it.mark}</span>
              <span style={{ minWidth: 0 }}>{inline(it.text, k + ':' + n, files)}</span>
            </div>
          ))}
        </div>,
      )
      continue
    }
    if (/^\s*>/.test(line)) {
      const body: string[] = []
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''))
      out.push(<div key={key()} style={{ margin: '8px 0', paddingLeft: 12, borderLeft: '2px solid var(--b-frame)', color: 'var(--b-t3)' }}>{inline(body.join(' '), key(), files)}</div>)
      continue
    }
    const para: string[] = []
    while (i < lines.length && lines[i].trim() && !/^\s*(```|~~~|#{1,4}\s|[-*+]\s|\d+[.)]\s|>)/.test(lines[i])) para.push(lines[i++])
    if (!para.length) para.push(lines[i++])
    const k = key()
    out.push(<p key={k} style={{ margin: '0 0 8px', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{inline(para.join('\n'), k, files)}</p>)
  }
  return createElement(Fragment, null, ...out)
}

/** For a hole of a screen: the text as an element the screen can place. */
export const md = (text: string, files?: AnswerFiles) => createElement(Markdown, { text, files })
