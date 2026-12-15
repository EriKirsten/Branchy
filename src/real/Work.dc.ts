// @ts-nocheck
// A task of a group with his own agents on it, for real. The picture is the canvas's T3Work. The task comes from the
// hub; the work is one conversation of the node per agent, each knowing the task it is the work on. Before the first
// message the task's "what it is about" stands where the conversation will be: that is the brief, and his first message
// starts the work. The hub is told only the outside of each (see tasks.ts).
// Built here: his agents on a task, each its own conversation (the hub lets one person put nine on a task): "+ Agent"
// adds one, a press on a card at the right opens that one, a card he is not reading says "Replied", and the line above
// the box shows every one that works. "Side by side" shows each of them as a narrow conversation with a box of its
// own, in columns he arranges by dragging a card. One agent of his can lead (set before the first message): he talks
// to it alone, it brings in other agents of his and gives them jobs (the node does that, Leads.cs), and they stand
// under it on a branch. The other people's agents on the task stand below his at the right, one part a person: a
// press on a person's head opens their one conversation with all their agents, to read (theirs.ts asks the hub, which
// asks their Branchy and passes on what passed.ts lets pass, keeping none of it); side by side each person is a
// column. Nothing there sends, stops or allows anything. Not built: the studio.
// How one conversation reads (his message with its turn, a turn's messages and steps, a problem, the plain terminal)
// is in conversation.ts, which the Terminal screen uses too; here are the task, the cards, the columns and the lead.
import { createElement } from 'react'
import { clock, faceOf, longWhen, subName, withStores } from './base'
import { KINDS, MODES, askWords, base, blocksOf, boxKey, byDay, changedIn, factsOf, firstSight, givenIn, haltSeen, isBusy, isHalted, lastTurnOf, linesOf, liveCls, liveOf, mayGoOn, msgsOf, noMsg, nowOf, planRow, problemOf, queuedText, rawOf, resumesOf, shownMsgs, stepRow, waitingAsk, withoutBlocks, writtenIn } from './conversation'
import { holdUnsent, unsent } from './drafts'
import { md } from './Markdown'
import { fileUrl, keep, pasted, pickFiles, sizeWord } from './files'
import { tileOf } from './groups'
import { startsWith } from './Home.dc'
import { hub } from './hub'
import { HubError, hubActions } from './hubClient'
import { pressed } from './keys'
import { offered } from './Models.dc'
import { go, notBuilt, say } from './nav'
import { actions, node } from './node'
import { blocksOfPassed } from './passed'
import { circleOf, dotOf } from './Rail.dc'
import { skillAt, skillParts } from './slash'
import { STAND_WORDS, agentsOf, allowedIn, deleteAgent, putNow, standOf, takeOff } from './tasks'
import { readTheirs, theirOf, theirs } from './theirs'

const noop = () => {}
const quiet = (e) => { if (e && e.stopPropagation) e.stopPropagation() }
const tickLook = (on) => ({ boxLine: on ? '$t1' : '$strong', boxBg: on ? '$t1' : 'none', boxTick: on ? '$ground' : 'none' })
const btn = (label, cls, run) => ({ label, cls, run })
const noCard = { show: false, cls: '', who: '', title: '', text: '', btns: [], hasTicks: false, ticks: [], hasInput: false, qText: '', typeQ: noop, hasAnswer: false, answer: noop }
const noLim = { show: false, cls: '', who: '', title: '', text: '', isHand: false, rows: [], hasAuto: false, autoS: 'false', ...tickLook(false), flipAuto: noop, btns: [] }
const noPart = { hasTick: false, autoS: 'false', ...tickLook(false), flipAuto: noop, onS: 'false', openLabel: '', open: noop, hasOwnEnd: false, endCls: 'ownbar', endOver: noop, endDrop: noop }
const noDrag = { canDrag: 'false', headCls: '', dragStart: noop, dragEnd: noop, over: noop, drop: noop, gap: false, gapAfter: false, op: '1' }
const noMenu = { hasMenu: false, menuOpen: false, menuS: 'false', menuLabel: '', toggleMenu: noop, openBig: noop, autoS: 'false', ...tickLook(false), flipAuto: noop, canSwitch: false, switchModel: noop, canMove: false, moveWord: '', moveD: '', move: noop, canTake: false, take: noop, del: noop }
const plainCol = { isCol: true, isNew: false, hasHead: false, bg: 'none', fg: 'inherit', mark: '', name: '', count: '', ml: '10px', pl: '0', line: '0', flex: '1 0 300px', minW: '300px', pd: '0', bw: '0', br: '0', branch: false, trunkW: '0', cards: [], hasEnd: false, endCls: 'gap', over: noop, drop: noop }
// How his agents stand side by side: each in a column of its own (another one opens to the right), or one under
// another (it opens below). He chooses it for a task over the button; without that, what he chose in Settings.
const WAYS = [['right', 'To the right', 'scr'], ['down', 'Down', 'scr dn']]
const wayOf = (set, task) => { const here = (set.sideWays || {})[task]; return here === 'down' || here === 'right' ? here : set.sideWay === 'down' ? 'down' : 'right' }
// How he arranged the columns of "Side by side" on a task, while Branchy is open: lists of his agents, one list a column.
const keptCols = new Map()
// How he looks at a task's work (the conversation, side by side, the terminal), while Branchy is open: another
// agent of his brought to the front is shown the same way.
const keptView = new Map()
// The agents of a lead he wants to ask it about with his next message, by the lead, while Branchy is open.
const keptAbout = new Map()
const noLive = { isLive: false, who: '', face: '', liveWord: '', liveStep: '', plus: '', minus: '', prevWord: '', prevStep: '', stepCls: 'stepa', goneCls: 'gonea', stepPlain: true, stepEdit: false, liveOpen: 'false', liveIsOpen: false, liveTurn: 'rotate(0deg)', liveLabel: '', liveDiff: [], toggleLive: noop, keep: quiet }
// A turn of another person's agent is read and nothing else: no file, no change to open, nothing to share.
const readTurn = { cls: 'wkin', hasPics: false, picGap: '2px', pics: [], hasFiles: false, files: [], filesPad: '2px 0', ansCls: '', took: '', count: '', open: 'false', isOpen: false, turn: 'rotate(0deg)', toggle: noop,
  edits: [], editsOpen: 'false', editsIsOpen: false, editsTurn: 'rotate(0deg)', editsLabel: '', toggleEdits: noop, hasNote: false, noteText: '', plus: '', minus: '',
  canShare: false, shareOpen: false, shareS: 'false', toggleShare: noop, shareD: '', shareWord: '', shareFg: '$t4', shareML: '0', places: [] }
// What the picture needs and this step does not have: empty, and a press says it is not built.
const rest = {
  headIsPerson: false, headBg: 'none', headFg: 'inherit', headMark: '',
  isWork: true, inChat: true, inSide: false, inTalk: false, inFiles: false,
  studioOpen: false, studioS: 'false', toggleStudio: () => notBuilt('Studio'), hasStudio: false, noStudio: true, studioLine: '', studioMore: false, studioMoreS: 'false', toggleStudioMore: noop, studioTiles: [],
  makeStudio: noop, askDelStudio: noop, delOpen: false, delLine: '', closeDel: noop, delYes: noop,
  addOpen: false, addS: 'false', toggleAdd: noop, addAgent: noop,
  hasMore: false, moreWord: '', moreLabel: '', moreS: 'false', toggleMore: noop, moreList: [],
  chips: [], canLead: false, leadOn: false, leadS: 'false', leadLabel: '', flipLead: noop, mayOpen: false, mayS: 'false', toggleMay: noop, mayCount: '0', mayGroups: [], newWays: [],
  sideCols: [], talk: [], talkDraft: '', typeTalk: noop, keyTalk: noop, talkH: '42px', canSay: false, say: noop, hasTalkAtts: false, talkAtts: [], addTalkFile: noop, days: [],
}

