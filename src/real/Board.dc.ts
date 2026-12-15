// @ts-nocheck
// The studio of a conversation, for real. The picture is the canvas's T3Board. What lies on it comes from the node
// (service/Branchy.Service/Studios.cs): the conversation's folder to look at, level by level. A folder is a thing
// he goes into (a double click), and the folders that lead to where he is stand in the head. Each thing lies at
// the place the node keeps for it, with his notes. A picture and a video show themselves; a folder, a document,
// a 3D file and a text get a drawing of their kind. A file that was changed, by the agent or by him in another
// program, is read anew: the level is looked at again when the window comes back, and while the agent works.
// Built: V picks and drags (Ctrl picks more; the node keeps where a thing is put), a box on empty ground picks what
// it touches, H drags the studio and so does V while Shift is held, the wheel moves it, Ctrl + wheel and the
// buttons make it larger and smaller, the title lists his studios, "Terminal" leads back to the conversation. T
// puts a note where he presses, and a double click writes in one again; a double click on a file opens it. A file
// dropped from Windows goes into the folder he looks at and lies where he dropped it, picked. A right click on a
// thing opens its menu: the way to open it that fits its kind (the viewer, or its program), Mention in the
// message, Copy, Download, Rename, Remove. What he does to a thing here is done to its file (his words of 13
// December 2026): a thing he drags onto a folder goes into that folder (the folder shows that it takes it), Rename
// gives the file or the folder another name, and Remove, the Delete key and the bar over one picked thing take it
// out of the folder (the node puts it into .branchy/removed there and deletes nothing). Out of a folder a thing
// goes two ways: "Move to" in its menu (one folder up, or a folder of this level), and a button that stands at the
// lower right while he drags inside a folder; held over it for a moment, what he holds goes one folder up, the
// Studio shows that level and he still holds it. A sound is a bar with a
// button that plays it. The agent at work shows for as long as it works and six seconds after: its pointer on the
// file it reads, with a plus where it makes one (a tile with a dashed frame until the file is there) or where a
// thing came that a command of it made, a pencil and a frame on a file it changes, and on the folder that leads
// to its file when he looks from above; before its first file it waits at the upper left of what he sees. At the
// right stands the conversation (conversation.ts: his message, the agent's answer, the line that shows a file the
// answer names) with the line of what the agent does this moment and the box; what is picked goes into his next
// message, a file or a folder as a file of the message, a note as its text.
// The pen (P) circles a part in one of three inks: the loop stays as a thin line with its name, stands in the box
// as a small picture and goes with the message as a picture of what he circled (pen.ts); Ctrl+Z takes the last
// loop away. Not built, and it says so: a folder dropped from Windows. Not built and not shown: the studio of a task.
// Prop: conv (the conversation whose studio this is).
import { createElement } from 'react'
import { faceOf, ran, whoOf, withStores } from './base'
import { MODES, askWords, base, blocksOf, boxKey, factsOf, firstSight, givenIn, lastTurnOf, linesOf, liveCls, liveOf, msgsOf, namedIn, noLive, problemOf, saidLine, shownMsgs, waitingAsk, writtenIn } from './conversation'
import { copyFile, fileUrl, keep, leftWords, pickFiles, pickFolder, saveCopy, saveFrom } from './files'
import { go, notBuilt, say } from './nav'
import { actions, node } from './node'
import { INKS, isLoop, lineOf, nextN, partName, pictureOf, smallOf, tagOf } from './pen'
import { plusRows } from './plus'
import { skillParts } from './slash'
import { NOTE, ROOM, aimOf, cameOn, chipName, crumbsOf, fitted, folderAt, freePlace, holdsWord, kindWord, lyingOn, noteName, notesOn, sentText, stemOf, tileOf, wayOf } from './studios'

