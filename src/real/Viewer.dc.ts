// @ts-nocheck
// A file opened, for real: a picture is seen, a video or a sound plays, a text is read with line numbers, a table as rows.
// The picture is the canvas's T3Viewer. Props: file (its name), size, from, src (the address it is read from), and
// where: "conv:<conversation>:<path>" for a file in a conversation's folder on this computer (it can be opened in its
// program, shown in its folder and renamed), "win:<whole path>" for a file he opened with Branchy from Windows (the same,
// without renaming), or nothing for a file that lies on the hub (it can be downloaded and copied).
// Download: the node puts a copy into his folder of downloads; the line beside the button then says where it lies,
// and "Show in folder" shows it there.
import { copyFile, kindOf, saveFrom, wordsOf } from './files'
import { actions } from './node'

const signs = { image: 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4', video: 'M4 6h12v12H4zM16 10l4-2v8l-4-2', text: 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5', table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14', other: 'M7 3h7l4 4v14H7zM14 3v4h4' }
const apps = { blend: 'Blender', glb: 'its program', fbx: 'its program', pdf: 'the PDF reader', zip: 'the file explorer' }

/** One line of a table file into its cells; a cell in quotes may hold the separator. */
function cellsOf(line, by) {
  const out = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cell += '"'; i += 1 } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"') quoted = true
    else if (ch === by) { out.push(cell); cell = '' } else cell += ch
  }
  out.push(cell)
  return out
}