export default (DCLogic) =>
  class RealWork extends withStores(DCLogic) {
    mounted() {
      hubActions.openTasks(this.props.group).catch(() => {})
      // What was read of another person's agents arrives by itself.
      this.offTheirs = theirs.subscribe(() => this.forceUpdate())
      this.onKey = (e) => {
        const c = this.conv()
        const s = this.state || {}
        // While he reads somebody else's agents his own is not in front: the key stops nothing.
        if (!c || s.file || s.chg || s.pop || e.defaultPrevented || this.reads) return
        if (pressed(e, 'k_stop') && isBusy(c)) { e.preventDefault(); actions.stop(c.id).catch((x) => say(x && x.message ? x.message : 'It did not work')) }
      }
      window.addEventListener('keydown', this.onKey)
      setTimeout(() => { const box = document.querySelector('#work-ask'); if (box) box.focus() }, 0)
    }

    unmounted() {
      window.removeEventListener('keydown', this.onKey)
      if (this.offTheirs) this.offTheirs()
    }

    /** What he writes here and does not send stays: to the agent he reads (or to the task, before one is on it), and in the task's chat. */
    unsentAt() {
      const c = this.conv()
      const me = hub.getState().me
      const pr = this.props || {}
      return [['work:' + (c ? c.id : 'task:' + pr.task), ['draft', 'files']], [me ? me.id + ':talk:' + pr.task : '', ['words', 'chips']]]
    }

    /** His conversations that are the work on this task, each an agent of his, in the order he put them there. */
    convs() {
      const me = hub.getState().me
      const pr = this.props || {}
      if (!me) return []
      return node.getState().conversations.filter((x) => x.groupTask === pr.task && x.group === pr.group && x.groupAs === me.id).sort((a, b) => a.createdAt - b.createdAt)
    }

    /** The one of them he reads and writes to: the one he came for (its row at the left, its card at the right), else the first. */
    conv() {
      const all = this.convs()
      // An agent under a lead is reached through the lead: the lead stands in front for it.
      const lead = all.find((x) => x.leads)
      const direct = (x) => !lead || x.under !== lead.id
      const asked = all.find((x) => x.id === (this.props || {}).agent)
      return (asked && direct(asked) ? asked : null) || lead || all.find(direct) || all[0] || null
    }

    /** The conversation, made when there is none yet: the agent is put on the task before anything is sent to it. */
    async ensure(want, task) {
      const found = this.conv()
      if (found) return found
      if (this.making) return this.making
      this.making = (async () => {
        const pr = this.props
        const made = await actions.create({ model: want.model, account: want.account, effort: want.effort, mode: want.mode, title: task.title, group: pr.group, groupTask: pr.task, groupAs: hub.getState().me.id, brief: task.title + (task.about ? '\n\n' + task.about : ''),
          ...(want.lead ? { leads: true, may: want.lead.may, mayAsk: want.lead.ask } : {}) })
        try { await putNow(made) } catch (e) { await actions.remove(made.id).catch(() => {}); throw e }
        return made
      })()
      try { return await this.making } finally { this.making = null }
    }

    renderVals() {
      const pr = this.props || {}
      const h = hub.getState()
      const n = node.getState()
      const s = { tab: 'work', words: '', chips: [], pop: '', open: [], draft: '', files: [], file: null, chg: null, drop: false, model: '', acct: '', mode: '', take: '', busy: false, hand: '', swapTo: {}, view: keptView.get(pr.task) || 'chat', drag: '', over: '', tick: 0, leads: false, may: null, newWay: '', qTicks: [], qText: '', reading: '', ...(this.state || {}) }
      if (this.state && this.state.view) keptView.set(pr.task, this.state.view)
      const group = h.groups.find((g) => g.id === pr.group)
      const task = group ? (h.tasks[group.id] || []).find((t) => t.id === pr.task) : null
      const me = h.me
      const blank = { ...rest, title: '', groupHref: '#/groups', groupMark: '', groupTile: '$pick', groupName: '', facesLabel: '', headIsFace: false, headWho: '', headFace: '', hasBadge: false, badge: '', hasWord: false, stWord: '', faces: [], tabs: [], views: [], hasAbout: false, aboutText: '', turns: [],
        card: noCard, lim: noLim, hasLives: false, lives: [], liveDiffOpen: false, liveDiff: [], isStopped: false, stopWho: '', stopCls: '', canWrite: false, isRead: false, readLine: '', hasChips: false, atts: [], addFile: noop, askHint: '', draft: '', typeDraft: noop, keyDraft: noop, boxH: '34px',
        hasModel: false, model: '', modelOpen: false, modelS: 'false', toggleModel: noop, pickModel: noop, mode: '', modeFg: '$t3', modeOpen: false, modeS: 'false', toggleMode: noop, modes: [], canStop: false, stop: noop, canGo: false, goOn: noop, canSend: false, sendCls: 'b main', send: noop, parts: [],
        anyOpen: false, closeAll: noop, takeOpen: false, takeWho: '', takeTitle: '', takeWord: 'Take off', closeTake: noop, takeYes: noop, hasFile: false, fileName: '', fileSize: '', fileFrom: '', fileLook: '', fileText: '', fileSrc: '', fileWhere: '', closeFile: noop, chgOpen: false, chgFiles: [], chgPick: '', chgWhere: '', openChanged: noop, closeChg: noop,
        fileOver: noop, fileLeave: noop, fileDrop: noop, filePaste: noop, isDrop: false }
      if (!group || !task || !me) return blank

      const myId = me.id
      const mine = this.convs()
      const c = this.conv()
      // A lead and the agents under it: he talks to the lead alone, and reaches the others through it.
      const lead = mine.find((x) => x.leads) || null
      const below = (x) => !!lead && x.under === lead.id
      const crew = mine.filter(below)
      const solo = mine.filter((x) => x !== lead && !below(x))
      const onLead = !!lead && !!c && c.id === lead.id
      const crewBusy = onLead && crew.some(isBusy)
      const about = lead ? (keptAbout.get(lead.id) || []).filter((name) => crew.some((x) => x.model === name)) : []
      const setAbout = (list) => { if (lead) keptAbout.set(lead.id, list); this.setState((st) => ({ tick: ((st && st.tick) || 0) + 1, pop: '' })) }
      // The other people who have agents on this task, in the order they put them there. Who is on the task reads
      // them (the hub lets nobody else); the one whose conversation he opened stands in front instead of his own agent.
      const onIt = task.maker === myId || task.people.includes(myId)
      const theirIds = onIt ? agentsOf(task).map((a) => a.owner).filter((pid, i, list) => pid !== myId && list.indexOf(pid) === i) : []
      const reading = s.tab === 'work' && s.view !== 'raw' && theirIds.includes(s.reading) ? s.reading : ''
      this.reads = !!reading
      // The one he reads is opened (its answer is seen); the others are only read, so their cards can say "Replied".
      this.fetched = this.fetched || new Set()
      for (const x of mine) {
        if (this.fetched.has(x.id)) continue
        this.fetched.add(x.id)
        if (c && x.id === c.id) actions.open(x.id)
        else actions.read(x.id)
      }
      // He is looking at it: an answer that arrives is seen at once.
      if (c && !reading && firstSight(this.sights || (this.sights = {}), c)) actions.seen(c.id)
      const items = c ? n.items[c.id] || [] : []
      const failed = (e) => say(e && e.message ? e.message : 'It did not work')
      const toggle = (name) => () => this.setState({ pop: s.pop === name ? '' : name })

      // who he is here, and what he may do
      const viewer = group.role === 'Viewer'
      const archived = task.state === 'arch'
      const canWrite = onIt && !viewer && !archived
      // Who runs the group says whether skills are used in its tasks; unless they said no, they are.
      const mayUse = !group || group.skillsUse !== false
      const noSkills = (text) => { if (mayUse || !skillAt(n.skills, text)) return false; say('This group does not let skills be used in its tasks'); return true }
      const personOf = (pid) => (pid === myId ? me : h.people.find((p) => p.id === pid))
      const face = (pid) => { const mine = pid === myId; const name = personOf(pid)?.name ?? 'Someone who left'; return { name, ...circleOf(pid, name, mine) } }

      // the model he writes to: the conversation's own, or before the first message the one he starts with, if the group allows its maker
      const subOf = (id) => n.subscriptions.find((x) => x.id === id)
      const first = startsWith()
      const all = offered()
      const fits = first.model && allowedIn(group.allow, subOf(first.account)) ? { model: first.model, account: first.account } : (() => { const o = all.find((x) => allowedIn(group.allow, x.sub)); return { model: o ? o.model : '', account: o ? o.sub.id : '' } })()
      // Before the first message he can make the agent he writes to a lead: which of his models it may bring in (all the
      // group allows, until he unticks one), and whether it asks him before it adds an agent (as he set it in Settings).
      const mayAll = all.filter((o) => allowedIn(group.allow, o.sub))
      const mayKey = (o) => o.sub.id + '\n' + o.model
      const mayOn = Array.isArray(s.may) ? mayAll.filter((o) => s.may.includes(mayKey(o))) : mayAll
      const asksFirst = s.newWay ? s.newWay === 'ask' : n.settings.leadAsks !== false
      const want = c ? { model: c.model, account: c.account, effort: c.effort, mode: c.mode } : { model: s.model || fits.model, account: s.model ? s.acct : fits.account, effort: first.effort, mode: s.mode || first.mode,
        lead: s.leads ? { may: mayOn.map((o) => ({ model: o.model, account: o.sub.id })), ask: asksFirst } : null }
      const model = c ? c.model || 'Agent' : want.model
      const sub = subOf(want.account)
      const work = !!c && c.state === 'working'
      const asks = !!c && c.state === 'approve'
      const halted = !!c && isHalted(c)
      // Stop on a lead stops its agents too; while one of them stands stopped, Continue lets them go on.
      const stoppedCrew = onLead && !work && !asks && !crewBusy && crew.some((x) => x.state === 'stopped')
      // Continue stands where Stop stood: a second press on Stop that lands just as it has stopped must not start it
      // again. That holds for the box of the agent in front and for each box of "Side by side".
      const halts = this.halts || (this.halts = {})
      haltSeen(halts, 'front', halted || stoppedCrew)
      for (const x of mine) haltSeen(halts, x.id, isHalted(x))
      const until = c && c.limitUntil ? new Date(c.limitUntil).toTimeString().slice(0, 5) : ''

      // the conversation: his message and the turn that answers it belong together; a turn he started with Continue has no message
      // a file of one of his agents' folders: of the one he reads, unless another is named
      const openFile = (path, conv) => (e) => { quiet(e); this.setState({ file: { name: base(path), path, conv: conv || (c ? c.id : '') }, pop: '' }) }
      const lastTurn = lastTurnOf(items)
      // What it changed opens on a screen of its own, never inside the conversation: a whole turn (part -1) or what one
      // message of it did, with the file he clicked opened.
      const see = (conv, turn, part, pick) => (e) => { quiet(e); this.setState({ chg: { conv, turn, part, pick }, pop: '' }) }
      // On a card (short is the folder its agent works in) a file is named as it lies in that folder, so its name is what is read.
      const stepOf = (conv, turn, x, short) => ({ ...stepRow(x, short || ''), at: '', keep: quiet, toggle: see(conv, turn, -1, x.file || x.text) })
      // The turns of one of his agents. In a column of "Side by side" (whole) an answer stands alone, without its steps.
      const turnsOf = (cv, whole) => {
        const list = n.items[cv.id] || []
        const lastOfIt = lastTurnOf(list)
        const called = cv.model || 'Agent'
        return blocksOf(list).map((pair) => {
          // What a lead writes for the node at the end of its answer is not for him to read (conversation.ts, withoutBlocks).
          const b = { me: pair.me, turn: withoutBlocks(pair.turn, !!cv.leads) }
          const t = b.turn
          const f = factsOf(b, lastOfIt, cv.state === 'limit')
          const key = f.key
          const changed = f.changed
          const shots = f.shots
          const plain = f.plain
          const said = t ? t.text : ''
          // What a used-up subscription means stands on the card above the box, so the conversation does not say it.
          const problem = problemOf(t, f, '')
          // A picture an answer shows and a file it links to are read from his conversation and open in the viewer.
          const shows = { url: (path) => fileUrl(cv.id, path), open: (path) => openFile(path, cv.id)() }
          const steps = (t ? t.steps : []).map((x) => stepOf(cv.id, key, x, false))
          const msgs = shownMsgs(!t ? [] : msgsOf(t, { key, running: f.running, stopped: f.stopped, steps, open: s.open, gap: '10px', who: t.model || called, files: shows, see: (i) => see(cv.id, key, i, ''),
            flip: (k, on) => this.setState({ open: on ? s.open.filter((x) => x !== k) : s.open.concat(k) }) }), problem)
          // "Share" under a finished answer puts its last message, the report, into the group's chat or into the chat of this task.
          const hasNote = f.done && changed.length > 0
          const report = f.done ? ([...msgs].reverse().find((m) => m.plain) || noMsg).plain : ''
          const last = [...msgs].reverse().find((m) => m.answered)
          // Which answers he shared is kept by the node (their ids only), so it is known without reading the group's chat.
          // Where the chat is read, the chat itself says it: an answer he took out of it again can be shared anew.
          const sharedIds = Array.isArray(n.settings.shared) ? n.settings.shared : []
          const chatRead = h.messages[group.id]
          const inChat = !!t && (chatRead ? chatRead.some((m) => m.from === myId && m.shared && m.shared.task === task.id && m.shared.key === t.id) : sharedIds.includes(t.id))
          const shareOn = s.pop === 'share:' + key
          // The same answer in the chat of this task. Whether it stands there is known once that chat was read; the hub refuses a second one anyway.
          const talkRead = h.messages[task.id]
          const inTalk = !!t && !!talkRead && talkRead.some((m) => m.from === myId && m.shared && m.shared.key === t.id)
          const shareTalk = async (e) => {
            quiet(e)
            this.setState({ pop: '' })
            if (inTalk) return
            try {
              await hubActions.openTaskChat(group.id, task.id)
              await hubActions.shareAnswer(task.id, { task: task.id, model: t.model || called, text: report, key: t.id })
              say('Shared in the task’s chat')
            } catch (err) { failed(err) }
          }
          const share = async (e) => {
            quiet(e)
            this.setState({ pop: '' })
            if (inChat) return
            const done = () => actions.settings({ shared: sharedIds.filter((x) => x !== t.id).concat(t.id).slice(-300) })
            try { await hubActions.shareAnswer(group.id, { task: task.id, model: t.model || called, text: report, key: t.id }); done() } catch (err) { if (err instanceof HubError && err.status === 409) done(); failed(err) }
          }
          return {
            hasDiv: false, divWho: '', bubble: b.me ? 'flex' : 'none', cls: 'wkin', said: b.me ? b.me.text : '', hasSaid: !!(b.me && b.me.text), byPerson: false, pMark: '', pBg: 'none', pFg: 'inherit',
            // a job its lead gave it stands there with the lead's face
            byFace: !!(b.me && b.me.by), byWho: b.me && b.me.by ? b.me.by : '',
            hasPics: shots.length > 0, picGap: b.me && b.me.text ? '6px' : '2px', pics: shots.map((path) => ({ src: fileUrl(cv.id, path), label: 'Open ' + base(path), open: openFile(path, cv.id) })),
            hasFiles: plain.length > 0, files: plain.map((path) => ({ name: base(path), label: 'Open ' + base(path), open: openFile(path, cv.id) })), filesPad: (b.me && b.me.text) || shots.length ? '6px 0 2px' : '2px 0',
            hasAns: whole ? !!last : msgs.length > 0, ansCls: '', msgs, plain: said, done: f.done,
            // a column of "Side by side" draws the answer alone: the last message of the turn
            ansWho: t ? t.model || called : called, answer: whole && last ? last.answer : '', took: '', count: '', open: 'false', isOpen: false, turn: 'rotate(0deg)', toggle: noop, steps,
            // The line under a finished answer opens what it changed on its own screen, file by file.
            edits: [], editsOpen: 'false', editsIsOpen: false, editsTurn: 'rotate(0deg)', editsLabel: 'View what changed', toggleEdits: see(cv.id, key, -1, ''),
            hasNote, noteText: f.files, plus: f.plus, minus: f.minus,
            canShare: !!report, shareOpen: shareOn, shareS: shareOn ? 'true' : 'false', toggleShare: (e) => { quiet(e); this.setState({ pop: shareOn ? '' : 'share:' + key }) },
            shareD: inChat ? 'M5 12.5l4.5 4.5L19 7.5' : 'M4 13v6h16v-6M12 15V4M8 8l4-4 4 4', shareWord: inChat ? 'Shared in the group’s chat' : 'Share', shareFg: inChat ? '$t4' : '$t3', shareML: hasNote ? '0' : '-8px',
            places: [
              { name: 'In the task’s chat', did: inTalk, on: inTalk ? 'true' : 'false', run: shareTalk },
              { name: 'In the group’s chat', did: inChat, on: inChat ? 'true' : 'false', run: share },
            ],
          }
        })
      }
      const turns = c ? turnsOf(c, false) : []

      // ---- the agents of the other people on the task: what their Branchy passed on, to read ----
      // A screen asks afresh when it opens somebody, and again when the hub says something of their agents changed.
      const follow = (pid) => {
        const key = task.id + ':' + pid
        this.asked = this.asked || new Set()
        const fresh = !this.asked.has(key)
        this.asked.add(key)
        readTheirs(group.id, task.id, pid, fresh)
      }
      const awayOf = (pid) => { const got = theirOf(task.id, pid); return !!got && got.state === 'away' }
      // Their agents as the task shows them, each with what was read of it (nothing before it was read).
      const theirList = {}
      const theirOnes = (pid) => {
        if (theirList[pid]) return theirList[pid]
        const got = theirOf(task.id, pid)
        const passed = got && got.state === 'here' ? got.agents : []
        return (theirList[pid] = agentsOf(task).filter((a) => a.owner === pid).map((a) => {
          const blocks = blocksOfPassed(passed.find((x) => x.id === a.id) || { id: a.id, model: a.model, turns: [] })
          const last = [...blocks].reverse().find((b) => b.turn) || null
          return { a, name: a.model || 'Agent', blocks, last }
        }))
      }
      // A step of theirs is its one line: nothing opens behind it.
      const theirStep = (x, edit, short) => ({ ...stepRow(x, ''), text: short ? (KINDS[x.word] || 'Run') + ' ' + x.text : x.text, isEdit: false, isPlain: true, plus: edit ? '+' + x.added : '', minus: edit ? '−' + x.removed : '', at: '', keep: quiet, toggle: noop })
      // Their one conversation: the turns of all their agents in the order they happened, with a line where the agent changes.
      const theirTurns = (pid, whole) => {
        const who = face(pid)
        const ones = theirOnes(pid)
        const rows = ones.flatMap((one) => one.blocks.map((b) => ({ one, b, at: b.me ? b.me.at : b.turn.at }))).sort((x, y) => x.at - y.at)
        let before = ''
        return rows.map(({ one, b }) => {
          const cut = ones.length > 1 && before !== one.a.id
          before = one.a.id
          const t = b.turn
          const f = factsOf(b, one.last ? one.last.turn : undefined, false)
          const steps = (t ? t.steps : []).map((x, k) => theirStep(x, b.edits[k], false))
          const msgs = shownMsgs(!t ? [] : msgsOf(t, { key: f.key, running: f.running, stopped: f.stopped, steps, open: s.open, gap: '10px', who: t.model || one.name,
            flip: (k, on) => this.setState({ open: on ? s.open.filter((x) => x !== k) : s.open.concat(k) }) }), '')
          const last = [...msgs].reverse().find((m) => m.answered)
          const job = !!(b.me && b.me.by)
          return {
            ...readTurn, hasDiv: cut, divWho: one.name, bubble: b.me ? 'flex' : 'none', said: b.me ? b.me.text : '', hasSaid: !!(b.me && b.me.text),
            // their own words stand under their mark; a job a lead of theirs gave, under the lead's face
            byPerson: !job, pMark: who.mark, pBg: who.bg, pFg: who.fg, byFace: job, byWho: job ? b.me.by : '',
            hasAns: whole ? !!last : msgs.length > 0, msgs, plain: t ? t.text : '', done: f.done, ansWho: t ? t.model || one.name : one.name, answer: whole && last ? last.answer : '', steps,
          }
        })
      }
      const readLineOf = (pid) => face(pid).name + (theirOnes(pid).length > 1 ? '’s agents. You can read.' : '’s agent. You can read.')
      const awayLine = (pid) => face(pid).name + '’s Branchy is not open.'
      if (reading) follow(reading)

      // what an agent does this moment: the old step leaves upward, the new one comes from below
      const lastOf = (x) => lastTurnOf(n.items[x.id] || [])
      const liveRow = (x) => {
        if (x.state !== 'working') return noLive
        const all = this.lives || (this.lives = {})
        const lv = (all[x.id] = liveOf(all[x.id], x))
        const last = lastOf(x)
        const at = nowOf(last)
        return {
          isLive: true, who: x.model || 'Agent', face: faceOf(x), liveWord: x.word || 'Thinking…', liveStep: x.step, plus: at.plus, minus: at.minus, prevWord: lv.wasWord, prevStep: lv.wasStep,
          ...liveCls(lv), stepPlain: !at.edit, stepEdit: at.edit, liveOpen: 'false', liveIsOpen: false, liveTurn: 'rotate(0deg)',
          liveLabel: 'View the change in ' + x.step, liveDiff: [], toggleLive: at.edit ? see(x.id, last.id, -1, at.pick) : noop, keep: quiet,
        }
      }
      // The same line for an agent of somebody else: its word from the hub, the step it is at from what was read.
      const theirLive = (one) => {
        if (one.a.state !== 'working') return noLive
        const all = this.lives || (this.lives = {})
        const at = nowOf(one.last && one.last.turn.state === 'working' ? one.last.turn : undefined)
        const now = { word: one.a.word || 'Thinking…', step: at.step ? at.step.text : '' }
        const lv = (all['their:' + one.a.id] = liveOf(all['their:' + one.a.id], now))
        return { ...noLive, isLive: true, who: one.name, face: one.a.face || 'think', liveWord: now.word, liveStep: now.step, prevWord: lv.wasWord, prevStep: lv.wasStep, ...liveCls(lv) }
      }
      // what it changed, on a screen of its own: of whichever agent of his the line or the card belongs to
      const chgOf = s.chg ? mine.find((x) => x.id === s.chg.conv) : null
      const seen = chgOf ? (n.items[chgOf.id] || []).find((x) => x.kind === 'turn' && x.id === s.chg.turn) : null
      const chg = !seen ? null : { conv: chgOf.id, where: chgOf.folder, pick: s.chg.pick, files: changedIn(seen, s.chg.part, chgOf.folder) }

      // the wish for his go-ahead, on the card above the box
      const ask = asks ? waitingAsk(items) : null
      const askCard = (x, it) => {
        const who = x.model || 'Agent'
        const answerAsk = (allow, always) => () => actions.answer(x.id, it.id, allow, always).catch(failed)
        return { ...noCard, show: true, cls: 'msgin', who, title: who + ' ' + askWords(it).what, text: it.command,
          btns: [btn('Deny', 'b line', answerAsk(false)), btn('Always allow', 'b line', answerAsk(true, true)), btn('Allow', 'b main', answerAsk(true))] }
      }
      // With the lead in front the card is the one thing the lead needs from him: a go-ahead for it or for one of its
      // agents (he has no other place to give that), his yes for a new agent, or his answer to a question.
      const crewAsk = onLead && !ask ? crew.map((x) => ({ x, it: x.state === 'approve' ? waitingAsk(n.items[x.id] || []) : null })).find((p) => p.it) || null : null
      const offer = onLead ? items.find((x) => x.kind === 'offer' && x.answer === 'waiting') || null : null
      const quest = onLead ? items.find((x) => x.kind === 'question' && x.answer === 'waiting') || null : null
      const reply = (text) => () => {
        if (!text || this.replying) return
        this.replying = true
        this.setState({ qTicks: [], qText: '' })
        actions.reply(lead.id, quest.id, text).catch(failed).finally(() => { this.replying = false })
      }
      const questCard = () => {
        const opts = quest.options || []
        const top = { ...noCard, show: true, cls: 'msgin', who: model, title: model + ' asks' + (quest.for ? ', for ' + quest.for : ''), text: quest.text }
        const chosen = opts.filter((o) => s.qTicks.includes(o))
        if (quest.many) return { ...top, hasTicks: true, hasAnswer: chosen.length > 0, answer: reply(chosen.join(', ')),
          ticks: opts.map((o) => { const on = s.qTicks.includes(o); return { name: o, on: on ? 'true' : 'false', fg: on ? '$t1' : '$t2', ...tickLook(on), flip: () => this.setState({ qTicks: on ? s.qTicks.filter((x) => x !== o) : s.qTicks.concat(o) }) } }) }
        if (opts.length) return { ...top, btns: opts.map((o) => btn(o, 'b line', reply(o))) }
        return { ...top, hasInput: true, qText: s.qText, typeQ: (e) => this.setState({ qText: String(e.target.value) }), hasAnswer: s.qText.trim().length > 0, answer: reply(s.qText.trim()) }
      }
      const card = ask ? askCard(c, ask) : crewAsk ? askCard(crewAsk.x, crewAsk.it)
        : offer ? { ...noCard, show: true, cls: 'msgin', who: model, title: model + ' asks to add an agent', text: offer.model + (offer.why ? ', ' + offer.why : ''),
          btns: [btn('Deny', 'b line', () => actions.offer(lead.id, offer.id, false).catch(failed)), btn('Accept', 'b main', () => actions.offer(lead.id, offer.id, true).catch(failed))] }
          : quest ? questCard() : noCard

      // what he writes
      const typed = s.draft.trim().length > 0 || s.files.length > 0
      const lines = linesOf(s.draft, 84)
      const toWork = async (conv) => {
        // The task is at work from when he writes to his agent on it; the hub lets only who has an agent there say so.
        const now = (hub.getState().tasks[group.id] || []).find((t) => t.id === task.id)
        if (!now || !['todo', 'pause', 'done'].includes(now.state)) return
        if (!agentsOf(now).some((a) => a.owner === myId && a.id === conv.id)) await putNow(conv)
        await hubActions.moveTask(group.id, task.id, 'work')
      }
      const send = async () => {
        if (!typed || s.busy || !canWrite) return
        if (!want.model) { say(all.length ? 'This group does not allow the makers of your models' : 'You have no model yet. Add one in the Marketplace'); return }
        const text = s.draft.trim()
        if (noSkills(text)) return
        const files = s.files
        // The agents he asks the lead about stand before his words.
        const named = onLead ? about : []
        this.setState({ draft: '', files: [], busy: true, pop: '' })
        try {
          const conv = await this.ensure(want, task)
          await toWork(conv)
          const paths = []
          for (const f of files) paths.push((await keep(conv.id, f)).path)
          // While its agent works the message may be kept for when it finishes: it then stands above the box as "Queued".
          await actions.send(conv.id, (named.length ? 'About ' + named.join(', ') + (text ? ': ' : '') : '') + text, paths)
          if (named.length) keptAbout.delete(lead.id)
        } catch (e) { failed(e); this.setState({ draft: text, files }) }
        this.setState({ busy: false })
      }
      const goOn = async () => {
        if (!c || !canWrite || !mayGoOn(halts, 'front')) return
        try { await toWork(c); await actions.goOn(c.id) } catch (e) { failed(e) }
      }
      const pickModel = (m, a) => {
        this.setState({ pop: '' })
        if (typeof m !== 'string' || !m) return
        const to = (typeof a === 'string' && a ? subOf(a) : null) || all.find((o) => o.model === m)?.sub
        if (!to || !allowedIn(group.allow, to)) { say('This group does not allow models of that maker'); return }
        if (c) actions.change(c.id, { model: m, account: to.id }).catch(failed)
        else this.setState({ model: m, acct: to.id, pop: '' })
      }
      const setMode = (name) => () => { this.setState({ pop: '', mode: name }); if (c) actions.change(c.id, { mode: name }).catch(failed) }
      const addFiles = (list) => this.setState({ files: s.files.concat(list.filter((f) => !s.files.some((x) => x.name === f.name && x.size === f.size))), drop: false })

      // "+ Agent": another agent of his on this task, with the model he picks. It is a conversation of its own, and
      // the one he reads from then on.
      const addAgent = async (m, a) => {
        this.setState({ pop: '' })
        if (typeof m !== 'string' || !m || s.busy || !canWrite) return
        const to = (typeof a === 'string' && a ? subOf(a) : null) || all.find((o) => o.model === m)?.sub
        if (!to || !allowedIn(group.allow, to)) { say('This group does not allow models of that maker'); return }
        // Nothing of his is on the task yet: the agent he is about to write to becomes this one.
        if (!c) { this.setState({ model: m, acct: to.id }); return }
        this.setState({ busy: true })
        try {
          const made = await actions.create({ model: m, account: to.id, effort: first.effort, mode: first.mode, title: task.title, group: pr.group, groupTask: pr.task, groupAs: myId, brief: task.title + (task.about ? '\n\n' + task.about : '') })
          try { await putNow(made) } catch (e) { await actions.remove(made.id).catch(() => {}); throw e }
          go('conversation', made.id)
          return
        } catch (e) { failed(e) }
        this.setState({ busy: false })
      }

      // the right column: his part, a card for each agent of his. The one he reads is marked; a press on another opens it.
      const meterOf = (of) => {
        const used = of ? of.used : -1
        return { sub: subName(of), hasMeter: !!of && of.kind === 'subscription' && used >= 0, isLocal: !!of && (of.kind === 'local' || of.kind === 'example'), use: used >= 0 ? Math.round(used) + '%' : '', useW: Math.min(100, Math.max(0, used)) + '%', useBg: used >= 100 ? '$red' : '$t3', useFg: used >= 100 ? '#f27f7f' : '$t3' }
      }
      // A subscription is used up: his agents that ran on it are paused. The card stays until he switched them or chose
      // to wait (then one button to switch after all stays). "Switch model…" in an agent's menu opens the same for that one.
      const resumes = (x) => resumesOf(x, n.settings.resume, subOf(x.account))
      const paused = mine.filter((x) => x.state === 'limit')
      const one = paused.find((x) => x.id === s.hand) || null
      const handForm = !!one || (s.hand === 'all' && paused.length > 0)
      const swapRows = one ? [one] : paused
      const limFirst = one || (c && c.state === 'limit' ? c : null) || paused[0] || null
      const limSub = limFirst ? subOf(limFirst.account) : null
      const limUntil = limFirst && limFirst.limitUntil ? new Date(limFirst.limitUntil).toTimeString().slice(0, 5) : ''
      // What an agent goes on with unless he picks another: the first of his models that the group allows and that is not used up.
      const spare = all.find((o) => allowedIn(group.allow, o.sub) && !(o.sub.used >= 100))
      const swapOf = (x) => (s.swapTo || {})[x.id] || (spare ? { model: spare.model, acct: spare.sub.id } : { model: '', acct: '' })
      const backAuto = paused.length > 0 && paused.every(resumes)
      const waited = paused.length > 0 && paused.every((x) => x.waits)
      const switchAll = async () => {
        this.setState({ hand: '', pop: '' })
        for (const x of swapRows) {
          const to = swapOf(x)
          if (!to.model) continue
          // The node goes on by itself when a paused agent gets another model.
          try { await toWork(x); await actions.change(x.id, { model: to.model, account: to.acct }) } catch (e) { failed(e) }
        }
      }
      const lim = !limFirst ? noLim : {
        ...noLim, show: true, cls: 'wkin', who: limFirst.model || 'Agent', title: (limFirst.model || 'Agent') + ' is paused', text: subName(limSub) + ' is used up' + (limUntil ? ' until ' + limUntil : ''),
        isHand: handForm, hasAuto: !handForm, autoS: backAuto ? 'true' : 'false', ...tickLook(backAuto),
        flipAuto: () => paused.forEach((x) => actions.change(x.id, { resume: !backAuto }).catch(failed)),
        rows: (handForm ? swapRows : []).map((x, i) => {
          const to = swapOf(x)
          const open = s.pop === 'sw:' + x.id
          return {
            ...meterOf(subOf(to.acct)), who: x.model || 'Agent', isLead: false, to: to.model || 'Choose a model', line: i ? '1px solid $hair' : '0', open, openS: open ? 'true' : 'false',
            label: (x.model || 'Agent') + (to.model ? ' goes on with ' + to.model + '. Choose another model' : ': choose a model'),
            toggle: () => this.setState({ pop: open ? '' : 'sw:' + x.id }),
            pick: (m, a) => {
              if (typeof m !== 'string' || !m) return this.setState({ pop: '' })
              const of = (typeof a === 'string' && a ? subOf(a) : null) || all.find((o) => o.model === m)?.sub
              if (!of || !allowedIn(group.allow, of)) { this.setState({ pop: '' }); say('This group does not allow models of that maker'); return }
              this.setState({ swapTo: { ...(s.swapTo || {}), [x.id]: { model: m, acct: of.id } }, pop: '' })
            },
          }
        }),
        btns: handForm ? [btn('Cancel', 'b', () => this.setState({ hand: '', pop: '' })), btn('Switch ' + swapRows.length + (swapRows.length === 1 ? ' agent' : ' agents'), 'b main', switchAll)]
          : waited ? [btn('Switch', 'b line', () => this.setState({ hand: 'all' }))]
            : [btn('Wait', 'b line', () => paused.forEach((x) => actions.change(x.id, { waits: true }).catch(failed))), btn('Switch', 'b main', () => this.setState({ hand: 'all' }))],
      }
      // ---- side by side: his agents in columns as he chose (to the right, or down) until he moves them. The right column follows that order. ----
      // A lead and its agents stand in one frame of their own; the columns are the agents on their own.
      const ids = solo.map((x) => x.id)
      const way = wayOf(n.settings, pr.task)
      const chunk = (list) => (way === 'down' ? (list.length ? [list.slice()] : []) : list.map((id) => [id]))
      let cols = (keptCols.get(pr.task) || chunk(ids)).map((col) => col.filter((id) => ids.includes(id)))
      ids.forEach((id) => {
        if (cols.some((col) => col.includes(id))) return
        const end = cols[cols.length - 1]
        if (end && way === 'down') cols[cols.length - 1] = end.concat(id)
        else cols.push([id])
      })
      cols = cols.filter((col) => col.length)
      // Where a card lands: before another card, at the end of a column, in a column of its own, or as the very first.
      const place = (id, key) => {
        if (!mine.some((x) => x.id === id) || (lead && id === lead.id)) return cols
        const k = String(key).split(':')
        const others = cols.map((col) => col.filter((x) => x !== id))
        let next = cols
        if (k[0] === 'card' && k[1] !== id && ids.includes(k[1])) next = others.map((col) => { const i = col.indexOf(k[1]); return i < 0 ? col : col.slice(0, i).concat(id, col.slice(i)) })
        if (k[0] === 'end') { const at = Math.max(0, Math.min(Number(k[1]) || 0, others.length - 1)); next = others.map((col, j) => (j === at ? col.concat(id) : col)) }
        if (k[0] === 'new') next = others.concat([[id]])
        if (k[0] === 'first') next = [[id].concat(others[0] || [])].concat(others.slice(1))
        return next.filter((col) => col.length)
      }
      // A card is dragged by its head: the browser's own drag, and the place it would land is kept in "over".
      const startDrag = (id) => (e) => {
        quiet(e)
        if (e && e.dataTransfer && e.dataTransfer.setData) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', id) }
        this.dragId = id
        setTimeout(() => this.setState({ drag: id, over: '', pop: '' }), 0)
      }
      const endDrag = () => { this.dragId = ''; this.setState({ drag: '', over: '' }) }
      const overAt = (key) => (e) => { if (!(this.dragId || s.drag)) return; if (e && e.preventDefault) e.preventDefault(); quiet(e); if (s.over !== key) this.setState({ over: key }) }
      // He hangs an agent under the lead, or takes it back. A lead names its agents by their model, so it has one of each.
      const moveTo = (x, under) => {
        if (!lead || x.id === lead.id || below(x) === under) return
        if (under && crew.some((a) => a.model === x.model)) { say((lead.model || 'The lead') + ' already has ' + (x.model || 'that model') + ' under it'); return }
        actions.change(x.id, { under: under ? lead.id : '' }).catch(failed)
        // Under the lead it is reached through the lead: the lead comes to the front.
        if (under && c && c.id === x.id) go('conversation', lead.id)
      }
      const dropAt = (key) => (e) => {
        const id = this.dragId || s.drag
        if (!id) return
        if (e && e.preventDefault) e.preventDefault()
        quiet(e)
        this.dragId = ''
        // Onto the lead or among its agents it hangs under the lead; anywhere else it stands on its own, at that place.
        const moved = mine.find((x) => x.id === id)
        if (moved) moveTo(moved, key === 'lead')
        if (key !== 'lead' && key !== 'own') keptCols.set(pr.task, place(id, key))
        this.setState({ drag: '', over: '' })
      }
      const dragged = s.drag ? mine.find((x) => x.id === s.drag) : null
      const aimLead = !!lead && !!dragged && dragged !== lead && !below(dragged)
      const aimOwn = !!lead && !!dragged && below(dragged)
      const menuOf = (x) => {
        const name = x.model || 'Agent'
        const resume = resumes(x)
        const menuOn = s.pop === 'menu:' + x.id
        return { ...noMenu, hasMenu: true, menuOpen: menuOn, menuS: menuOn ? 'true' : 'false', menuLabel: 'More for ' + name, toggleMenu: (e) => { quiet(e); this.setState({ pop: menuOn ? '' : 'menu:' + x.id }) },
          // "Open big" on a card at the right opens the agents side by side, that one first.
          openBig: (e) => { quiet(e); keptCols.set(pr.task, place(x.id, 'first')); this.setState({ pop: '', view: 'side' }) },
          autoS: resume ? 'true' : 'false', ...tickLook(resume), flipAuto: (e) => { quiet(e); actions.change(x.id, { resume: !resume }).catch(failed) },
          // The row that switches a paused agent stands on the card above the box of the conversation.
          canSwitch: x.state === 'limit', switchModel: (e) => { quiet(e); this.setState({ pop: '', hand: x.id, view: 'chat' }) },
          canMove: !!lead && x !== lead, moveWord: below(x) ? 'Take from the lead' : 'Put under ' + (lead ? lead.model || 'the lead' : ''), moveD: below(x) ? 'M19 19v-8a3 3 0 00-3-3H6M10 12L6 8l4-4' : 'M5 5v8a3 3 0 003 3h10M14 12l4 4-4 4',
          move: (e) => { quiet(e); this.setState({ pop: '' }); moveTo(x, !below(x)) },
          // The lead stays while it leads.
          canTake: x !== lead, take: (e) => { quiet(e); this.setState({ pop: '', take: x.id, del: false }) }, del: (e) => { quiet(e); this.setState({ pop: '', take: x.id, del: true }) } }
      }
      const orderedSolo = cols.reduce((list, col) => list.concat(col), []).map((id) => solo.find((x) => x.id === id)).filter(Boolean)
      const noCardRest = { job: '', hasJob: false, hasBar: false, barCls: 'ownbar', barOver: noop, barDrop: noop, barCount: '', branch: false, trunk: '0', elbow: '0', isLead: false, canAsk: false, told: 'false', askWord: '', askCls: 'b sm', askLabel: '', ask: noop }
      // A lead whose agents still work has not finished.
      const standIn = (x) => (x === lead && standOf(x) === 'done' && crew.some(isBusy) ? 'working' : standOf(x))
      const askAbout = (x) => (e) => {
        quiet(e)
        const name = x.model || 'Agent'
        if (!about.includes(name)) setAbout(about.concat(name))
        if (!onLead) go('conversation', lead.id)
        else this.setState({ view: 'chat', pop: '' })
      }
      const cardOf = (x, i) => {
        const cur = !!c && x.id === c.id
        const of = subOf(x.account)
        const name = x.model || 'Agent'
        const isLead = x === lead
        const under = below(x)
        const stand = standIn(x)
        const word = STAND_WORDS[stand]
        const firstSolo = !!lead && solo.length > 0 && orderedSolo[0] === x
        const told = about.includes(name)
        const leadName = lead ? lead.model || 'the lead' : ''
        const menu = menuOf(x)
        const last = lastOf(x)
        const atWork = x.state === 'working'
        const shown = last ? last.steps.filter((p) => p.done || !atWork).slice(-3) : []
        // "Replied" is a word for the cards of the agents he is not reading. Inside the conversation nothing says it.
        const unread = (!cur || !!reading) && !under && x.state === 'replied'
        // With a lead, a card is held to hang it under the lead or to take it back; the place it would land lights up.
        const drag = !lead ? noDrag : { ...noDrag, canDrag: isLead || !canWrite ? 'false' : 'true', headCls: isLead || !canWrite ? '' : 'grab', dragStart: isLead ? noop : startDrag(x.id), dragEnd: isLead ? noop : endDrag,
          over: overAt(isLead || under ? 'lead' : 'own'), drop: dropAt(isLead || under ? 'lead' : 'own'), op: s.drag === x.id ? '.35' : '1' }
        // The one he writes to is marked when there is more than one he can write to.
        const marked = cur && !reading && (!lead || solo.length > 0)
        return {
          ...noCardRest, ...menu, ...liveRow(x), ...meterOf(of), ...drag, name, isLead, unread, word, hasWord: !!word && !unread, isDone: stand === 'done',
          job: x.job || '', hasJob: under && !!x.job && stand !== 'idle',
          hasBar: firstSolo, barCls: 'ownbar' + (aimOwn ? ' aim' : '') + (aimOwn && s.over === 'own' ? ' hit' : ''), barOver: overAt('own'), barDrop: dropAt('own'), barCount: String(solo.length),
          branch: under, trunk: under && crew[crew.length - 1] === x ? '0' : '100%', elbow: '34px',
          hasSteps: shown.length > 0 || atWork, steps: shown.map((p) => stepOf(x.id, last.id, p, x.folder || '~')), pad: under ? '8px 0 0 34px' : firstSolo ? '2px 0 0' : i ? '8px 0 0' : '0',
          cls: 'ag' + (isLead ? ' lead' : '') + (marked ? ' on' : '') + (!under && (!cur || reading) ? ' pickable' : '') + (isLead && aimLead ? (s.over === 'lead' ? ' aim hit' : ' aim') : ''),
          label: name + (isLead ? ', the lead' : '') + ', yours, ' + (unread ? 'replied' : word ? word.toLowerCase() : 'working'),
          // Another agent of his is opened as the place he is at: its row at the left is marked, and the box writes to it.
          // One under the lead is not opened: he reaches it through the lead.
          // From somebody else's conversation a press on a card of his own comes back to his agent.
          pick: () => { if (under || s.drag) return; if (reading) this.setState({ reading: '', pop: '' }); if (!cur) go('conversation', x.id); else if (s.pop) this.setState({ pop: '' }) },
          canAsk: under && canWrite && stand !== 'idle', told: told ? 'true' : 'false', askWord: told ? 'Added' : 'Ask the lead', askCls: told ? 'b sm off' : 'b sm',
          askLabel: told ? name + ' is in your next message to ' + leadName : 'Ask ' + leadName + ' about ' + name, ask: askAbout(x),
        }
      }
      // Before the first message only the agent he is about to write to stands there.
      const ahead = { ...noCardRest, ...noMenu, ...noLive, ...meterOf(sub), ...noDrag, name: model, unread: false, word: STAND_WORDS.idle, hasWord: true, isDone: false, hasSteps: false, steps: [], pad: '0', cls: 'ag on', label: model + ', yours, not started', pick: noop }
      // His part: the lead, the agents under it on a branch, then the ones on their own in the order of their columns.
      const cards = mine.length ? (lead ? [lead] : []).concat(crew, orderedSolo).map(cardOf) : [{ ...ahead, isLead: s.leads, cls: (reading ? 'ag pickable' : 'ag on') + (s.leads ? ' lead' : ''), label: model + (s.leads ? ', the lead' : '') + ', yours, not started', pick: reading ? () => this.setState({ reading: '', pop: '' }) : noop }]
      const ownParts = (canWrite || c) && model ? [{ ...noPart, ...face(myId), isMine: true, isTheirs: false, name: 'You', count: String(cards.length), top: '0', cards,
        hasOwnEnd: aimOwn && !solo.length, endCls: 'ownbar aim' + (s.over === 'own' ? ' hit' : ''), endOver: overAt('own'), endDrop: dropAt('own') }] : []
      // Then each other person: their head opens their one conversation, their agents stand below it as the task shows them.
      const theirCard = (who) => (one, i) => {
        const word = STAND_WORDS[one.a.state] || ''
        const atWork = one.a.state === 'working'
        const t = one.last ? one.last.turn : null
        const shown = t ? t.steps.map((x, k) => ({ x, edit: one.last.edits[k] })).filter((p) => p.x.done || !atWork).slice(-3) : []
        return { ...noCardRest, ...noMenu, ...theirLive(one), ...meterOf(undefined), ...noDrag, name: one.name, isLead: false, unread: false, word, hasWord: !!word, isDone: one.a.state === 'done',
          hasSteps: shown.length > 0 || atWork, steps: shown.map((p) => theirStep(p.x, p.edit, true)), pad: i ? '8px 0 0' : '0', cls: 'ag', label: one.name + ', ' + who.name + '’s, ' + (word ? word.toLowerCase() : 'working'), pick: noop }
      }
      const theirParts = theirIds.map((pid, i) => {
        const who = face(pid)
        const ones = theirOnes(pid)
        return { ...noPart, ...who, isMine: false, isTheirs: true, count: String(ones.length), top: i || ownParts.length ? '10px' : '0', onS: reading === pid ? 'true' : 'false', openLabel: 'Read ' + who.name + '’s conversation with their agents',
          // A press asks their Branchy anew, also when their conversation is open already.
          open: () => { if (this.asked) this.asked.delete(task.id + ':' + pid); this.setState({ reading: pid, view: 'chat', pop: '' }) }, cards: ones.map(theirCard(who)) }
      })
      const parts = ownParts.concat(theirParts)
      // what runs right now, above the box: every agent of his that works, the one he reads first; three in the line, the rest behind "+2"
      const running = mine.filter((x) => x.state === 'working')
      const inLine = running.filter((x) => c && x.id === c.id).concat(running.filter((x) => !c || x.id !== c.id))
      // While he reads somebody else: their agents that work, as far as their Branchy answered.
      const theirLine = reading && !awayOf(reading) ? theirOnes(reading).filter((one) => one.a.state === 'working') : []
      const lives = reading ? theirLine.slice(0, 3).map((one, i, list) => ({ ...theirLive(one), hasSep: i < list.length - 1, hasNums: false, maxW: theirLine.length > 1 ? '232px' : '100%' }))
        : inLine.slice(0, 3).map((x, i, list) => ({ ...liveRow(x), hasSep: i < list.length - 1, hasNums: inLine.length === 1, maxW: inLine.length > 1 ? '232px' : '100%' }))
      const restLive = reading ? [] : inLine.slice(3)
      const theirRest = theirLine.slice(3)
      const taking = s.take ? mine.find((x) => x.id === s.take) : null

      // ---- side by side: one narrow conversation per agent, each with its own box ----
      const inSide = s.tab === 'work' && s.view === 'side'
      const readLine = archived ? 'This task is archived' : viewer ? 'A viewer only looks' : 'You are not on this task'
      // What stands in an agent's box is held where the box of its conversation holds it, so it is there when he opens it big.
      const boxOf = (x) => {
        if (c && x.id === c.id) { const st = this.state || {}; return { draft: String(st.draft || ''), files: st.files || [] } }
        const kept = unsent('work:' + x.id) || {}
        return { draft: String(kept.draft || ''), files: Array.isArray(kept.files) ? kept.files : [] }
      }
      const writeBox = (x, part) => {
        if (c && x.id === c.id) { this.setState(part); return }
        holdUnsent('work:' + x.id, { ...boxOf(x), ...part })
        this.setState((st) => ({ tick: ((st && st.tick) || 0) + 1 }))
      }
      const sendTo = (x) => async () => {
        const box = boxOf(x)
        const text = box.draft.trim()
        const files = box.files
        this.sending = this.sending || new Set()
        if ((!text && !files.length) || !canWrite || this.sending.has(x.id) || noSkills(text)) return
        this.sending.add(x.id)
        writeBox(x, { draft: '', files: [] })
        this.setState({ pop: '' })
        try {
          await toWork(x)
          const paths = []
          for (const f of files) paths.push((await keep(x.id, f)).path)
          await actions.send(x.id, text, paths)
        } catch (e) { failed(e); writeBox(x, { draft: text, files }) }
        this.sending.delete(x.id)
      }
      const goOnOf = (x) => async () => {
        if (!canWrite || !mayGoOn(halts, x.id)) return
        try { await toWork(x); await actions.goOn(x.id) } catch (e) { failed(e) }
      }
      const sideCard = (x, per) => {
        const name = x.model || 'Agent'
        const isLead = x === lead
        const under = below(x)
        // An agent under the lead has no box: he reaches it through the lead.
        const mayWrite = canWrite && !under
        const stand = standIn(x)
        const word = STAND_WORDS[stand]
        const box = boxOf(x)
        const ready = box.draft.trim().length > 0 || box.files.length > 0
        const busy = isBusy(x) || (isLead && crew.some(isBusy))
        const rows = linesOf(box.draft, per)
        const send = sendTo(x)
        return {
          ...menuOf(x), ...liveRow(x),
          canDrag: isLead ? 'false' : 'true', headCls: isLead ? '' : 'grab', dragStart: isLead ? noop : startDrag(x.id), dragEnd: isLead ? noop : endDrag,
          // onto the lead or one of its agents an agent hangs under the lead; onto another card it stands before that one
          over: overAt(isLead || under ? 'lead' : 'card:' + x.id), drop: dropAt(isLead || under ? 'lead' : 'card:' + x.id), gap: !isLead && !under && !!s.drag && s.over === 'card:' + x.id && s.drag !== x.id, gapAfter: false, op: s.drag === x.id ? '.35' : '1',
          byFace: true, byPerson: false, pBg: 'none', pFg: 'inherit', pMark: '', name, isLead, sub: subName(subOf(x.account)), word, hasWord: !!word, isDone: stand === 'done',
          cls: 'ag side' + (isLead ? ' lead' : '') + (isLead && aimLead ? (s.over === 'lead' ? ' aim hit' : ' aim') : ''), label: name + (isLead ? ', the lead' : '') + ', yours' + (word ? ', ' + word.toLowerCase() : ''),
          // The arrow opens that agent's conversation big: it is the one he reads from then on.
          big: (e) => { quiet(e); if (c && x.id === c.id) this.setState({ view: 'chat', pop: '' }); else { keptView.set(pr.task, 'chat'); go('conversation', x.id) } }, bigLabel: 'Open ' + name + ' big',
          compact: false, turns: turnsOf(x, true),
          canWrite: mayWrite, draft: box.draft, type: (e) => writeBox(x, { draft: String(e.target.value) }),
          ...(() => { const parts = mayWrite && mayUse ? skillParts(n.skills, box.draft, (words) => writeBox(x, { draft: words })) : []; return { slashOpen: parts.length > 0, slashParts: parts } })(),
          key: (e) => boxKey(e, box.draft, (text) => writeBox(x, { draft: text }), send),
          boxH: Math.min(5, rows) * 21 + 15 + 'px', hint: ((n.items[x.id] || []).length ? 'Message ' : 'First message to ') + name + '…',
          hasAtts: mayWrite && box.files.length > 0, atts: box.files.map((f) => ({ name: f.name, offLabel: 'Take ' + f.name + ' out of the message', off: () => writeBox(x, { files: boxOf(x).files.filter((y) => y !== f) }) })),
          paste: (e) => { if (!mayWrite) return; const list = pasted(e); const now = boxOf(x).files; if (list.length) writeBox(x, { files: now.concat(list) }) },
          addFile: async () => { const list = await pickFiles(); const now = boxOf(x).files; writeBox(x, { files: now.concat(list.filter((f) => !now.some((y) => y.name === f.name && y.size === f.size))) }) }, addLabel: 'Add a file for ' + name,
          canSend: mayWrite && ready, send, canStop: mayWrite && busy && !ready, stop: () => actions.stop(x.id).catch(failed), stopLabel: 'Stop ' + name,
          canGo: mayWrite && !busy && (isHalted(x) || (isLead && crew.some((a) => a.state === 'stopped'))) && !ready, goOn: goOnOf(x),
          canAskLead: under && canWrite, askLead: askAbout(x), isRead: !canWrite, readLine,
        }
      }
      // Another person's column: their one conversation with all their agents, without a box.
      const theirSide = (pid) => {
        const who = face(pid)
        const ones = theirOnes(pid)
        const only = ones.length === 1 ? ones[0] : null
        const away = awayOf(pid)
        const now = away ? null : ones.find((one) => one.a.state === 'working')
        return { ...noMenu, ...(now ? theirLive(now) : noLive), ...noDrag, byFace: !!only, byPerson: !only, pBg: who.bg, pFg: who.fg, pMark: who.mark, name: only ? only.name : who.name, face: only && only.a.state === 'working' ? only.a.face || 'think' : '', isLead: false,
          sub: only ? '' : ones.length + ' agents', word: '', hasWord: false, isDone: false, cls: 'ag side', label: who.name + '’s conversation with their agents',
          big: (e) => { quiet(e); this.setState({ view: 'chat', reading: pid, pop: '' }) }, bigLabel: 'Open ' + who.name + '’s conversation big',
          compact: false, turns: away ? [] : theirTurns(pid, true), canWrite: false, draft: '', type: noop, slashOpen: false, slashParts: [], key: noop, boxH: '36px', hint: '', hasAtts: false, atts: [], paste: noop, addFile: noop, addLabel: '',
          canSend: false, send: noop, canStop: false, stop: noop, stopLabel: '', canGo: false, goOn: noop, canAskLead: false, askLead: noop, isRead: true, readLine: away ? awayLine(pid) : readLineOf(pid) }
      }
      const sideCols = []
      if (inSide) {
        // He looks at every one of them: an answer that arrives is seen at once.
        this.seenSide = this.seenSide || {}
        for (const x of mine) if (firstSight(this.seenSide, x)) actions.seen(x.id)
        const shown = cols.map((col, j) => [col.map((id) => mine.find((x) => x.id === id)).filter(Boolean), j]).filter((x) => x[0].length)
        // The pieces of the row, each with the least width it keeps: a lead and its agents in one frame (the lead's
        // column first with the only box, its agents beside it on a branch along the top), then the columns of the
        // agents on their own. What is left over is shared out.
        const specs = (lead ? [['lead', 388, [lead], 0]].concat(crew.map((a) => ['crew', 288, [a], 0])) : []).concat(shown.map((x) => ['col', 300, x[0], x[1]])).concat(theirIds.map((pid) => ['their', 312, pid, 0]))
        // how many letters fit a line of a box, for its height
        const spread = Math.max(1, (1168 - 10 * Math.max(0, specs.length - 1)) / Math.max(1, specs.reduce((sum, x) => sum + x[1], 0)))
        const perOf = (w) => Math.max(16, Math.floor((w * spread - 104) / 7.7))
        const head = { hasHead: true, ...face(myId), name: 'You', count: String(mine.length) }
        specs.forEach((x, i) => {
          const per = perOf(x[1])
          const top = i === 0 ? head : {}
          if (x[0] === 'their') {
            // He looks at their conversation here: it is read like the one he opens big.
            follow(x[2])
            // A column that would open while he drags stands before the other people's.
            if (s.drag && !sideCols.some((col) => col.isNew)) sideCols.push({ ...plainCol, isCol: false, isNew: true, endCls: 'gap' + (s.over === 'new' ? ' on' : ''), over: overAt('new'), drop: dropAt('new') })
            sideCols.push({ ...plainCol, hasHead: true, ...face(x[2]), count: String(theirOnes(x[2]).length), ml: sideCols.length ? '12px' : '0', pl: sideCols.length ? '12px' : '0', line: sideCols.length ? '1px solid $hair' : '0', flex: '1 0 312px', minW: '312px', cards: [theirSide(x[2])] })
            return
          }
          if (x[0] === 'lead') sideCols.push({ ...plainCol, ...top, ml: '0', flex: '1.35 0 388px', minW: '388px', pd: crew.length ? '8px 0 8px 8px' : '8px', bw: crew.length ? '1px 0 1px 1px' : '1px', br: crew.length ? '10px 0 0 10px' : '10px', cards: [sideCard(lead, per)] })
          else if (x[0] === 'crew') {
            const end = crew[crew.length - 1] === x[2][0]
            sideCols.push({ ...plainCol, ml: '0', flex: '1 0 288px', minW: '288px', pd: end ? '42px 8px 8px 10px' : '42px 0 8px 10px', bw: end ? '1px 1px 1px 0' : '1px 0', br: end ? '0 10px 10px 0' : '0', branch: true, trunkW: end ? '0' : '100%', cards: [sideCard(x[2][0], per)] })
          } else sideCols.push({ ...plainCol, ...top, ml: i ? '10px' : '0', cards: x[2].map((a) => sideCard(a, per)), hasEnd: !!s.drag, endCls: 'gap' + (s.over === 'end:' + x[3] ? ' on' : ''), over: overAt('end:' + x[3]), drop: dropAt('end:' + x[3]) })
        })
        if (s.drag && !sideCols.some((col) => col.isNew)) sideCols.push({ ...plainCol, isCol: false, isNew: true, endCls: 'gap' + (s.over === 'new' ? ' on' : ''), over: overAt('new'), drop: dropAt('new') })
        if (!sideCols.length) sideCols.push({ ...plainCol, ...head, ml: '0' })
      }

      // the head
      const on = [task.maker].concat(task.people.filter((p) => p !== task.maker))
      const names = on.map((pid, i) => face(pid).name + (i === 0 ? ', who made it' : ''))
      const stWord = archived ? 'Archived' : c && c.state === 'limit' ? 'Used up' + (until ? ' · back ' + until : '') : c && c.state === 'failed' ? 'It did not finish' : c && c.state === 'stopped' ? 'Stopped'
        : task.state === 'pause' ? 'Paused' : task.state === 'done' ? 'Done' : task.state === 'todo' ? 'Not started' : ''
      const badge = reading ? '' : asks || crewAsk ? 'Approve' : (c && c.state === 'asks') || offer || quest ? 'Asks' : ''
      // In front of somebody else's conversation the head says where the task stands, not where his agent does.
      const taskWord = archived ? 'Archived' : task.state === 'pause' ? 'Paused' : task.state === 'done' ? 'Done' : task.state === 'todo' ? 'Not started' : ''
      const readsWho = reading ? face(reading) : null
      const readsAway = !!reading && awayOf(reading)
      // His own box: not while he reads somebody else's agents.
      const front = canWrite && !reading
      const file = s.file
      const mode = want.mode

      // ---- the chat of the task: the people on it, what they said and sent. The hub gives it only to them. ----
      const tab = s.tab
      const wasCut = !!c && !!c.cut && c.state === 'stopped' && canWrite
      const isRaw = tab === 'work' && s.view === 'raw' && !!c && !reading
      const pickTab = (to) => () => {
        if (to === 'work') { this.setState({ tab: 'work', pop: '' }); return }
        hubActions.openTaskChat(group.id, task.id).then(() => this.setState({ tab: to, pop: '', drop: false })).catch(failed)
      }
      const told = h.messages[task.id] || []
      const openSent = (f, from) => (e) => { quiet(e); this.setState({ file: { name: f.name, hub: f.id, size: f.size, from }, pop: '' }) }
      const talk = told.map((m) => {
        const by = face(m.from)
        return {
          cls: '', ...by, who: by.name, at: clock(m.at), hasText: !!m.text, text: m.text, shared: !!m.shared, model: m.shared ? m.shared.model : '', answer: m.shared ? md(m.shared.text) : '',
          hasFiles: m.files.length > 0, files: m.files.map((f) => ({ name: f.name, label: 'Open ' + f.name, open: openSent(f, m.from) })),
        }
      })
      // The files of the task, the newest first: what was sent in its chat, what he gave the agent in front, and what
      // that agent wrote. The last two lie on this computer, so only he sees them here; the hub is told nothing of them.
      // With another agent of his in front they are that agent's; what was sent in the chat stays.
      const sent = told.flatMap((m) => m.files.map((f) => {
        const by = face(m.from)
        return { at: m.at, row: { ...by, byAgent: false, byPerson: true, who: by.name, name: f.name, at: clock(m.at), label: f.name + ', from ' + by.name + ', ' + longWhen(m.at), open: openSent(f, m.from) } }
      }))
      // A lead stands for its agents: with it in front, what they were given and wrote is there too.
      const shown = c ? mine.filter((x) => x.id === c.id || (onLead && below(x))) : mine
      const given = shown.flatMap((x) => givenIn(n.items[x.id] || []).map((g) => {
        const by = face(myId)
        return { at: g.at, row: { ...by, byAgent: false, byPerson: true, who: by.name, name: base(g.path), at: clock(g.at), label: base(g.path) + ', from you to ' + (x.model || 'Agent') + ', ' + longWhen(g.at), open: openFile(g.path, x.id) } }
      }))
      const made = shown.flatMap((x) => writtenIn(n.items[x.id] || [], x.model || 'Agent').map((w) => (
        { at: w.at, row: { byAgent: true, byPerson: false, bg: 'none', fg: 'inherit', mark: '', who: w.who, name: base(w.path), at: clock(w.at), label: base(w.path) + ', from ' + w.who + ', ' + longWhen(w.at), open: openFile(w.path, x.id) } })))
      const days = byDay(sent.concat(given, made))
      const addTalk = async (list) => {
        this.setState({ drop: false })
        for (const f of list) {
          if (f.size > 50 * 1024 * 1024) { say(f.name + ': a file can have up to 50 MB'); continue }
          if (!f.size) { say(f.name + ': that file is empty'); continue }
          try {
            const kept = await hubActions.keep(f)
            this.addToUnsent(1, 'chips', kept)
          } catch (err) { say(f.name + ': ' + (err && err.message ? err.message : 'it did not go up')) }
        }
      }
      const canSay = s.words.trim().length > 0 || s.chips.length > 0
      const sayIt = () => {
        if (!canSay || this.saying) return
        this.saying = true
        const words = s.words.trim()
        const chips = s.chips
        this.setState({ words: '', chips: [] })
        hubActions.send(task.id, words, chips.map((x) => x.id)).catch((err) => { failed(err); this.setState({ words, chips }) }).finally(() => { this.saying = false })
      }
      return {
        ...rest,
        title: task.title, groupHref: '#/group/' + group.id, groupMark: tileOf(group, '$pick').mark, groupTile: tileOf(group, '$pick').tile, groupName: group.name,
        headIsFace: !reading && !!model, headWho: model, headFace: c ? faceOf(c) : '', hasBadge: !!badge, badge, hasWord: !badge && !!(reading ? taskWord : stWord), stWord: reading ? taskWord : stWord,
        headIsPerson: !!reading, headBg: readsWho ? readsWho.bg : 'none', headFg: readsWho ? readsWho.fg : 'inherit', headMark: readsWho ? readsWho.mark : '',
        faces: on.map((pid, i) => ({ ...face(pid), made: i === 0, hasDot: !!personOf(pid), dot: dotOf(personOf(pid)?.status, pid === myId || !!personOf(pid)?.online) })), facesLabel: 'On this task: ' + (names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]),
        tabs: [['Work', 'work'], ['Chat', 'talk'], ['Files', 'files']].map((v) => ({ label: v[0], on: tab === v[1] ? 'true' : 'false', pick: pickTab(v[1]) })),
        isWork: tab === 'work', inChat: tab === 'work' && !inSide, inSide, sideCols, inTalk: tab === 'talk', inFiles: tab === 'files',
        talk, days, talkDraft: s.words, typeTalk: (e) => this.setState({ words: String(e.target.value) }),
        keyTalk: (e) => { if (e && e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) { e.preventDefault(); sayIt() } },
        talkH: Math.min(6, s.words.split('\n').length) * 21 + 21 + 'px', canSay, say: sayIt,
        hasTalkAtts: s.chips.length > 0, talkAtts: s.chips.map((x) => ({ name: x.name, offLabel: 'Take ' + x.name + ' out', off: () => this.setState({ chips: s.chips.filter((y) => y.id !== x.id) }) })),
        addTalkFile: async () => addTalk(await pickFiles()),
        views: [['chat', 'Conversation', 'M4 5h16v14H4zM14.5 5v14'], ['side', 'Side by side', 'M4 5h16v14H4zM9.3 5v14M14.7 5v14'], ['raw', 'Terminal', 'M4 5h16v14H4zM7.5 10l2.5 2-2.5 2M12.5 14.5h4']].map((v) => ({ name: v[1], tip: v[0] === 'side' ? undefined : v[1], d: v[2], on: (['side', 'raw'].includes(s.view) ? s.view : 'chat') === v[0] ? 'true' : 'false',
          // A press on "Side by side" while the agents already stand side by side opens the two ways and holds them open.
          // The terminal is his own agent's: it takes him back from somebody else's conversation.
          set: () => this.setState(v[0] === 'side' && s.view === 'side' ? { ways: s.ways === 'held' ? false : 'held', pop: '' } : { view: v[0], pop: '', ways: false, ...(v[0] === 'raw' ? { reading: '' } : {}) }),
          // Over "Side by side" the two ways stand to be pressed: the one he presses holds for this task from then on.
          enter: () => { if (v[0] === 'side' && !s.ways) this.setState({ ways: 'over' }) }, leave: () => { if (s.ways === 'over') this.setState({ ways: false }) }, hasWays: v[0] === 'side' && !!s.ways,
          ways: v[0] !== 'side' ? [] : WAYS.map((w) => ({ name: w[1], scr: w[2], on: way === w[0] ? 'true' : 'false', pick: (e) => { quiet(e); keptCols.delete(pr.task); const kept = Object.entries({ ...(n.settings.sideWays || {}), [pr.task]: w[0] }).slice(-200); actions.settings({ sideWays: Object.fromEntries(kept) }); this.setState({ view: 'side', pop: '', ways: false }) } })) })),
        // The plain terminal of the agent in front: the same conversation, printed line by line.
        isRaw, raw: isRaw ? rawOf(items, c.state === 'limit' ? 'Its subscription is used up.' : '') : [],
        // Where somebody else's conversation would be when no Branchy of theirs answered: one sentence, nothing invented.
        hasAbout: reading ? readsAway : !isRaw && items.length === 0 && !!task.about, aboutText: reading ? awayLine(reading) : createElement('span', { style: { whiteSpace: 'pre-wrap' } }, task.about),
        turns: reading ? (readsAway ? [] : theirTurns(reading, false)) : isRaw ? [] : turns, card: reading ? noCard : card, lim: reading ? noLim : lim,
        kept: !c || reading ? [] : c.queue.map((q) => ({ text: queuedText(q), drop: () => actions.takeQueued(c.id, q.id, false).catch(failed), now: () => actions.takeQueued(c.id, q.id, true).catch(failed) })),
        hasPlan: !reading && (work || asks) && !!lastTurn && (lastTurn.plan || []).length > 0, plan: !reading && (work || asks) && lastTurn ? (lastTurn.plan || []).map(planRow) : [],
        hasLives: lives.length > 0, lives, liveDiffOpen: false, liveDiff: [],
        hasMore: restLive.length + theirRest.length > 0, moreWord: '+' + (restLive.length + theirRest.length), moreLabel: reading ? theirRest.length + ' more of ' + readsWho.name + '’s agents at work' : restLive.length + ' more of your agents at work', moreS: s.pop === 'more' ? 'true' : 'false', toggleMore: toggle('more'),
        moreList: reading ? theirRest.map((one) => ({ who: one.name, face: one.a.face || 'think', word: one.a.word || 'Thinking…', step: '' })) : restLive.map((x) => ({ who: x.model || 'Agent', face: faceOf(x), word: x.word || 'Thinking…', step: x.step })),
        addOpen: s.pop === 'add', addS: s.pop === 'add' ? 'true' : 'false', toggleAdd: canWrite ? toggle('add') : () => say(archived ? 'This task is archived' : viewer ? 'A viewer only looks' : 'You are not on this task'), addAgent,
        // Before the first message: "Lead" as a switch and, when it is on, which models the lead may bring in and whether it asks first.
        canLead: !c && front && !!model, leadOn: !c && s.leads, leadS: s.leads ? 'true' : 'false', leadLabel: model ? model + ' leads other agents' : 'Lead', flipLead: () => this.setState({ leads: !s.leads, pop: '' }),
        mayOpen: s.pop === 'may', mayS: s.pop === 'may' ? 'true' : 'false', toggleMay: toggle('may'), mayCount: String(mayOn.length),
        mayGroups: mayAll.reduce((list, o) => (list.includes(o.sub) ? list : list.concat(o.sub)), []).map((of) => {
          const m = meterOf(of)
          return { name: m.sub, isLocal: m.isLocal, hasUse: m.hasMeter, use: m.use, useW: m.useW,
            rows: mayAll.filter((o) => o.sub === of).map((o) => {
              const on = mayOn.includes(o)
              return { name: o.model, on: on ? 'true' : 'false', fg: on ? '$t1' : '$t2', ...tickLook(on), flip: () => this.setState({ may: (on ? mayOn.filter((x) => x !== o) : mayOn.concat(o)).map(mayKey) }) }
            }) }
        }),
        newWays: [['ask', 'Ask me each time'], ['auto', 'Add without asking']].map((w) => ({ name: w[1], on: (asksFirst ? 'ask' : 'auto') === w[0] ? 'true' : 'false', set: () => this.setState({ newWay: w[0] }) })),
        // Branchy was closed under the agent in front: nothing goes on by itself, he says whether it does.
        cutOpen: wasCut && !reading, cutWho: model, cutLine: !wasCut ? '' : c.cut === 'wait' ? 'Its subscription is back' : 'Interrupted while it worked', cutLabel: !wasCut ? '' : c.cut === 'wait' ? 'The subscription of ' + model + ' is back' : model + ' was interrupted while it worked',
        cutStop: () => actions.change(c.id, { cut: '' }).catch(failed), cutGo: () => actions.goOn(c.id).catch(failed),
        isStopped: !reading && !!c && c.state === 'stopped' && !wasCut, stopWho: model, stopCls: 'wkin',
        // Under somebody else's conversation there is no box: a line says whose agents these are.
        canWrite: front, isRead: !front, readLine: reading ? (readsAway ? '' : readLineOf(reading)) : readLine,
        // The agents of the lead he asks it about stand in the box as chips, with the files.
        hasChips: (onLead && about.length > 0) || s.files.length > 0,
        chips: onLead ? about.map((name) => ({ who: name, cls: '', label: 'About ' + name, offLabel: 'Take ' + name + ' out of the message', off: () => setAbout(about.filter((x) => x !== name)) })) : [],
        atts: s.files.map((f) => ({ name: f.name, offLabel: 'Take ' + f.name + ' out of the message', off: () => this.setState({ files: s.files.filter((x) => x !== f) }) })),
        addFile: async () => addFiles(await pickFiles()),
        askHint: !model ? 'Message…' : items.length ? 'Message ' + model + '…' : 'First message to ' + model + '…',
        draft: s.draft, typeDraft: (e) => this.setState({ draft: String(e.target.value) }),
        ...(() => { const parts = front && mayUse && !s.pop ? skillParts(n.skills, s.draft, (words) => this.setState({ draft: words })) : []; return { slashOpen: parts.length > 0, slashParts: parts } })(),
        keyDraft: (e) => boxKey(e, s.draft, (text) => this.setState({ draft: text }), send),
        boxH: Math.min(6, lines) * 21 + 13 + 'px',
        hasModel: !!model, model, modelOpen: s.pop === 'model', modelS: s.pop === 'model' ? 'true' : 'false', toggleModel: toggle('model'), pickModel,
        mode, modeFg: mode === 'Bypass permissions' ? '#f27f7f' : '$t3', modeOpen: s.pop === 'mode', modeS: s.pop === 'mode' ? 'true' : 'false', toggleMode: toggle('mode'),
        modes: MODES.map((m) => ({ name: m[0], what: m[1], fg: m[0] === 'Bypass permissions' ? '#f27f7f' : '$t1', on: mode === m[0] ? 'true' : 'false', picked: mode === m[0], set: setMode(m[0]) })),
        canStop: !reading && (work || asks || crewBusy), stop: () => actions.stop(c.id).catch(failed), canGo: !reading && (halted || stoppedCrew) && !typed && !wasCut, goOn,
        canSend: !reading && typed, sendCls: card.show || lim.show ? 'b line msgin' : 'b main msgin', send,
        parts,
        anyOpen: !!s.pop || s.ways === 'held', closeAll: () => this.setState({ pop: '', ways: false }),
        takeOpen: !!taking, takeWho: taking ? taking.model || 'Agent' : '', takeTitle: s.del ? 'Delete ' + (taking ? taking.model || 'Agent' : '') + '?' : 'Take ' + (taking ? taking.model || 'Agent' : '') + ' off this task?', takeWord: s.del ? 'Delete' : 'Take off', closeTake: () => this.setState({ take: '' }),
        // He stays on the task: the conversation that leaves it is no place of the task any more.
        takeYes: () => { this.setState({ take: '' }); if (!taking) return; if (c && taking.id === c.id) go('task', pr.task, pr.group); if (s.del) deleteAgent(taking).then(() => say((taking.model || 'The agent') + ' is deleted. The files in its folder stay')).catch(failed); else takeOff(taking).then(() => say('“' + taking.title + '” stays among your terminals')).catch(failed) },
        // A file is either one of his conversation's folder (read through the node) or one sent in the task's chat (read from the hub).
        hasFile: !!file && (!!file.hub || !!file.conv), fileName: file ? file.name : '', fileSize: file && file.hub ? sizeWord(file.size) : '',
        fileFrom: !file ? '' : (file.hub && file.from !== myId ? face(file.from).name : 'You') + ' in ' + task.title, fileLook: '', fileText: '',
        fileSrc: !file ? '' : file.hub ? hubActions.fileUrl(file.hub) : file.conv ? fileUrl(file.conv, file.path) : '', fileWhere: file && !file.hub && file.conv ? 'conv:' + file.conv + ':' + file.path : '',
        closeFile: () => this.setState({ file: null }),
        chgOpen: !!chg, chgFiles: chg ? chg.files : [], chgPick: chg ? chg.pick : '', chgWhere: chg ? chg.where : '', closeChg: () => this.setState({ chg: null }),
        openChanged: (path) => openFile(path, chg ? chg.conv : '')(),
        fileOver: (e) => { if (tab === 'files' || (tab === 'work' && !front)) return; const t = e && e.dataTransfer && e.dataTransfer.types; if (!t || !Array.from(t).includes('Files')) return; if (e.preventDefault) e.preventDefault(); if (!s.drop) this.setState({ drop: true }) },
        fileLeave: (e) => { if (s.drop && !(e && e.relatedTarget)) this.setState({ drop: false }) },
        // Ctrl+V with a picture or a file copied. Side by side each box takes its own (see the cards).
        filePaste: (e) => { if (tab === 'files' || (tab === 'work' && (!front || inSide))) return; const list = pasted(e); if (list.length) (tab === 'talk' ? addTalk : addFiles)(list) },
        fileDrop: (e) => { if (!s.drop) return; if (e && e.preventDefault) e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length) (tab === 'talk' ? addTalk : addFiles)([...e.dataTransfer.files]); else this.setState({ drop: false }) },
        isDrop: !!s.drop,
      }
    }
  }
