// @ts-nocheck
// One conversation with one agent, for real. The picture is the canvas's T3Term; what it shows comes from the node:
// his messages, the agent's steps and answers as they arrive, a wish for his go-ahead, what he queued.
// How a conversation reads (his message with its turn, a turn's messages and steps, a problem, the plain terminal)
// is in conversation.ts, which the task screen uses too; here is which hole of this picture gets which value.
// The slash list holds only the commands that work here. Its studio: "Studio" at the top makes it with one button,
// or says what is in it, opens it and, behind the three points, deletes it after a question (the node keeps it).
import { clock, faceOf, longWhen, shortWhen, subName, whoOf, withStores, wordOf } from './base'
import { MODES, askWords, base, blocksOf, boxKey, byDay, changedIn, factsOf, firstSight, givenIn, haltSeen, isBusy, isHalted, lastTurnOf, linesOf, liveCls, liveOf, mayGoOn, msgsOf, noLive, nowOf, planRow, problemOf, queuedText, rawOf, shownMsgs, stepRow, waitingAsk, writtenIn } from './conversation'
import { fileUrl, keep, kindOf, leftWords, pasted, pickFiles, pickFolder, sizeWord, takeHanded } from './files'
import { plusRows } from './plus'
import { pressed } from './keys'
import { hub } from './hub'
import { go, say } from './nav'
import { actions, node } from './node'
import { circleOf } from './Rail.dc'
import { whatOf } from './slash'
import { notesOn } from './studios'
import { groupOf, hrefOf, inLabelOf, markOf } from './tasks'

const CMDS = [['/clear', 'New conversation here; this one stays in Terminal'], ['/model', 'Change the model'], ['/effort', 'Change the effort'], ['/mode', 'Change what it may do without asking'], ['/folder', 'Choose the folder it works in'],
  ['/stop', 'Stop it now'], ['/continue', 'Go on where it stopped'], ['/connect', 'Let it read another conversation'], ['/pin', 'Pin it to the left side'], ['/rename', 'Rename this conversation: /rename and the new name'], ['/skill', 'Use one of your skills'], ['/usage', 'How much of your subscriptions is used'], ['/export', 'Save the conversation as a file']]
const slug = (name) => String(name).toLowerCase().replace(/ /g, '-')
const FOLDER_SIGN = 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'
const fileSign = (name) => (kindOf(name) === 'image' ? 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4' : /\.(csv|tsv)$/.test(name) ? 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14' : 'M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5')