const TOOLS = [
  ['select', 'V', 'Select and drag', 'M5 3l13 8-5.5 1.6L10 19z'],
  ['hand', 'H', 'Hand: drag the studio', 'M8 12V5.5a1.5 1.5 0 013 0V11M11 10V4.5a1.5 1.5 0 013 0V11M14 11V6.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1a5 5 0 01-4.2-2.3L4 14.5a1.5 1.5 0 012.5-1.6L8 15'],
  ['text', 'T', 'Text: a note where you press', 'M5 6V4h14v2M12 4v16M9 20h6'],
  ['pen', 'P', 'Pen: circle a part', 'M4 20l1.2-4.6L16.6 4a2 2 0 012.9 0l.5.5a2 2 0 010 2.9L8.6 18.8zM14.5 6.1l3.4 3.4'],
]
/** The inks of the pen as the appearance names them. */
const INK_OF = { t1: '$t1', red: '$red', green: '$green' }
const BG = { picture: '$raised', film: '$raised', folder: 'transparent', sound: '$raised', pdf: '$t1', cube: '$raised', text: '$raised', plain: '$raised', note: '$pick' }
const SIGNS = { move: 'M4 12h15M14 7l5 5-5 5', up: 'M12 19V6M7 11l5-5 5 5', folder: 'M3 7a1 1 0 011-1h5l2 2h8a1 1 0 011 1v9a1 1 0 01-1 1H4a1 1 0 01-1-1z', open: 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5', edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4', at: 'M16 12a4 4 0 11-8 0 4 4 0 018 0zM16 8v5a2.5 2.5 0 005 0v-1a9 9 0 10-3.5 7.1', copy: 'M9 9h10v11H9zM5 15V4h10', save: 'M12 4v11M7 11l5 5 5-5M5 20h14', bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13' }
const none = () => {}
// The button that takes what he holds one folder up: where it lies in the Studio (as in the picture's source), and
// how long he holds a thing over it before it acts.
const OUT = { w: 184, h: 40, right: 16, bottom: 64, wait: 1200 }
/** Every list of the picture empty: what stands there for the moment a studio is gone. */
const EMPTY = { studioParts: [], items: [], loops: [], menuOpts: [], tools: [], inks: [], turns: [], chips: [], crumbs: [] }
/** A thing that is out of sight is not drawn: it keeps its turn in the list and takes no room. */
const UNSEEN = { lift: 'auto', over: 'auto', isSound: false, playLabel: '', playing: 'false', play: none, playD: '', heard: '0%', naming: false, newName: '', typeName: none, nameKey: none, nameDone: none, x: '0', y: '0', w: '0', h: '0', name: '', text: '', isPage: false, isTall: false, isLayout: false, isPdf: false, isCube: false, isText: false, isNote: false, isSoon: false, sweepCls: '', isShot: false, isFilm: false, isFolder: false, holds: '', src: '', seen: none, lost: none, hasCap: false, shown: false, editing: false, on: false, label: '', bg: 'none', edge: 'none', ring: 'none', cursor: 'inherit', down: none, edit: none, type: none, done: none, bar: false, barLabel: '', acts: [] }
/** A thing is known by a key: a file by its path in the conversation, a note by its id, a note he is writing for the first time by a number. */
const fileKey = (path) => 'f:' + path
const noteKey = (id) => 'n:' + id
const isNew = (key) => String(key).startsWith('new:')
/** How long the agent's pointer stays after it finished (his words of 13 December 2026: it was gone too soon). */
const STAYS = 6000
const PLAY = 'M7 4l13 8-13 8z'
const PAUSE = 'M7 4h4v16H7zM14 4h4v16h-4z'
const without = (map, key) => { const next = { ...(map || {}) }; delete next[key]; return next }
const wordsOfError = (e, or) => (e && e.message ? e.message : or)

export default (DCLogic) =>
  class RealBoard extends withStores(DCLogic) {
    mounted() {
      const id = this.props.conv
      // The conversation stands at the right: its messages are read, and an answer he finds there is seen.
      actions.open(id)
      // What lies in the folder he looks at lies on the studio now; while the agent works it is looked at again
      // every few seconds, and whenever the window comes back from another program (he may have changed a file there).
      // Which level the node has looked at is kept: what lies there then is not new, what comes after is.
      this.look = () => { const level = String((this.state || {}).level || ''); return actions.lookStudio(id, level).then(() => { if (this.looked !== level) { this.looked = level; this.forceUpdate() } }).catch(none) }
      // He came here by a folder that went with a message: the Studio opens on that folder.
      const first = String(this.props.level || '')
      if (first) this.setState({ level: first }, this.look)
      else this.look()
      window.addEventListener('focus', this.look)
      // Shift held with V is the hand. A capital letter in the box is not.
      this.onShift = (e) => {
        if (e.type === 'blur') { if ((this.state || {}).shift) this.setState({ shift: false }); return }
        if (e.key !== 'Shift') return
        const on = e.type === 'keydown'
        const el = document.activeElement
        if (on && el && /^(TEXTAREA|INPUT)$/.test(el.tagName)) return
        if (!!(this.state || {}).shift !== on) this.setState({ shift: on })
      }
      window.addEventListener('keydown', this.onShift)
      window.addEventListener('keyup', this.onShift)
      window.addEventListener('blur', this.onShift)
      // A file let go beside the studio must not take the window away to that file.
      this.noLeave = (e) => { if (e && e.preventDefault) e.preventDefault() }
      window.addEventListener('dragover', this.noLeave)
      window.addEventListener('drop', this.noLeave)
      // The wheel is heard on the studio itself: only so Ctrl + wheel can be kept from making the whole window larger.
      this.grid = document.querySelector('main [role="application"]')
      this.onWheel = (e) => { if (this.wheel) this.wheel(e) }
      if (this.grid) {
        this.grid.addEventListener('wheel', this.onWheel, { passive: false })
        this.grid.focus()
      }
      // The clock of the line over the box goes on while the agent works.
      this.clock = setInterval(() => {
        const c = node.getState().conversations.find((x) => x.id === id)
        if (!c || c.state !== 'working') return
        this.forceUpdate()
        if ((this.ticks = (this.ticks || 0) + 1) % 4 === 0) this.look()
      }, 1000)
      this.stick = true
      setTimeout(() => {
        const flow = document.querySelector('main aside .scroll')
        if (!flow) return
        this.onScroll = () => { this.stick = flow.scrollHeight - flow.scrollTop - flow.clientHeight < 90 }
        flow.addEventListener('scroll', this.onScroll)
        flow.scrollTop = flow.scrollHeight
      }, 0)
    }

    unmounted() {
      if (this.grid) this.grid.removeEventListener('wheel', this.onWheel)
      clearInterval(this.clock)
      clearTimeout(this.saidTimer)
      clearTimeout(this.restTimer)
      if (this.sound) this.sound.pause()
      window.removeEventListener('focus', this.look)
      window.removeEventListener('keydown', this.onShift)
      window.removeEventListener('keyup', this.onShift)
      window.removeEventListener('blur', this.onShift)
      window.removeEventListener('dragover', this.noLeave)
      window.removeEventListener('drop', this.noLeave)
      const flow = document.querySelector('main aside .scroll')
      if (flow && this.onScroll) flow.removeEventListener('scroll', this.onScroll)
      // A note he was writing in as he left is kept.
      if (this.editing) this.finish(this.editing)
    }

    /** What he writes to the agent here and does not send stays with this studio: the words and the files added with "+". */
    unsentAt() {
      return [['studio:' + this.props.conv, ['draft', 'files']]]
    }

    updated() {
      // While he reads the end of the conversation, the end stays in sight as the answer grows.
      const flow = document.querySelector('main aside .scroll')
      if (flow && this.stick) flow.scrollTop = flow.scrollHeight
      // A note he begins to write in gets the cursor, after the press that began it is over (that press gives the
      // studio the keys). One he stops writing in is kept, however he stopped: a press elsewhere, another thing, leaving.
      // A name he begins to change gets the cursor, with the part before the ending marked.
      const naming = String((this.state || {}).naming || '')
      if (naming !== (this.namingNow || '')) {
        this.namingNow = naming
        if (naming) setTimeout(() => {
          const box = document.querySelector('main input[aria-label="Name"]')
          if (box && (this.state || {}).naming === naming) { box.focus(); box.setSelectionRange(0, stemOf(box.value)) }
        }, 0)
      }
      const edit = String((this.state || {}).edit || '')
      if (edit === (this.editing || '')) return
      const before = this.editing
      this.editing = edit
      if (before) this.finish(before)
      if (edit) setTimeout(() => {
        const box = document.querySelector('main textarea[aria-label="Text of the note"]')
        if (box && (this.state || {}).edit === edit) { box.focus(); box.setSelectionRange(box.value.length, box.value.length) }
      }, 0)
    }

    /**
     * He stopped writing in a note: the node keeps it. One he put down and never wrote in does not stay; one that
     * was there keeps what stands in it now. Until the node has it, the note shows what he wrote.
     */
    finish(key) {
      const id = this.props.conv
      const st = this.state || {}
      const failed = (e) => say(wordsOfError(e, 'The note could not be kept'))
      if ((this.off || {})[key]) return
      if (isNew(key)) {
        const made = (st.fresh || []).find((k) => k.id === key)
        if (!made) return
        const words = String((st.texts || {})[key] || '')
        const at = (st.at || {})[key] || [made.x, made.y]
        const forget = (selOf) => this.setState((now) => ({ fresh: ((now || {}).fresh || []).filter((k) => k.id !== key), texts: without((now || {}).texts, key), hs: without((now || {}).hs, key), at: without((now || {}).at, key), sel: selOf((now || {}).sel || []) }))
        const unpick = (sel) => sel.filter((k) => k !== key)
        if (!words.trim()) { forget(unpick); return }
        actions.addNote(id, { text: words, x: at[0], y: at[1], w: made.w, h: (st.hs || {})[key] || made.h, in: made.in || '' })
          .then((note) => forget((sel) => sel.map((k) => (k === key ? noteKey(note) : k))))
          .catch((e) => { forget(unpick); failed(e) })
        return
      }
      const studio = node.getState().studios.find((x) => x.conversation === id)
      const note = studio ? notesOn(studio).find((k) => noteKey(k.id) === key) : null
      if (!note) return
      const words = (st.texts || {})[key] !== undefined ? String(st.texts[key]) : note.text
      const h = (st.hs || {})[key] || note.h
      this.writes = this.writes || {}
      const turn = (this.writes[key] = (this.writes[key] || 0) + 1)
      // What he wrote stands in for the node's words until the node has them; not when he writes in it again meanwhile.
      const forget = () => this.setState((now) => (this.writes[key] !== turn || (now || {}).edit === key ? null : { texts: without((now || {}).texts, key), hs: without((now || {}).hs, key) }))
      if (words.trim() === note.text && h === note.h) { forget(); return }
      actions.writeNote(id, note.id, { text: words, h }).then(forget).catch((e) => { forget(); failed(e) })
    }

    async addFiles(list) {
      const id = this.props.conv
      for (const file of list) {
        try {
          // Given to the conversation: it stands in the box as a chip, also when he has gone elsewhere meanwhile.
          this.addToUnsent(0, 'files', await keep(id, file))
        } catch (e) { say(wordsOfError(e, 'The file could not be kept')) }
      }
    }

    /** Files he dropped from Windows: each goes into the folder he looks at, where he let go, and all are picked. */
    async dropFiles(list, level, at) {
      const id = this.props.conv
      const keys = []
      for (const [i, file] of list.entries()) {
        try {
          keys.push(fileKey(await actions.dropOnStudio(id, level, file, { x: at[0] + i * 24, y: at[1] + i * 24 })))
        } catch (e) { say(wordsOfError(e, 'The file could not be kept')) }
      }
      // What he put there himself is not the agent's.
      this.own = (this.own || []).concat(keys)
      if (keys.length && String((this.state || {}).level || '') === level) this.setState({ sel: keys, menu: null, edit: '' })
    }

    renderVals() {
      const pr = this.props || {}
      const n = node.getState()
      const id = pr.conv
      const c = n.conversations.find((x) => x.id === id)
      const studio = n.studios.find((x) => x.conversation === id)
      this.wheel = null
      if (!c || !studio) return EMPTY
      const s = { tool: 'select', level: '', shift: false, drop: false, sel: [], at: {}, into: '', pan: [0, 0], zoom: 100, box: null, pop: '', dims: {}, bad: {}, menu: null, edit: '', naming: '', nameText: '', playing: '', heard: 0, texts: {}, hs: {}, fresh: [], view: '', said: '', draft: '', files: [], ink: 't1', loops: [], draw: null, ...(this.state || {}) }
      // Shift held with V is the hand, for as long as it is held.
      const tool = s.tool === 'select' && s.shift ? 'hand' : s.tool
      const level = s.level
      const model = whoOf(c)
      const items = n.items[id] || []
      const stop = (e) => { if (e && e.stopPropagation) e.stopPropagation() }
      const z = s.zoom / 100
      const px = (v) => Math.round(v) + 'px'
      const r1 = (v) => Math.round(v * 10) / 10
      const failed = (e) => say(wordsOfError(e, 'It did not work'))
      // He is looking at the conversation: an answer that arrives is seen at once.
      if (firstSight(this.sights || (this.sights = {}), c)) actions.seen(id)

      // What lies on the level he looks at: its folders and files, then his notes there, then a note he is writing
      // for the first time. A picture or a video that cannot be read keeps its name alone, until its file is written
      // anew: one that was read while the agent was still writing it is read again then (it stayed a grey tile in
      // the program once, 13 December 2026). A note is as high as what he wrote in it.
      const files = lyingOn(studio, level).map((t) => {
        const key = fileKey(t.path)
        const sight = key + '@' + (t.changed || 0)
        const kind = tileOf(t.path, !!t.folder)
        const shows = kind === 'picture' || kind === 'film'
        const tile = shows && s.bad[sight] ? 'plain' : kind
        const room = shows ? (tile === kind && s.dims[sight]) || ROOM[kind] : ROOM[tile]
        return { id: key, sight, path: t.path, note: '', folder: !!t.folder, holds: t.holds || 0, changed: t.changed || 0, name: base(t.path), tile, x: t.x, y: t.y, w: room[0], h: room[1], text: '' }
      })
      const noteDef = (key, note, k) => ({ id: key, path: '', note, folder: false, name: '', tile: 'note', x: k.x, y: k.y, w: k.w, h: s.hs[key] || k.h, text: s.texts[key] !== undefined ? s.texts[key] : k.text || '' })
      const defs = files.concat(notesOn(studio, level).map((k) => noteDef(noteKey(k.id), k.id, k)), s.fresh.filter((k) => (k.in || '') === level).map((k) => noteDef(k.id, '', k)))
      const isNote = (d) => d.tile === 'note'
      // A file as it is now: one that was written since is read anew, not from what the window remembers.
      const urlOf = (d) => fileUrl(id, d.path) + (d.changed ? '&v=' + d.changed : '')
      // He goes into a folder, or back up: what was picked there stays behind, and the level is looked at.
      const goLevel = (to) => {
        if (to === level) return
        stopSound()
        this.setState({ level: to, sel: [], menu: null, box: null, edit: '', naming: '', pop: '', pan: [0, 0] }, () => this.look && this.look())
      }
      const stopSound = () => { if (this.sound) { this.sound.pause(); this.sound = null }; if ((this.state || {}).playing) this.setState({ playing: '', heard: 0 }) }
      // A sound plays where it lies, one at a time, after he pressed its button.
      const play = (d) => () => {
        const was = (this.state || {}).playing
        stopSound()
        if (was === d.id) return
        const a = new Audio(urlOf(d))
        this.sound = a
        const over = () => { if (this.sound === a) { this.sound = null; this.setState({ playing: '', heard: 0 }) } }
        a.ontimeupdate = () => { if (this.sound === a && a.duration) this.setState({ heard: a.currentTime / a.duration }) }
        a.onended = over
        this.setState({ playing: d.id, heard: 0 })
        a.play().catch(() => { if (this.sound === a) { over(); say('That sound cannot be played here') } })
      }
      const nameOf = (d) => (isNote(d) ? noteName(d.text) : d.name)
      // While he drags a thing it is where his hand is; the node's place counts again once the node has kept the new one.
      const posOf = (d) => s.at[d.id] || [d.x, d.y]
      const sel = s.sel.filter((k) => defs.some((d) => d.id === k))
      const one = sel.length === 1 ? sel[0] : ''
      const picked = sel.map((k) => defs.find((d) => d.id === k))

      // how much the window draws the studio smaller or larger (the size of the text in Settings)
      const scaleOf = (e) => { const el = e && e.currentTarget; const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null; return r && r.width && el.offsetWidth ? r.width / el.offsetWidth : 1 }
      const point = (e) => { const el = e && e.currentTarget; const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : { left: 0, top: 0 }; const k = scaleOf(e); return [((e && e.clientX || 0) - r.left) / k, ((e && e.clientY || 0) - r.top) / k] }
      const onBoard = (e) => { const p = point(e); return [(p[0] - s.pan[0]) / z, (p[1] - s.pan[1]) / z] }
      const right = (e) => !!(e && e.button === 2)

      // A line at the foot of the studio that says what was just done; it goes away by itself.
      const tell = (said) => {
        this.setState({ menu: null, said })
        clearTimeout(this.saidTimer)
        this.saidTimer = setTimeout(() => this.setState({ said: '' }), 2600)
      }

      // The node keeps where he put things. Until it has, they stay where he let go; when it refuses, they go back.
      const place = (places) => {
        const turn = (this.turn = (this.turn || 0) + 1)
        this.last = this.last || {}
        places.forEach((p) => { this.last[p.key] = turn })
        const settle = () => this.setState((st) => {
          const at = { ...((st || {}).at || {}) }
          const held = this.drag && this.drag.kind === 'item' ? this.drag.start : {}
          places.forEach((p) => { if (this.last[p.key] === turn && !held[p.key]) delete at[p.key] })
          return { at }
        })
        actions.placeThings(id, places.map((p) => { const d = defs.find((x) => x.id === p.key); return d && d.note ? { note: d.note, x: p.x, y: p.y } : { path: d ? d.path : String(p.key).startsWith('f:') ? String(p.key).slice(2) : '', x: p.x, y: p.y } }))
          .then(settle).catch((e) => { settle(); say(wordsOfError(e, 'It could not be moved')) })
      }

      // Removed: a file or a folder leaves the conversation's folder (the node puts it into .branchy/removed there and
      // deletes nothing), a note is gone. A note he never kept only goes.
      const remove = (keys) => {
        const gone = keys.map((k) => defs.find((d) => d.id === k)).filter(Boolean)
        // What goes is not kept once more on its way out.
        this.off = this.off || {}
        keys.forEach((k) => { this.off[k] = true })
        this.setState({ sel: [], menu: null, edit: gone.some((d) => d.id === s.edit) ? '' : s.edit, fresh: s.fresh.filter((k) => !keys.includes(k.id)) })
        const paths = gone.filter((d) => d.path).map((d) => d.path)
        const notes = gone.filter((d) => d.note).map((d) => d.note)
        if (gone.some((d) => d.id === s.playing)) stopSound()
        if (paths.length || notes.length) actions.removeThings(id, paths, notes).then(() => { if (paths.length) tell('Moved to .branchy/removed in the folder') }).catch((e) => { failed(e); if (this.look) this.look() })
      }
      // Another name for a file or a folder: kept when he presses Enter or goes elsewhere, left with Escape.
      const rename = (d) => {
        const st = this.state || {}
        if (st.naming !== d.id) return
        const name = String(st.nameText || '').trim()
        this.setState({ naming: '' })
        if (!name || name === d.name) return
        actions.nameThing(id, d.path, name)
          .then((path) => { this.own = (this.own || []).concat(fileKey(path)); this.setState((now) => ({ sel: ((now || {}).sel || []).map((k) => (k === d.id ? fileKey(path) : k)) })) })
          .catch((e) => say(wordsOfError(e, 'It could not be named so')))
      }
      const write = (d) => () => { if (isNote(d)) this.setState({ edit: d.id, sel: [d.id], menu: null, box: null }) }

      const down = (e) => {
        if (right(e)) return
        if (s.tool === 'hand' || (s.tool === 'select' && e && e.shiftKey)) { this.drag = { kind: 'pan', sx: e.clientX || 0, sy: e.clientY || 0, ox: s.pan[0], oy: s.pan[1] }; return }
        const p = onBoard(e)
        // P: a line begins where he pressed, also over a thing
        if (s.tool === 'pen') { this.drag = { kind: 'pen', pts: [p] }; this.setState({ draw: [p], menu: null, edit: '', box: null }); return }
        // T: a note where he pressed, to write in at once
        if (s.tool === 'text') {
          const key = 'new:' + (this.made = (this.made || 0) + 1)
          this.setState({ fresh: s.fresh.concat({ id: key, in: level, x: Math.round(p[0]), y: Math.round(p[1]), w: NOTE.w, h: NOTE.h, text: '' }), sel: [key], edit: key, tool: 'select', box: null, menu: null })
          return
        }
        // select on empty ground: a box begins; a mere press picks nothing
        const kept = e && (e.ctrlKey || e.metaKey) ? sel : []
        this.drag = { kind: 'box', a: p, base: kept }
        if (sel.length !== kept.length || s.edit || s.box) this.setState({ sel: kept, edit: '', box: null })
      }
      const itemDown = (d) => (e) => {
        // With the hand, and with Shift held, a press on a thing drags the studio like a press beside it.
        if (s.tool !== 'select' || (e && e.shiftKey)) return
        stop(e)
        if (right(e)) return
        const more = !!(e && (e.ctrlKey || e.metaKey))
        const next = more ? (sel.includes(d.id) ? sel.filter((x) => x !== d.id) : sel.concat(d.id)) : (sel.includes(d.id) ? sel : [d.id])
        const start = {}
        defs.filter((x) => next.includes(x.id)).forEach((x) => { start[x.id] = posOf(x) })
        this.drag = { kind: 'item', sx: e.clientX || 0, sy: e.clientY || 0, start, moved: false }
        this.setState({ sel: next, edit: '', box: null })
      }
      const move = (e) => {
        const g = this.drag
        if (!g) return
        if (g.kind === 'pen') {
          const p = onBoard(e)
          const q = g.pts[g.pts.length - 1]
          if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) >= 3) { g.pts.push(p); this.setState({ draw: g.pts.slice() }) }
          return
        }
        if (g.kind === 'box') {
          const p = onBoard(e)
          if (!s.box && Math.abs(p[0] - g.a[0]) + Math.abs(p[1] - g.a[1]) < 3) return
          const x0 = Math.min(g.a[0], p[0]); const x1 = Math.max(g.a[0], p[0]); const y0 = Math.min(g.a[1], p[1]); const y1 = Math.max(g.a[1], p[1])
          const hit = defs.filter((d) => { const q = posOf(d); return q[0] <= x1 && q[0] + d.w >= x0 && q[1] <= y1 && q[1] + d.h >= y0 }).map((d) => d.id)
          this.setState({ box: [g.a, [Math.round(p[0]), Math.round(p[1])]], sel: g.base.concat(hit.filter((k) => !g.base.includes(k))) })
          return
        }
        const k = scaleOf(e)
        const dx = ((e.clientX || 0) - g.sx) / k; const dy = ((e.clientY || 0) - g.sy) / k
        if (g.kind === 'pan') this.setState({ pan: [Math.round(g.ox + dx), Math.round(g.oy + dy)] })
        else if (g.kind === 'item') {
          const at = { ...s.at }
          Object.keys(g.start).forEach((k2) => { at[k2] = [Math.round(g.start[k2][0] + dx / z), Math.round(g.start[k2][1] + dy / z)] })
          g.moved = true
          // A folder he holds them over shows that it takes them.
          const held = Object.keys(g.start)
          const into = folderAt(defs.filter((d) => d.folder).map((d) => { const q = posOf(d); return { id: d.id, x: q[0], y: q[1], w: d.w, h: d.h } }), onBoard(e), held)
          // Inside a folder a button at the lower right takes what he holds one folder up, once he has held it there
          // for a moment. For the folder above that one he leaves the button and comes back (his words of 13 December
          // 2026: "É só uma por vez").
          g.cx = e.clientX || 0; g.cy = e.clientY || 0
          const el = e && e.currentTarget; const p = point(e)
          const over = !!level && !g.busy && !!el && p[0] >= el.offsetWidth - OUT.right - OUT.w && p[0] <= el.offsetWidth - OUT.right && p[1] >= el.offsetHeight - OUT.bottom - OUT.h && p[1] <= el.offsetHeight - OUT.bottom
          if (!over) { if (g.wait) clearTimeout(g.wait); g.wait = 0; g.went = false }
          else if (!g.wait && !g.went) g.wait = setTimeout(() => { if (this.drag === g && this.outNow) this.outNow(g) }, OUT.wait)
          this.setState({ at, into: over ? '' : into, holding: !!level, out: over && !g.went })
        }
      }
      const up = () => {
        const g = this.drag
        this.drag = null
        if (!g) return
        // What he drew stays as a loop of this level; a mere press leaves nothing.
        if (g.kind === 'pen') {
          const had = (this.state || {}).loops || []
          const n = nextN(had)
          this.setState({ draw: null, loops: isLoop(g.pts) ? had.concat({ id: 'p' + n, n, ink: s.ink, in: level, pts: g.pts.map((q) => [Math.round(q[0]), Math.round(q[1])]) }) : had })
          return
        }
        if (g.kind === 'box') { if (s.box) this.setState({ box: null }); return }
        if (g.kind !== 'item' || !g.moved) return
        if (g.wait) clearTimeout(g.wait)
        if ((this.state || {}).holding || (this.state || {}).out) this.setState({ holding: false, out: false })
        // What he held is on its way one folder up: it is laid down there once the node has moved it.
        if (g.busy) return
        // Let go over a folder: they go into it. They lie where they lay until the node has put them there, and
        // stay there when it refuses (a name that is taken in that folder).
        const door = (this.state || {}).into ? defs.find((d) => d.id === (this.state || {}).into && d.folder) : null
        if ((this.state || {}).into) this.setState({ into: '' })
        if (door) {
          const going = Object.keys(g.start).filter((k) => !isNew(k)).map((k) => defs.find((d) => d.id === k)).filter(Boolean)
          this.setState((now) => { const back = { ...((now || {}).at || {}) }; Object.keys(g.start).forEach((k) => { delete back[k] }); return { at: back, sel: [] } })
          if (going.some((d) => d.id === s.playing)) stopSound()
          if (going.length) actions.putInto(id, going.filter((d) => d.path).map((d) => d.path), going.filter((d) => d.note).map((d) => d.note), door.path)
            .then(() => { tell('Put into ' + door.name); if (this.look) this.look() })
            .catch((e) => say(wordsOfError(e, 'It could not be put there')))
          return
        }
        const at = (this.state || {}).at || {}
        // A note the node does not have yet takes its place along when it is kept.
        const places = Object.keys(g.start).filter((k) => !isNew(k) && at[k] && (g.carried || at[k][0] !== g.start[k][0] || at[k][1] !== g.start[k][1])).map((k) => ({ key: k, x: at[k][0], y: at[k][1] }))
        if (places.length) place(places)
      }
      // One folder up with what he holds: the node moves the files, the Studio shows the level above, and what he
      // holds lies under the pointer there, still held. A name that is taken there is refused, and nothing changes.
      this.outNow = (g) => {
        g.wait = 0
        g.went = true
        const held = Object.keys(g.start).filter((k) => !isNew(k)).map((k) => defs.find((d) => d.id === k)).filter(Boolean)
        if (!held.length || !level) return
        const above = level.split('/').slice(0, -1).join('/')
        g.busy = true
        this.setState({ out: false })
        if (held.some((d) => d.id === s.playing)) stopSound()
        actions.putInto(id, held.filter((d) => d.path).map((d) => d.path), held.filter((d) => d.note).map((d) => d.note), above).then(() => {
          g.busy = false
          const now = this.state || {}
          const zz = (now.zoom || 100) / 100; const pan = now.pan || [0, 0]; const lay = now.at || {}
          // Where each lies in the window now is where it lies on the level above, which starts unmoved.
          const start = {}
          held.forEach((d) => { const q = lay[d.id] || [d.x, d.y]; start[d.note ? d.id : fileKey((above ? above + '/' : '') + d.name)] = [Math.round(q[0] + pan[0] / zz), Math.round(q[1] + pan[1] / zz)] })
          const keys = Object.keys(start)
          const holds = this.drag === g
          if (holds) { g.start = { ...start }; g.sx = g.cx; g.sy = g.cy; g.carried = true }
          this.setState({ level: above, sel: keys, at: { ...lay, ...start }, into: '', holding: holds && !!above, menu: null, box: null, edit: '', naming: '', pop: '', pan: [0, 0] }, () => {
            if (this.look) this.look()
            if (!holds && this.placeOut) this.placeOut(keys.map((k) => ({ key: k, x: start[k][0], y: start[k][1] })))
          })
          tell('Taken out of ' + base(level))
        }).catch((e) => { g.busy = false; say(wordsOfError(e, 'It could not be taken out')) })
      }
      this.placeOut = place
      const zoomTo = (to, at) => { const nz = Math.max(30, Math.min(300, to)); const z2 = nz / 100; this.setState({ zoom: nz, pan: [Math.round(at[0] - ((at[0] - s.pan[0]) / z) * z2), Math.round(at[1] - ((at[1] - s.pan[1]) / z) * z2)] }) }
      // The wheel moves the studio; with Ctrl it makes it larger and smaller where the pointer is.
      this.wheel = (e) => {
        const dy = (e && e.deltaY) || 0; const dx = (e && e.deltaX) || 0
        if (e && e.preventDefault) e.preventDefault()
        if (e && (e.ctrlKey || e.metaKey)) { if (dy) zoomTo(s.zoom + (dy < 0 ? 10 : -10), point(e)); return }
        if (dx || dy) this.setState({ pan: e && e.shiftKey ? [Math.round(s.pan[0] - (dx || dy)), s.pan[1]] : [Math.round(s.pan[0] - dx), Math.round(s.pan[1] - dy)] })
      }

      const md = s.menu ? defs.find((d) => d.id === s.menu.id && !isNew(d.id)) : null
      // The way a thing opens: a folder is gone into, a note is written in, a file opens in the viewer when Branchy
      // shows its kind itself and otherwise in the program Windows has for it, the way the viewer opens one.
      const openIt = (d) => () => {
        if (d.folder) { goLevel(d.path); return }
        if (isNote(d)) { write(d)(); return }
        if (wayOf(d.path) === 'Open') this.setState({ menu: null, view: d.path })
        else { this.setState({ menu: null }); actions.openFile(id, d.path, 'open').catch(failed) }
      }
      // What is in sight, with some room around it: a thing beyond it is not drawn, so a folder of a thousand
      // pictures reads only the ones he looks at. A thing he holds or writes in is always drawn.
      const gridW = this.grid ? this.grid.offsetWidth : 0
      const gridH = this.grid ? this.grid.offsetHeight : 0
      const inSight = (d, p) => !gridW || !gridH || sel.includes(d.id) || s.edit === d.id
        || (p[0] + d.w >= (-s.pan[0]) / z - 320 && p[0] <= (gridW - s.pan[0]) / z + 320 && p[1] + d.h + 30 >= (-s.pan[1]) / z - 320 && p[1] <= (gridH - s.pan[1]) / z + 320)
      const boardItems = defs.map((d) => {
        const on = sel.includes(d.id)
        const p = posOf(d)
        if (!inSight(d, p)) return UNSEEN
        const note = isNote(d)
        const takes = s.into === d.id
        const naming = s.naming === d.id
        const sounds = s.playing === d.id
        const editing = note && s.edit === d.id
        const asked = !!md && md.id === d.id
        const shows = d.tile === 'picture' || d.tile === 'film'
        return {
          x: px(p[0]), y: px(p[1]), w: px(d.w), h: px(d.h), name: d.name, text: d.text,
          // A picked thing is drawn on a sheet of its own, above the rest: dragged at a size that is no whole
          // number of points (70%), a thing drawn on the board's sheet left its edges behind as thin lines.
          // The folder that would take what he holds lies above it: under a large thing its mark would not be seen.
          lift: on || takes ? 'transform' : 'auto', over: takes ? '6' : on ? '5' : 'auto',
          isPage: false, isTall: false, isLayout: false, isPdf: d.tile === 'pdf', isCube: d.tile === 'cube', isText: d.tile === 'text', isNote: note, isSoon: false, sweepCls: '',
          // A video shows how it begins: it does not play here, and makes no sound.
          isShot: d.tile === 'picture', isFilm: d.tile === 'film', isFolder: d.tile === 'folder', holds: d.folder ? holdsWord(d.holds) : '', src: !shows ? '' : urlOf(d) + (d.tile === 'film' ? '#t=0.1' : ''),
          // A picture and a video take the room of their own proportions once they are read; one that cannot be read keeps its name alone.
          seen: (e) => { const el = e && e.currentTarget; const w = el ? el.naturalWidth || el.videoWidth : 0; if (w) { const room = fitted(w, el.naturalHeight || el.videoHeight); this.setState((st) => ({ dims: { ...((st || {}).dims || {}), [d.sight]: room } })) } },
          lost: () => this.setState((st) => ({ bad: { ...((st || {}).bad || {}), [d.sight]: true } })),
          // A sound: the bar shows how far it has played, the button plays and stops it.
          isSound: d.tile === 'sound', playLabel: (sounds ? 'Stop ' : 'Play ') + d.name, playing: sounds ? 'true' : 'false', play: play(d), playD: sounds ? PAUSE : PLAY, heard: sounds ? Math.round(s.heard * 100) + '%' : '0%',
          // Another name is written where the name stands.
          naming, newName: naming ? s.nameText : '', typeName: (e) => this.setState({ nameText: String(e.target.value).slice(0, 120) }),
          nameKey: (e) => { stop(e); if (e.key === 'Enter') { e.preventDefault(); rename(d) } else if (e.key === 'Escape') this.setState({ naming: '' }) },
          nameDone: () => rename(d),
          hasCap: !note && !naming, shown: !editing, editing, on, label: nameOf(d) + (d.folder ? ', folder' : '') + (takes ? ', takes what you hold' : '') + (on ? ', picked' : ''),
          // A folder is its sign in a small frame (his words of 13 December 2026: a small edge, to show that it is a
          // folder). One he holds things over shows that it takes them.
          bg: takes ? '$pick' : BG[d.tile], edge: '1px solid $frame', ring: on || takes ? '1px solid $t1' : asked ? '1px solid $t4' : 'none', cursor: tool === 'select' ? 'move' : 'inherit',
          down: itemDown(d), edit: tool === 'select' ? openIt(d) : none,
          // The note grows with what is written in it, and takes no more than the node keeps.
          type: (e) => {
            const el = e && e.target
            if (!el) return
            const words = String(el.value).slice(0, NOTE.longest)
            const was = el.style.height
            el.style.height = '0px'
            const high = Math.max(NOTE.h, Math.min(NOTE.highest, el.scrollHeight + 2))
            el.style.height = was
            this.setState((st) => ({ texts: { ...((st || {}).texts || {}), [d.id]: words }, hs: { ...((st || {}).hs || {}), [d.id]: high } }))
          },
          done: () => { if ((this.state || {}).edit === d.id) this.setState({ edit: '' }) },
          bar: one === d.id && !editing && !s.box && !asked, barLabel: 'What to do with ' + nameOf(d),
          acts: (note ? [{ label: 'Edit', run: write(d) }] : []).concat([{ label: 'Remove', run: () => remove([d.id]) }]),
        }
      })

      // The menu of a thing: what it is, the way to open it that fits its kind, then the same for every thing. A
      // folder is no file to copy or download; a note has no name of its own to change.
      const openWay = (d) => [isNote(d) ? 'Edit' : d.folder ? 'Open' : wayOf(d.path), isNote(d) ? SIGNS.edit : SIGNS.open, openIt(d)]
      const copy = (d) => () => { (isNote(d) ? navigator.clipboard.writeText(d.text).then(() => 'Text copied') : copyFile(d.name, urlOf(d))).then(tell).catch((e) => { this.setState({ menu: null }); failed(e) }) }
      const download = (d) => () => {
        if (this.saving) return
        this.saving = true
        const saved = isNote(d) ? saveCopy('Note.txt', new Blob([d.text], { type: 'text/plain' })) : saveFrom(d.name, urlOf(d))
        saved.then((copy) => tell('Saved to ' + copy.folder)).catch((e) => { this.setState({ menu: null }); failed(e) }).finally(() => { this.saving = false })
      }
      // Move to: the folder above, when he is in one, and the folders that lie on this level.
      const moveTo = (d, to, word) => () => {
        this.setState({ menu: null, sel: sel.filter((x) => x !== d.id) })
        if (d.id === s.playing) stopSound()
        actions.putInto(id, d.path ? [d.path] : [], d.note ? [d.note] : [], to).then(() => { tell(word); if (this.look) this.look() }).catch((e) => say(wordsOfError(e, 'It could not be put there')))
      }
      const moves = !md ? [] : (level ? [['One folder up', SIGNS.up, moveTo(md, level.split('/').slice(0, -1).join('/'), 'Taken out of ' + base(level))]] : [])
        .concat(defs.filter((d) => d.folder && d.id !== md.id).sort((a, b) => a.name.localeCompare(b.name)).map((d) => [d.name, SIGNS.folder, moveTo(md, d.path, 'Put into ' + d.name)]))
      const menuOpts = !md ? [] : (s.menu.moving ? moves : [openWay(md)].concat(
        [['Mention in the message', SIGNS.at, () => this.setState({ menu: null, sel: sel.includes(md.id) ? sel : sel.concat(md.id) })]],
        md.folder ? [] : [['Copy', SIGNS.copy, copy(md)], ['Download', SIGNS.save, download(md)]],
        isNote(md) ? [] : [['Rename', SIGNS.edit, () => this.setState({ menu: null, naming: md.id, nameText: md.name, sel: [md.id], edit: '' })]],
        moves.length ? [['Move to', SIGNS.move, () => this.setState({ menu: { ...s.menu, moving: true } })]] : [],
        [['Remove', SIGNS.bin, () => remove([md.id]), true]])).map((o) => ({ name: o[0], d: o[1], run: o[2], rule: !!o[3], cls: o[3] ? 'opt del' : 'opt', ink: o[3] ? '#f27f7f' : '$t3' }))
      const ctx = (e) => {
        if (e && e.preventDefault) e.preventDefault()
        if (tool !== 'select' && tool !== 'hand') return
        const p = onBoard(e)
        const d = defs.slice().reverse().find((x) => { const q = posOf(x); return !isNew(x.id) && p[0] >= q[0] && p[0] <= q[0] + x.w && p[1] >= q[1] && p[1] <= q[1] + x.h })
        if (!d) { if (s.menu) this.setState({ menu: null }); return }
        const at = point(e); const el = e && e.currentTarget
        const wide = (el && el.offsetWidth) || 830; const high = (el && el.offsetHeight) || 828
        this.setState({ menu: { id: d.id, x: Math.round(Math.max(8, Math.min(wide - 240, at[0]))), y: Math.round(Math.max(8, Math.min(high - 220, at[1]))) }, pop: '', edit: '' })
      }

      // A file dragged over from Windows: the studio shows that it takes it, and on release it goes into the folder
      // he looks at, its middle where he let go.
      const carries = (e) => !!(e && e.dataTransfer && [...e.dataTransfer.types].includes('Files'))
      const dragOver = (e) => { if (!carries(e)) return; e.preventDefault(); if (!s.drop) this.setState({ drop: true }) }
      const dragLeave = (e) => { const to = e && e.relatedTarget; const el = e && e.currentTarget; if (!to || !el || !el.contains || !el.contains(to)) this.setState({ drop: false }) }
      const dropFile = (e) => {
        if (!carries(e)) return
        e.preventDefault()
        const p = onBoard(e)
        // A folder among them cannot be read as a file.
        const asked = [...(e.dataTransfer.items || [])].map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null))
        const list = [...e.dataTransfer.files].filter((f, i) => !(asked[i] && asked[i].isDirectory))
        this.setState({ drop: false })
        if (list.length < e.dataTransfer.files.length) notBuilt('Dropping a folder')
        if (list.length) this.dropFiles(list, level, [Math.round(p[0] - ROOM.picture[0] / 2), Math.round(p[1] - ROOM.picture[1] / 2)])
      }

      // The file that is open in the viewer (a thing of the studio, or a file an answer at the right links to), and
      // who it is from: he gave it, or the agent wrote it.
      const vd = s.view ? { path: s.view, name: base(s.view) } : null
      const viewed = vd ? files.find((d) => d.path === vd.path) : null
      const from = !vd ? '' : givenIn(items).some((g) => g.path === vd.path) ? 'You' : (writtenIn(items, model).find((w) => w.path === vd.path) || { who: model }).who

      // The conversation, as little of it as the picture shows here: his message, then what the agent answered to it.
      // A turn he started with Continue has no message of its own and stands under the one before.
      const lastTurn = lastTurnOf(items)
      const until = c.limitUntil ? new Date(c.limitUntil).toTimeString().slice(0, 5) : ''
      const usedUpLine = 'Its subscription is used up.' + (until ? ' Back at ' + until + '.' : '')
      const shows = { url: (path) => fileUrl(id, path), open: (path) => this.setState({ view: path, menu: null }) }
      const rows = []
      for (const b of blocksOf(items)) {
        if (b.me || !rows.length) rows.push({ key: b.me ? b.me.id : b.turn ? b.turn.id : '', text: b.me ? saidLine(b.me) : '', said: [], plain: '' })
        const row = rows[rows.length - 1]
        const t = b.turn
        if (!t) continue
        const f = factsOf(b, lastTurn, c.state === 'limit')
        const msgs = shownMsgs(msgsOf(t, { key: f.key, running: f.running, stopped: f.stopped, steps: [], open: [], flip: none, gap: '0', who: t.model || model, files: shows }), problemOf(t, f, usedUpLine))
        msgs.filter((m) => m.answered).forEach((m, i) => row.said.push(createElement('div', { key: f.key + ':' + i }, m.answer)))
        row.plain += '\n' + t.text
      }
      // A message he sent while the agent works waits for it; it stands here as his, without an answer yet.
      for (const q of c.queue || []) rows.push({ key: q.id, text: saidLine(q), said: [], plain: '' })
      // The files of every level the node has looked at: an answer may name one that lies in another folder.
      const everyFile = lyingOn(studio).filter((t) => !t.folder)
      const lying = everyFile.map((t) => t.path)
      const turns = rows.map((u) => {
        // The line under an answer: a file the answer names that lies on this studio. A press goes to its folder,
        // picks it and brings it into sight.
        const named = namedIn(u.plain, lying)
        const t = named ? everyFile.find((x) => x.path === named) : null
        const show = () => {
          if (!t) return
          const d = files.find((x) => x.path === t.path)
          const q = d ? posOf(d) : [t.x, t.y]
          const room = d ? [d.w, d.h] : ROOM[tileOf(t.path)]
          const there = (t.in || '') === level
          const out = !there || (gridW && gridH && (q[0] * z + s.pan[0] < 0 || q[1] * z + s.pan[1] < 0 || (q[0] + room[0]) * z + s.pan[0] > gridW || (q[1] + room[1]) * z + s.pan[1] > gridH))
          this.setState({ level: t.in || '', sel: [fileKey(t.path)], menu: null, box: null, edit: '', ...(out && gridW && gridH ? { pan: [Math.round(gridW / 2 - (q[0] + room[0] / 2) * z), Math.round(gridH / 2 - (q[1] + room[1] / 2) * z)] } : {}) }, () => { if (!there && this.look) this.look() })
        }
        return { cls: 'msgin', hasPics: false, pics: [], text: u.text, hasAns: u.said.length > 0, ans: createElement('div', { key: u.key }, ...u.said), hasRef: !!t, ref: t ? base(t.path) : '', show }
      })

      // what it does this moment: the old step leaves upward, the new one comes from below
      const work = c.state === 'working'
      const ask = c.state === 'approve' ? waitingAsk(items) : null
      if (work) this.live = liveOf(this.live, c)
      const lv = this.live || noLive

      // The agent at work on the level he looks at (studios.ts, aimOf): its pointer stands at the file its last
      // step with a file read or changed, at the place of a file it is making, or on the folder that leads to its
      // file, and stays there through steps without a file. A thing that came onto the level while it works (a
      // picture a command made, a file it copied) draws the pointer too: no step names such a file. Before its
      // first file the pointer waits at the upper left of what he sees. The plus, the pencil and the frame say what
      // it does this moment: they show while that step runs (also while it waits for his go-ahead) and three
      // seconds from when it began, since a tool writes a file in less than one. The pointer stays for as long as
      // the agent works and six seconds after (his words of 13 December 2026: it showed for a second only).
      const keysNow = files.map((d) => d.id)
      if (this.looked !== level) this.seenOn = null
      else if (!this.seenOn || this.seenOn.level !== level) this.seenOn = { level, keys: keysNow }
      else {
        const came = work ? cameOn(this.seenOn.keys, keysNow, this.own || []) : ''
        if (came) this.came = { key: came, level, at: Date.now() }
        this.seenOn.keys = keysNow
      }
      // When it finished, the level is looked at once more: what its last command made is there then.
      if (this.wasWork && !work) setTimeout(() => this.look && this.look(), 400)
      this.wasWork = work
      const cameNow = work && this.came && this.came.level === level && Date.now() - this.came.at < 3000 ? defs.find((d) => d.id === this.came.key) || null : null
      const fileStep = (work && lastTurn ? [...lastTurn.steps].reverse().find((x) => x.file) : null) || null
      const fresh = !!fileStep && (!fileStep.done || Date.now() - (fileStep.time || 0) < 3000)
      const aim = aimOf(fileStep, c.folder, level, lyingOn(studio))
      this.makes = work ? this.makes || {} : {}
      if (fileStep && aim.at === 'new') this.makes[fileStep.id] = true
      const act = cameNow ? 'make' : !fresh || !aim.at || aim.at === 'folder' || !aim.writes ? '' : aim.at === 'new' || this.makes[fileStep.id] ? 'make' : 'edit'
      const aimed = cameNow || (aim.at === 'thing' || aim.at === 'folder' ? defs.find((d) => d.path === aim.path) : null)
      // A file that is being made and is not there yet: a tile at the place the node will lay it.
      const soonAt = !cameNow && aim.at === 'new' && fresh ? freePlace(files.map((d) => ({ x: posOf(d)[0], y: posOf(d)[1] })), notesOn(studio, level)) : null
      const soon = soonAt ? { x: soonAt[0], y: soonAt[1], w: ROOM.plain[0], h: ROOM.plain[1], name: base(aim.path) } : null
      const spot = aimed ? { x: posOf(aimed)[0], y: posOf(aimed)[1], w: aimed.w, h: aimed.h } : soon
      if (work) {
        this.rested = 0
        clearTimeout(this.restTimer)
        if (spot) this.ptr = { level, x: Math.round(spot.x + spot.w * 0.56), y: Math.round(spot.y + spot.h * 0.62) }
        else if (!this.ptr || this.ptr.level !== level) this.ptr = { level, x: Math.round((72 - s.pan[0]) / z), y: Math.round((84 - s.pan[1]) / z) }
      } else if (this.ptr && !this.rested) {
        this.rested = Date.now()
        clearTimeout(this.restTimer)
        this.restTimer = setTimeout(() => { this.ptr = null; this.rested = 0; this.forceUpdate() }, STAYS)
      }
      const ptr = this.ptr && this.ptr.level === level ? this.ptr : null
      const grip = act === 'edit' && aimed ? aimed : null
      if (soon) boardItems.push({ ...UNSEEN, x: px(soon.x), y: px(soon.y), w: px(soon.w), h: px(soon.h), name: soon.name, isSoon: true, sweepCls: 'sweep', shown: true, label: soon.name + ', ' + model + ' is making it', bg: '$raised', edge: '1px dashed $t4' })

      // The box: what is picked stands in it as names, a file added with "+" as a chip.
      const chip = (name, more) => ({ name, cls: '', nameCls: 'mono cut', padL: '8px', isPart: false, isFile: false, things: [], d: '', ink: 'none', offLabel: 'Take ' + name + ' out of the message', off: none, ...more })
      // What is picked stands over the box and goes with the message; a folder says that it is one (his words of 13
      // December 2026: the folders he picked were not there).
      const going = picked
      // The loops of this level: each a part with its name, a small picture of it in the box, and a way to take it away.
      const rooms = defs.map((d) => { const q = posOf(d); return { x: q[0], y: q[1], w: d.w, h: d.h } })
      const offLoop = (l) => () => this.setState((now) => ({ loops: ((now || {}).loops || []).filter((x) => x.id !== l.id) }))
      const parts = s.loops.filter((l) => (l.in || '') === level).map((l) => {
        const small = smallOf(l.pts, rooms, 24, 16, 1)
        const tag = tagOf(l.pts)
        return { loop: l, id: l.id, name: partName(l.n), d: lineOf(l.pts), ink: INK_OF[l.ink] || '$t1', tagX: px(tag[0]), tagY: px(tag[1]), offLabel: 'Take ' + partName(l.n) + ' away', off: offLoop(l),
          smallD: small.d, smallThings: small.things.map((q) => ({ x: q.x + 'px', y: q.y + 'px', w: q.w + 'px', h: q.h + 'px', bg: isNote(defs[q.at]) ? '$t3' : '$t2' })) }
      })
      const chips = going.map((d) => chip(isNote(d) ? nameOf(d) : chipName(d.name, d.folder), { nameCls: isNote(d) ? 'cut' : 'mono cut', off: () => this.setState({ sel: sel.filter((x) => x !== d.id) }) }))
        .concat(parts.map((l) => chip(l.name, { cls: 'msgin', nameCls: 'cut', padL: '3px', isPart: true, things: l.smallThings, d: l.smallD, ink: l.ink, offLabel: 'Take ' + l.name + ' out of the message and off the studio', off: l.off })))
        .concat(s.files.map((f) => chip(f.name, { cls: 'msgin', padL: '6px', isFile: true, off: () => this.setState({ files: s.files.filter((x) => x.path !== f.path) }) })))
      const canSend = s.draft.trim().length > 0 || s.files.length > 0
      // His message goes the ordinary way of this conversation: the picked files and folders and the added files are
      // its files, so the agent is told them as it is told any file he gives; a picked note goes as its text.
      const send = () => {
        if (!canSend) return
        const draft = s.draft
        const added = s.files
        const paths = [...new Set(going.filter((d) => d.path).map((d) => d.path).concat(added.map((f) => f.path)))]
        const text = sentText(going.filter(isNote).map((d) => d.text), draft)
        const loops = s.loops
        const back = (e) => { failed(e); this.setState({ draft, files: added, loops }) }
        this.stick = true
        this.setState({ draft: '', files: [], loops: loops.filter((l) => (l.in || '') !== level) })
        if (!parts.length) { actions.send(id, text, paths).catch(back); return }
        // Each part he circled is drawn as a picture and given to the conversation like a file he adds; then the
        // message goes with them. The colours are the ones he sees.
        const colour = (name) => {
          const probe = document.createElement('span')
          probe.style.color = 'var(--b-' + name + ')'
          document.body.appendChild(probe)
          const shown = getComputedStyle(probe).color
          probe.remove()
          return shown
        }
        const drawn = defs.map((d) => { const q = posOf(d); return { x: q[0], y: q[1], w: d.w, h: d.h, name: isNote(d) ? '' : d.name, text: isNote(d) ? d.text : '', src: d.tile === 'picture' ? fileUrl(id, d.path) : '' } })
        Promise.all(parts.map((l) => pictureOf(l.loop, drawn, colour).then((file) => keep(id, file))))
          .then((kept) => actions.send(id, text, paths.concat(kept.map((f) => f.path))))
          .catch(back)
      }
      const lines = linesOf(s.draft, 42)

      const box = s.box ? { x: Math.min(s.box[0][0], s.box[1][0]), y: Math.min(s.box[0][1], s.box[1][1]), w: Math.abs(s.box[0][0] - s.box[1][0]), h: Math.abs(s.box[0][1] - s.box[1][1]) } : null
      // His studios: a conversation that has none is not in the list. The studio of a task is not built, so no task stands here.
      const rowOf = (x) => {
        const here = x.id === id
        // How many things lie in a folder and all its folders is not counted, so no number stands here.
        return { name: x.title, isConv: true, isTask: false, model: whoOf(x), mark: '', tileLabel: '', count: '', here, on: here ? 'true' : 'false', fg: here ? '$t1' : '$t2', go: () => { if (here) this.setState({ pop: '' }); else go('studio', x.id) } }
      }
      const mine = n.conversations.filter((x) => n.studios.some((k) => k.conversation === x.id))
      return {
        studio: id, title: c.title, model, face: faceOf(c),
        gridLabel: 'Studio of ' + c.title + (level ? ', folder ' + level : '') + '. V select, H hand, T text, P pen',
        // The folders that lead to where he is: the conversation's folder first, each a press back up.
        hasCrumbs: true,
        crumbs: [{ name: c.folder || '~', level: '' }].concat(crumbsOf(level)).map((k, i) => ({ name: k.name, rule: i > 0, here: k.level === level ? 'page' : 'false', label: (k.level === level ? 'You are in ' : 'Go to ') + k.name, fg: k.level === level ? '$t2' : '$t4', go: () => goLevel(k.level) })),
        isDrop: s.drop, dragOver, dragLeave, dropFile,
        switchOpen: s.pop === 'switch' ? 'true' : 'false', switchIsOpen: s.pop === 'switch', switchLabel: c.title + ', choose another studio', flipSwitch: () => this.setState({ pop: s.pop === 'switch' ? '' : 'switch', menu: null }),
        studioParts: [{ name: 'Conversations', rows: mine.map(rowOf) }],
        anyOpen: !!s.pop || !!md, closeAll: () => this.setState({ pop: '', menu: null }), closeAllCtx: (e) => { if (e && e.preventDefault) e.preventDefault(); this.setState({ pop: '', menu: null }) },
        down, move, up, keep: stop, ctx,
        ctxOff: (e) => { stop(e); if (e && e.preventDefault) e.preventDefault() },
        key: (e) => {
          // While he writes in a note or a name the keys are letters.
          if (s.edit || s.naming) return
          const k = String((e && e.key) || '').toLowerCase()
          // Ctrl+Z takes the last loop of this level away.
          if (e && (e.ctrlKey || e.metaKey) && !e.altKey && k === 'z' && parts.length) { if (e.preventDefault) e.preventDefault(); parts[parts.length - 1].off(); return }
          if (e && (e.ctrlKey || e.metaKey || e.altKey)) return
          if (k === 'v') this.setState({ tool: 'select' })
          else if (k === 'h') this.setState({ tool: 'hand' })
          else if (k === 't') this.setState({ tool: 'text' })
          else if (k === 'p') this.setState({ tool: 'pen' })
          else if ((k === 'delete' || k === 'backspace') && sel.length) remove(sel)
        },
        // The wheel is heard in mounted().
        wheel: none,
        cursor: tool === 'hand' ? 'grab' : tool === 'text' ? 'text' : tool === 'pen' ? 'crosshair' : 'default',
        bgPos: px(s.pan[0]) + ' ' + px(s.pan[1]), panX: px(s.pan[0]), panY: px(s.pan[1]), zoom: String(z), unzoom: String(r1(100 / z) / 100),
        items: boardItems,
        loops: parts, drawing: !!s.draw, drawD: s.draw ? lineOf(s.draw) : '', drawInk: INK_OF[s.ink] || '$t1',
        hasOut: !!s.holding && !!level, outBg: s.out ? '$pick' : '$raised', outEdge: s.out ? '$t1' : '$frame', outInk: s.out ? '$t1' : '$t3',
        hasBox: !!box, boxX: px(box ? box.x : 0), boxY: px(box ? box.y : 0), boxW: px(box ? box.w : 0), boxH: px(box ? box.h : 0), boxEdge: r1(1 / z) + 'px',
        hasGrip: !!grip, gripX: px(grip ? posOf(grip)[0] - 6 : 0), gripY: px(grip ? posOf(grip)[1] - 6 : 0), gripW: px(grip ? grip.w + 12 : 0), gripH: px(grip ? grip.h + 12 : 0), gripLabel: grip ? model + ' is changing ' + grip.name : '',
        hasPtr: !!ptr, ptrX: px(ptr ? ptr.x : 0), ptrY: px(ptr ? ptr.y : 0), ptrArrow: act !== 'edit', ptrPlus: act === 'make', ptrPen: act === 'edit', ptrTag: act !== 'edit',
        hasSaid: !!s.said, said: s.said,
        hasMenu: !!md, menuX: px(s.menu ? s.menu.x : 0), menuY: px(s.menu ? s.menu.y : 0), menuLabel: md ? 'What to do with ' + nameOf(md) : '', menuName: md ? nameOf(md) : '', menuNameCls: md && !isNote(md) ? 'mono cut' : 'cut', menuKind: !md ? '' : isNote(md) ? 'Note' : md.folder ? 'Folder' : kindWord(md.path), menuOpts,
        tools: TOOLS.map((t) => ({ k: t[1], label: t[2] + ' (' + t[1] + ')', d: t[3], on: tool === t[0], fg: tool === t[0] ? '$t1' : '$t3', bg: tool === t[0] ? '$pick' : 'transparent', pick: () => this.setState({ tool: t[0] }) })),
        inks: INKS.map((k) => ({ label: k[1], bg: INK_OF[k[0]], on: s.ink === k[0], ring: s.ink === k[0] ? '0 0 0 2px $raised, 0 0 0 3.5px $t2' : 'none', pick: () => this.setState({ ink: k[0], tool: 'pen' }) })),
        inkOp: tool === 'pen' ? '1' : '.45',
        zoomWord: s.zoom + '%', zoomIn: () => zoomTo(s.zoom + 25, [400, 300]), zoomOut: () => zoomTo(s.zoom - 25, [400, 300]), fit: () => this.setState({ zoom: 100, pan: [0, 0] }),
        // The line over the box: the agent at work, from its real turn. One that waits for his go-ahead says so, with
        // what it asks for; the go-ahead is given in the conversation ("Terminal").
        hasWork: work || !!ask, word: ask ? 'Asks' : c.word || 'Thinking…', step: ask ? ask.command || askWords(ask).what : c.step, prevWord: work ? lv.wasWord : '', prevStep: work ? lv.wasStep : '',
        ...liveCls(lv), clock: work && c.workingSince ? ran(Date.now() - c.workingSince) : '',
        turns, hasChips: chips.length > 0, chips,
        askHint: chips.length ? 'Say what to do with it…' : 'Message to ' + model + '…',
        draft: s.draft, typeDraft: (e) => this.setState({ draft: String(e.target.value) }),
        draftKey: (e) => boxKey(e, s.draft, (text) => this.setState({ draft: text }), send),
        draftH: Math.min(6, lines) * 21 + 12 + 'px', draftFlow: lines > 6 ? 'auto' : 'hidden',
        addFile: async () => this.addFiles(await pickFiles()), canSend, send,
        // The plus: the menu of the Terminal's box (plus.ts), without connecting a conversation and without the
        // commands, which are the Terminal's. A skill he picks stands before what he wrote.
        plusOpen: s.pop === 'plus' ? 'true' : 'false', plusIsOpen: s.pop === 'plus', togglePlus: () => this.setState({ pop: s.pop === 'plus' ? '' : 'plus', menu: null }),
        plusRows: plusRows({
          files: async () => { this.setState({ pop: '' }); this.addFiles(await pickFiles()) },
          folder: async () => { this.setState({ pop: '' }); const got = await pickFolder(); if (got.left) say(leftWords(got.left)); this.addFiles(got.files) },
          skills: () => this.setState({ pop: 'skills' }),
          model: () => this.setState({ pop: 'model' }),
          mode: () => this.setState({ pop: 'mode' }),
        }, { model, effort: c.effort || '', mode: c.mode }, 'Skills'),
        skillsOpen: s.pop === 'skills', skillParts: s.pop === 'skills' ? skillParts(n.skills, '/', (words) => this.setState({ pop: '', draft: words + s.draft })) : [],
        modelIsOpen: s.pop === 'model', acct: c.account, effort: c.effort,
        pickModel: (m, a) => { this.setState({ pop: '' }); if (typeof m === 'string') actions.change(id, { model: m, account: typeof a === 'string' ? a : '' }).catch(failed) },
        setEffort: (e) => { if (typeof e === 'string') actions.change(id, { effort: e }).catch(failed) },
        modeIsOpen: s.pop === 'mode',
        modes: MODES.map((m) => ({ name: m[0], what: m[1], fg: m[0] === 'Bypass permissions' ? '#f27f7f' : '$t1', on: c.mode === m[0] ? 'true' : 'false', picked: c.mode === m[0], set: () => { this.setState({ pop: '' }); actions.change(id, { mode: m[0] }).catch(failed) } })),
        hasFile: !!vd, fileName: vd ? vd.name : '', fileSize: '', fileFrom: vd ? from + ' in ' + c.title : '', fileLook: '',
        fileSrc: !vd ? '' : viewed ? urlOf(viewed) : fileUrl(id, vd.path), fileWhere: vd ? 'conv:' + id + ':' + vd.path : '', closeFile: () => this.setState({ view: '' }),
      }
    }
  }
