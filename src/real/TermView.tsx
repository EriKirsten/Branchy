/**
 * A terminal of the node, shown in a screen: what the program prints, and what he types into it.
 * An address in it can be pressed; it opens in his browser.
 */
import { createElement, useEffect, useRef } from 'react'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { actions } from './node'

const ADDRESS = /https?:\/\/[^\s"'<>]+/g
/** An address goes to his browser: the window hands every new page to it. */
const visit = (address: string) => {
  if (/^https?:\/\//i.test(address)) window.open(address, '_blank', 'noopener')
}

export function TermView({ id, height = 220 }: { id: string; height?: number }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const css = getComputedStyle(document.documentElement)
    const colour = (name: string, or: string) => css.getPropertyValue(name).trim() || or
    const term = new Terminal({
      fontFamily: colour('--b-mono', 'ui-monospace, Consolas, monospace'),
      fontSize: 12,
      lineHeight: 1.3,
      cursorBlink: true,
      scrollback: 2000,
      theme: { background: colour('--b-ground', '#08090a'), foreground: colour('--b-t2', '#d0d6e0'), cursor: colour('--b-t1', '#f7f8f8'), selectionBackground: colour('--b-pick', '#23252a') },
      // A program may mark its own links (the sign-in of Claude Code does). Left to itself the terminal
      // opens an empty page first and fills it afterwards, which the window does not allow.
      linkHandler: { activate: (_event, address) => visit(address) },
    })
    // Ctrl+C copies what he marked (and only then; otherwise it stops the program as always), and
    // Ctrl+V is left to the page, which pastes into the terminal.
    term.attachCustomKeyEventHandler((e) => {
      if (e.type !== 'keydown' || !e.ctrlKey || e.altKey) return true
      const key = e.key.toLowerCase()
      if (key === 'c' && term.hasSelection()) {
        // The page copies the marked text by itself; it is also handed over directly, for where that is not enough.
        if (navigator.clipboard) navigator.clipboard.writeText(term.getSelection()).catch(() => {})
        setTimeout(() => term.clearSelection(), 0)
        return false
      }
      if (key === 'v') return false
      return true
    })
    const fit = new FitAddon()
    term.loadAddon(fit)
    term.open(el)
    fit.fit()

    // An address may run over several rows of the terminal: the rows of one line are read together.
    term.registerLinkProvider({
      provideLinks(row, done) {
        const buffer = term.buffer.active
        let first = row - 1
        while (first > 0 && buffer.getLine(first)?.isWrapped) first -= 1
        let last = first
        while (buffer.getLine(last + 1)?.isWrapped) last += 1
        let text = ''
        for (let y = first; y <= last; y += 1) text += buffer.getLine(y)?.translateToString(y === last) ?? ''
        const links = [...text.matchAll(ADDRESS)].map((m) => {
          const from = m.index ?? 0
          const to = from + m[0].length - 1
          return {
            text: m[0],
            range: { start: { x: (from % term.cols) + 1, y: first + Math.floor(from / term.cols) + 1 }, end: { x: (to % term.cols) + 1, y: first + Math.floor(to / term.cols) + 1 } },
            activate: () => visit(m[0]),
          }
        })
        done(links.length ? links : undefined)
      },
    })

    const socket = actions.terminalSocket(id)
    socket.binaryType = 'arraybuffer'
    const size = () => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'resize', columns: term.cols, rows: term.rows }))
    }
    socket.onopen = size
    socket.onmessage = (e) => {
      if (typeof e.data !== 'string') term.write(new Uint8Array(e.data as ArrayBuffer))
    }
    const typed = term.onData((data) => {
      if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'input', data }))
    })
    const watch = new ResizeObserver(() => {
      fit.fit()
      size()
    })
    watch.observe(el)
    term.focus()
    return () => {
      watch.disconnect()
      typed.dispose()
      socket.close()
      term.dispose()
    }
  }, [id])
  return <div ref={box} style={{ height, padding: '8px 10px', borderRadius: 8, border: '1px solid var(--b-frame)', background: 'var(--b-ground)', overflow: 'hidden' }} />
}

/** For a hole of a screen. */
export const termView = (id: string, height?: number) => createElement(TermView, { id, height, key: id })