export default (DCLogic) =>
  class RealTerm extends withStores(DCLogic) {
    mounted() {
      const id = this.props.conv
      actions.open(id)
      actions.folders().then((found) => this.setState({ folders: found.folders })).catch(() => {})
      const handed = takeHanded(id)
      if (handed) { this.setState({ draft: handed.draft }); this.addFiles(handed.files) }
      this.stick = true
      this.onKey = (e) => {
        const c = node.getState().conversations.find((x) => x.id === id)
        const s = this.state || {}
        if (!c || s.file || s.chg || e.defaultPrevented) return
        if (pressed(e, 'k_stop') && isBusy(c) && !s.pop) { e.preventDefault(); actions.stop(id).catch((x) => say(x && x.message ? x.message : 'It did not work')) }
      }
      window.addEventListener('keydown', this.onKey)
      setTimeout(() => {
        const flow = document.querySelector('main > .scroll')
        if (flow) {
          this.onScroll = () => { this.stick = flow.scrollHeight - flow.scrollTop - flow.clientHeight < 90 }
          flow.addEventListener('scroll', this.onScroll)
          flow.scrollTop = flow.scrollHeight
        }
        const box = document.querySelector('main textarea')
        if (box) box.focus()
      }, 0)
    }

    unmounted() {
      window.removeEventListener('keydown', this.onKey)
      const flow = document.querySelector('main > .scroll')
      if (flow && this.onScroll) flow.removeEventListener('scroll', this.onScroll)
    }

    /** What he writes here and does not send stays with this conversation: the words and the files given along. */
    unsentAt() {
      return [['conv:' + this.props.conv, ['draft', 'files']]]
    }

    updated() {
      // While he reads the end, the end stays in sight as the answer grows.
      const flow = document.querySelector('main > .scroll')
      if (flow && this.stick) flow.scrollTop = flow.scrollHeight
    }

    async addFiles(list) {
      const id = this.props.conv
      for (const file of list) {
        try {
          const kept = await keep(id, file)
          // Given to the conversation: it stands beside what he writes, also when he has gone elsewhere meanwhile.
          this.addToUnsent(0, 'files', kept)
          this.setState({ drag: false })
        } catch (e) { say(e.message) }
      }
    }

    renderVals() {
      const pr = this.props || {}
      const n = node.getState()
      const id = pr.conv
      const c = n.conversations.find((x) => x.id === id)
      const s = { view: 'chat', pop: '', open: [], draft: '', files: [], noSlash: false, slashAll: false, file: null, chg: null, drag: false, folders: [], studioMenu: false, delStudio: false, ...(this.state || {}) }
      if (!c) return { turns: [], views: [], convList: [], kept: [], modes: [], links: [], atts: [], others: [], slashParts: [], pickParts: [], raw: [], days: [], isChat: true }
      const items = n.items[id] || []
      const model = whoOf(c)
      const work = c.state === 'working'
      const asks = c.state === 'approve'
      const halted = isHalted(c)
      haltSeen(this.halts || (this.halts = {}), id, halted)
      const sub = n.subscriptions.find((x) => x.id === c.account)
      // He is looking at it: an answer that arrives is seen at once.
      if (firstSight(this.sights || (this.sights = {}), c)) actions.seen(id)

      const openFile = (name, path, size, from) => () => this.setState({ file: { name, path, size: size || '', from: from || '' }, pop: '' })
      // A folder that went with a message (picked on the Studio) is no file to read: it opens the Studio on it.
      const lies = n.studios.find((x) => x.conversation === id)
      const isFolder = (path) => !!lies && lies.things.some((t) => t.folder && t.path === path)
      const openIt = (path, from) => (isFolder(path) ? () => go('studio', id, path) : openFile(base(path), path, '', from))
      const att = (path) => ({ name: base(path), d: isFolder(path) ? FOLDER_SIGN : fileSign(path), label: isFolder(path) ? 'Open ' + base(path) + ' on the Studio' : 'Open ' + base(path), open: openIt(path, 'You') })
      // What it changed opens on a screen of its own, never inside the conversation: a whole turn (part -1) or what one
      // message of it did, with the file he clicked opened.
      const see = (turn, part, pick) => () => this.setState({ chg: { turn, part, pick }, pop: '' })

      const lastTurn = lastTurnOf(items)
      const until = c.limitUntil ? new Date(c.limitUntil).toTimeString().slice(0, 5) : ''
      // What a used-up subscription means is said in the conversation here, under the turn it stopped.
      const usedUpLine = 'Its subscription is used up.' + (until ? ' Back at ' + until + '; it goes on by itself then.' : '') + ' To go on now, choose another model beside the box: it goes on with that one.'
      const turns = blocksOf(items).map((b) => {
        const t = b.turn
        const f = factsOf(b, lastTurn, c.state === 'limit')
        const key = f.key
        const src = t ? t.steps : []
        const steps = src.map((x) => ({ ...stepRow(x), toggle: see(key, -1, x.file || x.text) }))
        const carried = b.me ? b.me.reads || [] : []
        const hasText = !!(b.me && b.me.text)
        const shotStep = f.done ? src.find((x) => x.face === 'write' && x.file && kindOf(x.file) === 'image') : null
        const problem = problemOf(t, f, usedUpLine)
        // A picture an answer shows and a file it links to are read from this conversation and open in the viewer.
        const shows = { url: (path) => fileUrl(id, path), open: (path) => openFile(base(path), path, '', model)() }
        const msgs = shownMsgs(!t ? [] : msgsOf(t, { key, running: f.running, stopped: f.stopped, steps, open: s.open, gap: f.stopped ? '0' : '12px', who: t.model || model, files: shows, see: (i) => see(key, i, ''),
          flip: (k, on) => this.setState({ open: on ? s.open.filter((x) => x !== k) : s.open.concat(k) }) }), problem)
        return {
          said: b.me ? b.me.text : '', saidShow: b.me ? 'block' : 'none', hasSaid: hasText, cls: 'msgin', gap: '0',
          hasPics: f.shots.length > 0, picGap: hasText ? '8px' : '0', pics: f.shots.map((p) => ({ src: fileUrl(id, p), label: 'Open ' + base(p), open: openFile(base(p), p, '', 'You') })),
          hasReads: carried.length > 0, readGap: hasText || f.shots.length ? '8px' : '0', reads: carried.map((r) => ({ title: r.title, model: r.model })),
          hasAtts: f.plain.length > 0, attGap: hasText || f.shots.length || carried.length ? '8px' : '0', atts: f.plain.map(att),
          answered: msgs.some((m) => m.answered), stopped: f.stopped, stopWord: f.usedUp ? 'Used up' : t && t.state === 'failed' ? 'It did not finish' : 'Stopped',
          model: t ? t.model || model : model, msgs,
          files: f.files, plus: f.plus, minus: f.minus,
          hasEdits: f.done && f.changed.length > 0, edits: [], editsOpen: 'false', editsIsOpen: false, editsTurn: 'rotate(0deg)', editsLabel: 'View what changed',
          toggleEdits: see(key, -1, ''),
          hasShot: !!shotStep, shot: shotStep ? base(shotStep.file) : '', shotLabel: shotStep ? 'Open ' + base(shotStep.file) : '', openShot: shotStep ? openFile(base(shotStep.file), shotStep.file, '', model) : () => {},
          plainSaid: t ? t.text : '', plainProblem: problem,
        }
      })
      turns.forEach((t, i) => { const p = turns[i - 1]; t.gap = !p ? '0' : p.answered ? '0' : p.stopped ? '26px' : '10px' })

      // what it does this moment: the old step leaves upward, the new one comes from below
      if (work) this.live = liveOf(this.live, c)
      const lv = this.live || noLive
      const at = nowOf(work ? lastTurn : undefined)
      const seen = s.chg ? items.find((x) => x.kind === 'turn' && x.id === s.chg.turn) : null
      const chg = !seen ? null : { pick: s.chg.pick, files: changedIn(seen, s.chg.part, c.folder) }

      // The files of this conversation, the newest first: what he gave the agent and what the agent wrote. They lie
      // on this computer, in the folder the agent works in.
      let days = []
      if (s.view === 'files') {
        const me = hub.getState().me
        const myName = (me && me.name) || (n.settings.me || {}).name || 'You'
        const mine = { name: myName, ...circleOf(me ? me.id : '', myName, true) }
        const given = givenIn(items).map((g) => (
          { at: g.at, row: { ...mine, byAgent: false, byPerson: true, who: myName, name: base(g.path), at: clock(g.at), label: base(g.path) + ', from you, ' + longWhen(g.at), open: openIt(g.path, 'You') } }))
        const made = writtenIn(items, model).map((w) => (
          { at: w.at, row: { byAgent: true, byPerson: false, bg: 'none', fg: 'inherit', mark: '', who: w.who, name: base(w.path), at: clock(w.at), label: base(w.path) + ', from ' + w.who + ', ' + longWhen(w.at), open: openFile(base(w.path), w.path, '', w.who) } }))
        days = byDay(given.concat(made))
      }

      // the wish for his go-ahead
      const ask = waitingAsk(items)
      const asked = askWords(ask)

      // the plain terminal prints everything: under an Edit line stands its change
      const raw = s.view !== 'raw' ? [] : rawOf(items, c.state === 'limit' ? usedUpLine : '')

      const failed = (e) => say(e && e.message ? e.message : 'It did not work')
      // His other conversations with an agent: the ones this one may read. Connecting asks once, unless he said not to ask.
      const readable = n.conversations.filter((x) => x.id !== id && x.tool !== 'shell')
      const links = (c.reads || []).filter((r) => readable.some((x) => x.id === r))
      // One he connected stands in the box until his next message carries it; from then on it stands on that message.
      const fresh = links.filter((r) => !(c.readsTold || []).includes(r))
      const never = n.settings.readAsk === false
      const noAsk = s.noAsk !== undefined ? s.noAsk : never
      const setReads = (next) => actions.change(id, { reads: next }).catch(failed)
      const connectTo = (other) => {
        if (links.includes(other)) return
        if (links.length >= 10) { say('A conversation reads up to ten others'); return }
        if (never) setReads(links.concat(other))
        else this.setState({ want: other, drop: '', noAsk: undefined })
      }
      const want = s.want ? readable.find((x) => x.id === s.want) : null
      // Disconnecting asks the same way; the same "Don't ask again" holds for both.
      const drop = !want && s.drop ? readable.find((x) => x.id === s.drop && links.includes(x.id)) : null
      const card = want || drop
      const linkRow = (r, ask) => {
        const x = readable.find((k) => k.id === r)
        const off = () => { if (ask && !never) this.setState({ pop: '', want: '', drop: r, noAsk: undefined }); else setReads(links.filter((k) => k !== r)) }
        return { title: x.title, model: whoOf(x), offLabel: 'Disconnect ' + x.title, off }
      }
      const planNow = (work || asks) && lastTurn ? lastTurn.plan || [] : []

      // His skills: a message that begins with one's name after a slash (or with /skill and the name) takes it along;
      // the node gives the agent its text. What follows the name is what he wants done with it.
      const skills = [...n.skills].sort((a, b) => a.name.localeCompare(b.name)).map((k) => ['/' + k.name, whatOf(k.text), !!k.locked])
      // the commands of this screen; one that takes a choice shows its choices once the box holds it and a space
      const subs = n.subscriptions.filter((x) => x.models.some((m) => m.on))
      const twice = (name) => subs.filter((a) => a.models.some((m) => m.on && m.name === name)).length > 1
      const opt = (name, arg, on, run, who, tip) => ({ name, arg, on: !!on, run: run || null, face: who || '', tip: tip || 'false' })
      const part = (name, rows, mark, note) => ({ name, mark: mark || '', note: note || '', rows })
      const used = [...new Set(n.conversations.map((x) => x.folder).concat(s.folders))].filter(Boolean)
      const sets = {
        '/model': subs.map((a) => part(a.plan || a.maker, a.models.filter((m) => m.on).map((m) => opt(m.name, slug(m.name) + (twice(m.name) ? ' "' + (a.name || a.plan || a.maker) + '"' : ''), m.name === c.model && a.id === c.account, () => actions.change(id, { model: m.name, account: a.id }), m.name)), a.name, a.used >= 100 ? 'Used up' : '')),
        '/effort': [part('Effort', ['Low', 'Medium', 'High', 'Max'].map((e) => opt(e, slug(e), e === c.effort, () => actions.change(id, { effort: e }))))],
        '/mode': [part('What it may do without asking', MODES.map((m) => opt(m[0], slug(m[0]), m[0] === c.mode, () => actions.change(id, { mode: m[0] }))))],
        '/folder': [part('Folders', used.map((f) => opt(f, f, f === c.folder, () => actions.change(id, { folder: f }))))],
        '/connect': [part('Your other conversations', readable.map((x) => opt(x.title, '"' + x.title + '"', links.includes(x.id), () => connectTo(x.id), whoOf(x), 'true')))],
        '/skill': [part('Skills', skills.map((k) => opt(k[0].slice(1), k[0].slice(1), false, null)))],
      }
      const isSlash = /^\/[a-z-]*$/.test(s.draft)
      // A press on a row takes the cursor out of the box: it is put back behind what the row wrote, so he goes on writing.
      const toBox = () => setTimeout(() => { const box = document.querySelector('main textarea'); if (box) { box.focus(); box.setSelectionRange(box.value.length, box.value.length) } }, 0)
      // From the plus the list also opens beside what he already wrote. Then it holds his skills alone: a skill takes
      // his words with it, a command stands alone.
      const fromPlus = !!s.slashAll && !isSlash
      const rowOf = (k) => ({ name: k[0], note: k[1], locked: !!k[2], pick: () => { this.setState({ draft: k[0] + ' ' + (fromPlus ? s.draft : ''), noSlash: false, slashAll: false }); toBox() } })
      // A skill's name can be long: its part gives the names more room than the commands have.
      const slashParts = [['Commands', fromPlus ? [] : CMDS, '132px'], ['Your skills', skills.filter((k) => !k[2]), '280px'], ['Comes with Branchy', skills.filter((k) => k[2]), '280px']].map((g) => ({ name: g[0], nameW: g[2], rows: g[1].filter((k) => !isSlash || k[0].startsWith(s.draft)).map(rowOf) })).filter((g) => g.rows.length).map((g, i) => ({ ...g, gap: i ? '6px' : '0' }))
      const slashOpen = (isSlash || fromPlus) && !s.noSlash && !s.pop && slashParts.length > 0
      const cmdM = s.draft.match(/^(\/[a-z-]+) ([\s\S]*)$/)
      const cmd = cmdM && sets[cmdM[1]] ? cmdM[1] : ''
      const arg = cmd ? cmdM[2].trim().toLowerCase() : ''
      const choices = cmd ? sets[cmd] : []
      // after a skill's name he goes on writing: the command is whole once its first word is one of his skills
      const argKey = cmd === '/skill' ? arg.split(/\s/)[0] : arg
      let whole = !arg ? null : choices.reduce((got, g) => got || g.rows.find((r) => r.arg.toLowerCase() === argKey) || null, null)
      const exact = !!whole
      // a folder may also be written out: any path that starts at his home or at the root
      if (!whole && cmd === '/folder' && /^(~|\/)[^\s]*$/.test(cmdM[2].trim())) { const f = cmdM[2].trim(); whole = opt(f, f, false, () => actions.change(id, { folder: f })) }
      const half = !!cmd && !whole
      const hit = (r) => !arg || r.arg.toLowerCase().includes(arg) || r.name.toLowerCase().includes(arg)
      const pickParts = !cmd || exact ? [] : choices.map((g) => ({ ...g, rows: g.rows.filter(hit) })).filter((g) => g.rows.length).map((g, i) => ({
        name: g.name, hasMark: !!g.mark, mark: g.mark, note: g.note, gap: i ? '6px' : '0',
        rows: g.rows.map((r) => ({ name: r.name, write: cmd === '/folder' ? '' : cmd + ' ' + r.arg, hasFace: !!r.face, face: r.face, tip: r.tip, on: r.on ? 'true' : 'false', picked: r.on, fg: r.name === 'Bypass permissions' ? '#f27f7f' : r.on ? '$t1' : '$t2', pick: () => { this.setState({ draft: cmd + ' ' + r.arg + (cmd === '/skill' ? ' ' : ''), noSlash: false }); toBox() } })),
      }))
      const pickOpen = !!cmd && !exact && !s.noSlash && !s.pop && pickParts.length > 0
      const typed = (s.draft.trim().length > 0 || s.files.length > 0) && !half

      const exportIt = () => {
        const text = ['# ' + c.title, ''].concat(turns.reduce((a, t) => a.concat(t.saidShow === 'block' ? ['**You:** ' + t.said, ''] : [], t.plainSaid ? [t.plainSaid, ''] : [], t.plainProblem ? ['_' + t.plainProblem + '_', ''] : []), [])).join('\n')
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([text], { type: 'text/markdown' }))
        a.download = c.title.replace(/[^\w .-]+/g, ' ').trim().slice(0, 60) + '.md'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 4000)
        say('Saved to your downloads')
      }
      // one of the commands without a choice, written whole
      const direct = () => {
        const m = s.draft.trim().match(/^(\/[a-z-]+)(?:\s+([\s\S]+))?$/)
        if (!m) return null
        const rest = (m[2] || '').trim()
        const all = {
          '/clear': async () => { const made = await actions.create({ model: c.model, account: c.account, effort: c.effort, mode: c.mode, folder: c.folder }); go('conversation', made.id) },
          '/stop': () => actions.stop(id), '/continue': () => actions.goOn(id), '/pin': () => actions.change(id, { pinned: true }),
          '/rename': () => (rest ? actions.change(id, { title: rest }) : Promise.reject(new Error('Write the new name after /rename'))),
          '/usage': () => go('market'), '/export': exportIt,
        }
        return all[m[1]] || null
      }
      const send = (queue) => {
        if (!typed) return
        const text = s.draft.trim()
        const run = whole && whole.run ? whole.run : cmd ? null : direct()
        if (run) {
          this.setState({ draft: '', noSlash: false })
          Promise.resolve().then(run).catch(failed)
          return
        }
        this.stick = true
        this.setState({ draft: '', files: [], noSlash: false })
        actions.send(id, text, s.files.map((f) => f.path), !!queue).catch((e) => { failed(e); this.setState({ draft: text, files: s.files }) })
      }
      const lines = linesOf(s.draft, 96)
      const pinnedCount = n.conversations.filter((x) => x.pinned).length
      const pinFull = !c.pinned && pinnedCount >= 20
      const toggle = (name) => () => this.setState({ pop: s.pop === name ? '' : name, studioMenu: false, slashAll: false })
      // Its studio: one or none. What lies on it is the node's to say; it is asked again whenever he opens the pop-up.
      const studio = n.studios.find((x) => x.conversation === id)
      const notesThere = studio ? notesOn(studio).length : 0
      const file = s.file
      return {
        railCur: id, railPins: '', title: c.title, model, acct: c.account, effort: c.effort, runModel: lastTurn && lastTurn.model ? lastTurn.model : model, face: faceOf(c),
        convOpen: s.pop === 'conv' ? 'true' : 'false', convIsOpen: s.pop === 'conv', toggleConv: toggle('conv'), convLabel: 'Switch conversation. You are in ' + c.title + ' with ' + model,
        convList: n.conversations.map((x) => { const here = x.id === id; const word = wordOf(x); return { title: x.title, model: whoOf(x), face: faceOf(x), inGroup: !!groupOf(x), mark: markOf(x), inLabel: inLabelOf(x), hasWord: here ? asks : !!word, word: here ? 'Approve' : word, href: hrefOf(x), here, on: here ? 'true' : 'false', fg: here ? '$t1' : '$t2' } }),
        pinned: c.pinned ? 'true' : 'false', pinFg: c.pinned ? '$t2' : '$t4', pinFill: c.pinned ? 'currentColor' : 'none', pinTip: c.pinned ? 'Unpin' : pinFull ? '20 of 20 pinned' : 'Pin',
        pinLabel: c.pinned ? 'Take ' + c.title + ' off the left side' : pinFull ? 'Twenty conversations are pinned already' : 'Pin ' + c.title + ' to the left side',
        togglePin: () => { if (!pinFull) actions.change(id, { pinned: !c.pinned }) },
        isAsk: asks && !!ask, isDone: !!lastTurn && lastTurn.state === 'done' && (c.state === 'rest' || c.state === 'replied'), isStopped: halted, stopWord: c.state === 'limit' ? 'Used up' + (until ? ' · back ' + until : '') : c.state === 'failed' ? 'It did not finish' : 'Stopped', isWork: work,
        isChat: s.view === 'chat', isRaw: s.view === 'raw', isFiles: s.view === 'files', days,
        // Branchy was closed under it: nothing goes on by itself, he says whether it does.
        cutOpen: !!c.cut && c.state === 'stopped', cutWho: model, cutLine: c.cut === 'wait' ? 'Its subscription is back' : 'Interrupted while it worked', cutLabel: c.cut === 'wait' ? 'The subscription of ' + model + ' is back' : model + ' was interrupted while it worked',
        cutStop: () => actions.change(id, { cut: '' }).catch((e) => say(e.message)), cutGo: () => actions.goOn(id).catch((e) => say(e.message)),
        views: [['chat', 'Chat'], ['raw', 'Terminal'], ['files', 'Files']].map((v) => ({ name: v[1], on: s.view === v[0] ? 'true' : 'false', set: () => this.setState({ view: v[0] }) })),
        turns,
        word: c.word || 'Thinking…', step: c.step, stepPlus: at.plus, stepMinus: at.minus, stepEdit: at.edit, stepPlain: !at.edit, wasWord: lv.wasWord, wasStep: lv.wasStep,
        ...liveCls(lv),
        liveOpen: 'false', liveIsOpen: false, liveTurn: 'rotate(0deg)', liveLabel: 'View the change in ' + c.step, liveDiff: [],
        toggleLive: at.edit ? see(lastTurn.id, -1, at.pick) : () => {},
        askCmd: ask ? ask.command : '', askWhere: 'in ' + c.folder,
        askWhat: asked.what, alwaysWord: asked.always, denyWord: asked.deny,
        allow: () => { if (ask) actions.answer(id, ask.id, true).catch(failed) }, allowAlways: () => { if (ask) actions.answer(id, ask.id, true, true).catch(failed) }, deny: () => { if (ask) actions.answer(id, ask.id, false).catch(failed) },
        raw,
        kept: c.queue.map((q) => ({ text: queuedText(q), drop: () => actions.takeQueued(id, q.id, false), now: () => actions.takeQueued(id, q.id, true) })),
        // An @ that begins a word opens the list of his other conversations; writing on closes it.
        draft: s.draft, typeDraft: (e) => { const v = String(e.target.value); this.setState({ draft: v, noSlash: false, slashAll: false, ...(/(^|\s)@$/.test(v) ? { pop: 'at' } : s.pop === 'at' ? { pop: '' } : {}) }) },
        boxKey: (e) => boxKey(e, s.draft, (text) => this.setState({ draft: text }), send),
        boxH: Math.min(6, lines) * 21 + 13 + 'px', boxFlow: lines > 6 ? 'auto' : 'hidden',
        sayLabel: 'Message to ' + model, sayHint: work ? 'Write to ' + model + ' while it works…' : items.length ? 'Reply to ' + model + '…' : 'Write to ' + model + '. It works in ' + c.folder,
        typed, canStop: work || asks, stop: () => actions.stop(id).catch(failed),
        // Continue stands where Stop stood: a second press on Stop that lands just as it has stopped must not start it again.
        canGo: halted && !(c.cut && c.state === 'stopped'), goOn: () => { if (mayGoOn(this.halts || {}, id)) actions.goOn(id).catch(failed) },
        canKeep: work && typed && !cmd && !s.draft.trim().startsWith('/'), keep: () => send(true),
        send: () => send(),
        addFile: async () => this.addFiles(await pickFiles()), hasChips: fresh.length > 0 || s.files.length > 0, fresh: fresh.map((r) => linkRow(r, false)),
        hasPlan: planNow.length > 0, plan: planNow.map(planRow),
        atts: s.files.map((f) => ({ name: f.name, d: fileSign(f.name), label: 'Open ' + f.name, open: openFile(f.name, f.path, sizeWord(f.size), 'You'), offLabel: 'Take ' + f.name + ' out', off: () => this.setState({ files: s.files.filter((x) => x.path !== f.path) }) })),
        dragging: !!s.drag,
        dragOver: (e) => { if (e && e.preventDefault) e.preventDefault(); if (!s.drag && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) this.setState({ drag: true }) },
        dragLeave: (e) => { const to = e && e.relatedTarget; const el = e && e.currentTarget; if (!to || !el || !el.contains || !el.contains(to)) this.setState({ drag: false }) },
        // Ctrl+V with a picture or a file copied: it is given to the conversation like a dropped one.
        pasteFile: (e) => { const list = pasted(e); if (list.length) this.addFiles(list) },
        dropFile: (e) => { if (e && e.preventDefault) e.preventDefault(); this.setState({ drag: false }); if (e.dataTransfer && e.dataTransfer.files.length) this.addFiles([...e.dataTransfer.files]) },
        atOpen: s.pop === 'at' ? 'true' : 'false', atIsOpen: s.pop === 'at', toggleAt: toggle('at'),
        others: readable.map((x) => {
          const linked = links.includes(x.id)
          return { title: x.title, model: whoOf(x), note: linked ? 'Connected' : '', on: linked ? 'true' : 'false', pick: () => { this.setState(linked ? { pop: '' } : { pop: '', draft: s.draft.replace(/@$/, '') }); if (!linked) connectTo(x.id) } }
        }),
        wantOpen: !!card, wantModel: card ? whoOf(card) : model, wantTitle: card ? card.title : '',
        wantLabel: drop ? 'Disconnect a conversation' : 'Connect a conversation', wantVerb: drop ? 'Stop' : 'Let', wantWord: drop ? 'reading' : 'read',
        wantNote: drop ? 'It no longer gets what is said there.' : 'It reads that conversation and its Studio. It cannot write there.', wantDo: drop ? 'Disconnect' : 'Connect',
        noAsk: noAsk ? 'true' : 'false', toggleNoAsk: () => this.setState({ noAsk: !noAsk }), noAskLine: noAsk ? '$t1' : '$strong', noAskBg: noAsk ? '$t1' : 'none', noAskTick: noAsk ? '$ground' : 'none',
        wantNo: () => this.setState({ want: '', drop: '', noAsk: undefined }),
        // "Don't ask again" holds for every conversation; Settings has the switch that brings the question back.
        wantYes: () => {
          if (noAsk !== never) actions.settings({ readAsk: !noAsk })
          this.setState({ want: '', drop: '', noAsk: undefined })
          if (drop) setReads(links.filter((k) => k !== drop.id))
          else if (want && !links.includes(want.id)) setReads(links.concat(want.id))
        },
        hasLinks: links.length > 0, readsCount: String(links.length), readsLabel: 'Reads ' + links.length + (links.length === 1 ? ' conversation' : ' conversations') + '. Show them',
        readsOpen: s.pop === 'reads' ? 'true' : 'false', readsCls: s.pop === 'reads' ? 'rdl on' : 'rdl', toggleReads: toggle('reads'),
        links: links.map((r) => linkRow(r, true)),
        // The list is wider while a skill stands in it: a skill's name is longer than a command's.
        slashOpen, slashParts, slashW: slashParts.some((g) => g.nameW !== '132px') ? '620px' : '480px', pickOpen, pickParts, pickLabel: 'Choices of ' + cmd,
        // The plus: one menu for what goes with a message and how it is answered (plus.ts). A row with an arrow opens
        // the list this box has for it; "Skills and commands" opens the list of the slash.
        plusOpen: s.pop === 'plus' ? 'true' : 'false', plusIsOpen: s.pop === 'plus', togglePlus: toggle('plus'),
        plusRows: plusRows({
          files: async () => { this.setState({ pop: '' }); this.addFiles(await pickFiles()) },
          folder: async () => { this.setState({ pop: '' }); const got = await pickFolder(); if (got.left) say(leftWords(got.left)); this.addFiles(got.files) },
          connect: () => this.setState({ pop: 'at' }),
          skills: () => { if (s.draft.trim() && !isSlash) this.setState({ pop: '', slashAll: true, noSlash: false }); else { this.setState({ pop: '', draft: isSlash ? s.draft : '/', noSlash: false }); toBox() } },
          model: () => this.setState({ pop: 'box' }),
          mode: () => this.setState({ pop: 'mode' }),
        }, { model, effort: c.effort || '', mode: c.mode }),
        boxOpen: s.pop === 'box' ? 'true' : 'false', boxIsOpen: s.pop === 'box', toggleBox: toggle('box'),
        modeOpen: s.pop === 'mode' ? 'true' : 'false', modeIsOpen: s.pop === 'mode', toggleMode: toggle('mode'),
        studioOpen: s.pop === 'studio' ? 'true' : 'false', studioIsOpen: s.pop === 'studio',
        toggleStudio: () => { toggle('studio')(); if (s.pop !== 'studio' && studio) actions.lookStudio(id).catch(() => {}) },
        // The canvas's small drawing of what is in it shows three made-up things, so it is never shown. A studio is
        // the conversation's folder to look at: how many things lie in all its folders is not counted, so the line
        // says where it is and when it last changed.
        noStudio: !studio, hasStudio: !!studio, studioFull: false, studioW: studio ? '320px' : '264px',
        studioLine: !studio ? '' : (c.folder || '~') + ' · changed ' + shortWhen(studio.changedAt),
        makeStudio: () => { this.setState({ studioMenu: false }); actions.makeStudio(id).catch(failed) },
        studioMenuOpen: s.studioMenu ? 'true' : 'false', studioMenuIsOpen: !!s.studioMenu && !!studio, toggleStudioMenu: () => this.setState({ studioMenu: !s.studioMenu }),
        askDelStudio: () => this.setState({ studioMenu: false, delStudio: true }),
        // Deleting a studio takes away where things lay. The files themselves are the conversation's and stay; his notes are the studio's and go.
        delOpen: !!s.delStudio && !!studio, delTitle: 'Delete this studio?', hasDelText: !!studio,
        delText: ['The files stay in the folder.', !notesThere ? '' : notesThere === 1 ? 'Your note on it goes.' : 'Your ' + notesThere + ' notes on it go.'].filter(Boolean).join(' '),
        closeDel: () => this.setState({ delStudio: false }),
        doDel: () => { this.setState({ delStudio: false, studioMenu: false, pop: '' }); actions.deleteStudio(id).catch(failed) },
        anyOpen: !!s.pop || slashOpen || pickOpen, closeAll: () => this.setState({ pop: '', noSlash: true, slashAll: false, studioMenu: false }),
        pick: (m, a) => { this.setState({ pop: '' }); if (typeof m === 'string') actions.change(id, { model: m, account: typeof a === 'string' ? a : '' }).catch(failed) },
        setEffort: (e) => { if (typeof e === 'string') actions.change(id, { effort: e }) },
        mode: c.mode, modeFg: c.mode === 'Bypass permissions' ? '#f27f7f' : '$t3',
        modes: MODES.map((m) => ({ name: m[0], what: m[1], fg: m[0] === 'Bypass permissions' ? '#f27f7f' : '$t1', on: c.mode === m[0] ? 'true' : 'false', picked: c.mode === m[0], set: () => { this.setState({ pop: '' }); actions.change(id, { mode: m[0] }) } })),
        fileOpen: !!file, fileName: file ? file.name : '', fileSize: file ? file.size : '', fileLook: '', fileFrom: file ? file.from + ' in ' + c.title : '', fileText: '', fileMenu: 'false', fileSaved: 'false',
        fileSrc: file ? fileUrl(id, file.path) : '', fileWhere: file ? 'conv:' + id + ':' + file.path : '',
        closeFile: () => this.setState({ file: null }),
        chgOpen: !!chg, chgFiles: chg ? chg.files : [], chgPick: chg ? chg.pick : '', chgWhere: c.folder, closeChg: () => this.setState({ chg: null }),
        openChanged: (path) => openFile(base(path), path, '', model)(),
        subNameOf: subName(sub),
      }
    }
  }
