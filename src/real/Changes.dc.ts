// @ts-nocheck
// What an agent changed, on a screen of its own, for real. The picture is T3Changes. Props: files (as changesOf in
// parts.ts makes them), pick (the path of the file he clicked, or nothing), where (the folder the agent works in), onOpen (a file's
// path: it opens in the viewer, above this), onClose.
// A small change shows every file opened, at the one he clicked. A large one shows them folded, with only the one he
// clicked opened: a conversation that wrote three thousand lines stays readable.
import { diffOf } from './conversation'

/** More changed lines than this, and the files are folded. */
const LARGE = 300
const W = 980
const H = 680

export default (DCLogic) =>
  class RealChanges extends DCLogic {
    componentDidMount() {
      // The file he clicked is in sight. The list moves only when its row would lie below what he sees, so the
      // rows before it stay where they are whenever they fit.
      const at = document.querySelector('[data-changes="true"] [data-pick="true"]')
      const list = at ? at.parentElement : null
      if (list && at.offsetTop - list.offsetTop + 36 > list.clientHeight) list.scrollTop = at.offsetTop - list.offsetTop
    }

    componentWillUnmount() {
      clearTimeout(this.noteTimer)
    }

    renderVals() {
      const pr = this.props || {}
      const st = this.state || {}
      const files = Array.isArray(pr.files) ? pr.files : []
      const pick = String(pr.pick || '')
      const added = files.reduce((a, f) => a + f.added, 0)
      const removed = files.reduce((a, f) => a + f.removed, 0)
      const large = added + removed > LARGE
      const opened = st.open || {}
      const menu = st.menu || null
      const of = menu ? files.find((f) => f.path === menu.path) : null
      const nameOf = (f) => String(f.rel).split('/').pop()
      const say = (note) => {
        this.setState({ menu: null, note })
        clearTimeout(this.noteTimer)
        if (note) this.noteTimer = setTimeout(() => this.setState({ note: '' }), 2200)
      }
      const copy = (text, word) => async () => {
        try { await navigator.clipboard.writeText(text); say(word) } catch { say('It could not be copied') }
      }
      const openIt = (f) => () => { this.setState({ menu: null, note: '' }); if (typeof pr.onOpen === 'function') pr.onOpen(f.path) }
      return {
        label: 'What it changed', count: files.length + (files.length === 1 ? ' file' : ' files'), plus: '+' + added, minus: '−' + removed, where: String(pr.where || ''), isLarge: large,
        rows: files.map((f) => {
          const on = opened[f.path] !== undefined ? opened[f.path] : !large || f.path === pick
          const cut = String(f.rel).lastIndexOf('/')
          const name = nameOf(f)
          return {
            picked: f.path === pick ? 'true' : 'false', dir: cut >= 0 ? String(f.rel).slice(0, cut + 1) : '', name, plus: '+' + f.added, minus: '−' + f.removed,
            open: on ? 'true' : 'false', isOpen: on, turn: on ? 'rotate(90deg)' : 'rotate(0deg)', label: (on ? 'Hide' : 'Show') + ' the change in ' + name,
            toggle: () => this.setState({ open: { ...opened, [f.path]: !on } }), diff: on ? diffOf(f.lines) : [],
            openLabel: 'Open ' + name, openIt: openIt(f),
            moreLabel: 'More for ' + name, menuS: menu && menu.path === f.path ? 'true' : 'false',
            // The menu stands under its three points, inside the dialog, wherever the list was scrolled to.
            more: (e) => {
              const b = e && e.currentTarget
              const d = b && b.closest ? b.closest('[role="dialog"]') : null
              if (!d) return
              const r = b.getBoundingClientRect()
              const dr = d.getBoundingClientRect()
              const k = dr.width / W || 1
              this.setState({ menu: { path: f.path, x: Math.round((r.right - dr.left) / k) - 208, y: Math.min(Math.round((r.bottom - dr.top) / k) + 4, H - 112) }, note: '' })
            },
          }
        }),
        menuOpen: !!of, menuLabel: of ? 'What can be done with ' + nameOf(of) : '', menuX: menu ? menu.x + 'px' : '0', menuY: menu ? menu.y + 'px' : '0', closeMenu: () => this.setState({ menu: null }),
        opts: !of ? [] : [
          { name: 'Open file', d: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5', run: openIt(of) },
          { name: 'Copy relative path', d: 'M9 9h10v11H9zM5 15V4h10', run: copy(of.rel, 'Path copied') },
          { name: 'Copy file name', d: 'M9 9h10v11H9zM5 15V4h10', run: copy(nameOf(of), 'Name copied') },
        ],
        hasNote: !!st.note, note: st.note || '',
        close: () => { if (typeof pr.onClose === 'function') pr.onClose() },
      }
    }
  }