export default (DCLogic) =>
  class RealViewer extends DCLogic {
    componentDidMount() {
      this.read()
    }

    async read() {
      const pr = this.props || {}
      const kind = this.kind()
      if ((kind !== 'text' && kind !== 'table') || !pr.src) return
      try {
        const text = await wordsOf(String(pr.src))
        // A file that is not text after all (it holds what no text holds) gets no preview.
        this.setState(text === null ? { binary: true } : { text })
      } catch {
        this.setState({ text: '', failed: true })
      }
    }

    kind() {
      const name = String(((this.state || {}).name) || (this.props || {}).file || '')
      const k = kindOf(name)
      const ext = (name.split('.').pop() || '').toLowerCase()
      if (k === 'image') return 'image'
      if (k === 'video' || k === 'sound') return 'video'
      if (k === 'text') return ext === 'csv' || ext === 'tsv' ? 'table' : 'text'
      return 'other'
    }

    renderVals() {
      const pr = this.props || {}
      const st = this.state || {}
      const name = st.name || String(pr.file || '')
      const ext = (name.split('.').pop() || '').toLowerCase()
      const kind = st.binary ? 'other' : this.kind()
      const src = String(pr.src || '')
      const where = String(pr.where || '').split(':')
      const local = where[0] === 'conv' ? { conv: where[1], path: st.path || where.slice(2).join(':') } : null
      const outside = where[0] === 'win' ? String(pr.where).slice(4) : ''
      const words = { image: ext.toUpperCase() + ' picture', video: kindOf(name) === 'sound' ? ext.toUpperCase() + ' sound' : ext.toUpperCase() + ' video', text: ext === 'md' ? 'Markdown text' : 'Text', table: 'Table', other: ext ? ext.toUpperCase() + ' file' : 'File' }
      const content = typeof st.text === 'string' ? st.text.replace(/\r/g, '') : null
      const all = content === null ? [] : content.split('\n')
      const lines = (st.failed ? ['This file could not be read.'] : content === null ? ['Reading…'] : all.slice(0, 3000)).map((t, i) => ({ n: String(i + 1), text: t, fg: ext === 'md' && /^#/.test(t) ? '$t1' : '$t2', wt: ext === 'md' && /^#/.test(t) ? '600' : '400' }))
      const by = ext === 'tsv' ? '\t' : all[0] && all[0].split(';').length > all[0].split(',').length ? ';' : ','
      const rows = all.filter((l) => l.length).slice(0, 2000).map((t, i) => ({ fg: i === 0 ? '$t4' : '$t2', wt: i === 0 ? '500' : '400', cells: cellsOf(t, by).map((c) => ({ text: c })) }))
      const menuOpen = !!st.menu
      const at = st.at || null
      const say = (note, more) => { this.setState({ menu: false, at: null, note, ...(more || {}) }); if (note) setTimeout(() => this.setState({ note: '' }), 2600) }
      const failed = (e) => say(e && e.message ? e.message : 'It did not work')
      // The node puts the copy into his folder of downloads (files.ts, saveFrom: the Studio's menu saves the same way).
      const download = async () => {
        if (this.saving) return
        this.saving = true
        try {
          const saved = await saveFrom(name, src)
          this.setState({ menu: false, at: null, note: '', saved })
        } catch (e) { failed(e) } finally { this.saving = false }
      }
      const saved = st.saved || null
      // A text as its words, a picture as a picture, anything else by its name (files.ts, copyFile: the Studio's menu copies the same way).
      const copy = async () => {
        try { say(await copyFile(name, src, st.binary ? null : content === null ? undefined : content)) } catch (e) { failed(e) }
      }
      const open = (how) => () => { say(''); (local ? actions.openFile(local.conv, local.path, how) : actions.openOutside(outside, how)).catch(failed) }
      const rename = async () => {
        const d = String(st.draft || '').trim()
        this.setState({ renaming: false })
        if (!d || d === name || !local) return
        try { const made = await actions.renameFile(local.conv, local.path, d); this.setState({ name: made.name, path: made.path }) } catch (e) { failed(e) }
      }
      const opts = (local
        ? [
            ['Open', 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5', '', open('open')],
            ['Open with…', 'M4 5h16v14H4zM4 9h16', '', open('with')],
            ['Show in folder', 'M3 7a1 1 0 011-1h5l2 2h9a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1z', '', open('reveal')],
            ['Save as…', 'M12 4v11M7 11l5 5 5-5M5 20h14', '', download, true],
            ['Rename', 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', '', () => this.setState({ menu: false, at: null, note: '', renaming: true, draft: name })],
            ['Copy', 'M9 9h10v11H9zM5 15V4h10', '', copy],
          ]
        : outside
        ? [
            ['Open', 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5', '', open('open')],
            ['Open with…', 'M4 5h16v14H4zM4 9h16', '', open('with')],
            ['Show in folder', 'M3 7a1 1 0 011-1h5l2 2h9a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1z', '', open('reveal')],
            ['Save as…', 'M12 4v11M7 11l5 5 5-5M5 20h14', '', download, true],
            ['Copy', 'M9 9h10v11H9zM5 15V4h10', '', copy],
          ]
        : [
            ['Save as…', 'M12 4v11M7 11l5 5 5-5M5 20h14', '', download],
            ['Copy', 'M9 9h10v11H9zM5 15V4h10', '', copy],
          ])
      return {
        label: name + ', ' + words[kind], name, w: kind === 'text' || kind === 'table' ? '820px' : '980px', sign: signs[kind],
        meta: [words[kind], String(pr.size || ''), String(pr.from || '')].filter(Boolean).join(' · '),
        showName: !st.renaming, renaming: !!st.renaming, draft: st.draft !== undefined ? st.draft : name,
        typeName: (e) => this.setState({ draft: String((e && e.target && e.target.value) || '').replace(/[\\/:*?"<>|]/g, '').slice(0, 60) }),
        saveName: rename, nameKey: (e) => { if (e && e.key === 'Enter') rename(); if (e && e.key === 'Escape') this.setState({ renaming: false }) }, dropName: () => this.setState({ renaming: false }),
        isSaved: !!saved, canSave: !!src && !saved, savedTo: saved ? saved.folder + '\\' + saved.name : '', save: download,
        reveal: () => { if (saved) actions.openOutside(saved.path, 'reveal').catch(failed) },
        menuOpen, menuS: menuOpen ? 'true' : 'false', flipMenu: () => this.setState({ menu: !menuOpen, at: null }),
        menuX: at ? at.x + 'px' : 'auto', menuY: at ? at.y + 'px' : '48px', menuR: at ? 'auto' : '44px', menuFrom: at ? 'top left' : 'top right',
        rightClick: (e) => {
          if (e && e.preventDefault) e.preventDefault()
          const el = e && e.currentTarget
          if (!el || !el.getBoundingClientRect) return
          const r = el.getBoundingClientRect()
          this.setState({ menu: true, at: { x: Math.round(Math.max(8, Math.min(r.width - 228, e.clientX - r.left))), y: Math.round(52 + Math.max(0, Math.min(r.height - 40 - 31 * opts.length, e.clientY - r.top))) } })
        },
        opts: opts.map((o) => ({ name: o[0], d: o[1], key: o[2], run: o[3], rule: !!o[4] })),
        hasPic: kind === 'image' && !!src, hasPlay: kind === 'video' && !!src && !st.noPlay, playFailed: () => this.setState({ noPlay: true }), src,
        // A video whose picture the window cannot draw still loads, and plays its sound over nothing: it has no width.
        playReady: (e) => { const v = e && e.target; if (v && kindOf(name) !== 'sound' && !v.videoWidth) this.setState({ noPlay: true }) },
        isImage: kind === 'image', isPhone: false, isWide: false, prevLabel: 'What ' + name + ' shows',
        isVideo: false, paused: true, play: () => {}, playLabel: '', playD: '', clock: '', runCls: '', seen: '0%', soundS: 'true', soundLabel: '', soundTip: '', flipSound: () => {}, soundD: '',
        isText: kind === 'text', lines, isTable: kind === 'table', rows,
        isOther: kind === 'other' || (kind === 'video' && !!st.noPlay), otherLine: kind === 'video' ? 'This ' + (kindOf(name) === 'sound' ? 'sound' : 'video') + ' cannot be played here' : 'No preview for this kind of file',
        app: local || outside ? apps[ext] || 'its program' : 'your downloads', openIt: local || outside ? open('open') : download,
        hasNote: !!st.note, note: st.note || '',
        close: () => { if (typeof pr.onClose === 'function') pr.onClose() },
      }
    }
  }
