// @ts-nocheck
// A group, for real. The picture is the canvas's T3Group; the group, its people and what is said in it come from the hub.
// Props: group (its id; empty when he makes his first one), start ("new" opens New group, "setup" opens Set up).
// The right side of the chat lists who is online, everyone's agents that work this moment (as the hub knows them), his
// own agents that wait for him (Asks, Approve, Replied) and, folded, those whose answer he has opened ("Seen").
// Built: the tasks (made, moved to paused, done or archived, brought back, deleted, opened), with the agents the people
// on them put there as the hub knows them: the model, where it stands, one word, tokens and time; the chat with files,
// replies, thumbs and pins; the people with their roles; inviting by tag and taking an invitation back; the set-up; a
// new group; a picture of the group's own, the code to join, and the agents chosen while a task is made. Agents in a
// group (the Agents tab) and inviting by e-mail are drawn on the canvas and not built yet: they say so, and nothing of
// them is shown with made-up data.
import { callActions } from './calling'
import { holdUnsent } from './drafts'
import { clock, dayLine, faceOf, longWhen, shortWhen, subName, whoOf, withStores, wordOf } from './base'
import { pasted, pickFiles, sizeWord, squareOf } from './files'
import { AGENTS_MOST, GIVEN_ROLES, MAKERS, ROLE_NOTES, SIGNS, SIGN_NAMES, codeWord, filled, lookOf, peopleWord, pictureOfGroup, runs, sized, sorted } from './groups'
import { startsWith } from './Home.dc'
import { hub } from './hub'
import { hubActions } from './hubClient'
import { md } from './Markdown'
import { go, notBuilt, say } from './nav'
import { actions, node } from './node'
import { circleOf, dotOf } from './Rail.dc'
import { STAND_WORDS, agentsOf, allowedIn, hrefOf, putNow, timeWord, tokWord } from './tasks'

const THUMB = '👍'
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const stop = (e) => { if (e && e.stopPropagation) e.stopPropagation() }
/** The messages of the chat, when the chat is what shows. */
const flowOf = () => document.querySelector('main div.scroll')

// The parts of the list, in the order the canvas lists them. A task is at work from when somebody writes to their
// agent on it; "Waiting for you" is a task at work where an agent of his own asks him something.
const TASK_STATES = [['ask', 'Waiting for you'], ['work', 'Working'], ['pause', 'Paused'], ['todo', 'Not started'], ['done', 'Done'], ['arch', 'Archived']]
const TASK_NAME = { work: 'Working', pause: 'Paused', todo: 'Not started', done: 'Done', arch: 'Archived' }
const TASK_WORD = { work: 'working', pause: 'paused', todo: 'not started', done: 'done', arch: 'archived' }
/** What the face of an agent does, from where the hub says it stands. */
const agentFace = (a) => (a.state === 'working' ? a.face || 'think' : a.state === 'asks' ? 'ask' : a.state === 'stopped' ? 'stop' : a.state === 'limit' || a.state === 'failed' ? 'rest' : '')
/** Where a line can be dragged to. */
const TASK_TARGETS = ['pause', 'done', 'arch']
const TASK_TAGS = ['Build', 'Design', 'Test', 'Text', 'Data', 'Bug']
const TASK_GLYPHS = {
  ask: { ring: '$red', dash: 'none', disc: 'none', d: 'M7 4.2v3.2M7 9.7v.1', fill: 'none', line: '$red' },
  work: { ring: '$green', dash: 'none', disc: 'none', d: 'M7 3.5a3.5 3.5 0 010 7z', fill: '$green', line: 'none' },
  pause: { ring: '$t4', dash: 'none', disc: 'none', d: 'M5.7 5v4M8.3 5v4', fill: 'none', line: '$t4' },
  todo: { ring: '$t4', dash: '1.4 2.3', disc: 'none', d: '', fill: 'none', line: 'none' },
  done: { ring: '$t3', dash: 'none', disc: '$t3', d: 'M4.6 7.2l1.7 1.7 3.1-3.6', fill: 'none', line: '$lift' },
}

// A kit used for a new task: what the task says about itself (the hub takes 2000 characters), and its agents with the
// subscription each runs on (one kept without a subscription takes the first of his that has the model).
const aboutOfKit = (kit) => [kit.what, kit.tasks.length ? 'Tasks it starts with:\n' + kit.tasks.map((t) => '- ' + t).join('\n') : ''].filter(Boolean).join('\n\n').slice(0, 2000)
const agentsOfKit = (kit) =>
  kit.agents
    // k is its place in the kit: a kit may have the same model more than once, each with its own prompt.
    .map((a, k) => ({ model: a.model, k, acct: a.account || (node.getState().subscriptions.find((sub) => sub.models.some((m) => m.on && m.name === a.model)) || { id: '' }).id }))

export default (DCLogic) =>
  class RealGroup extends withStores(DCLogic) {
    mounted() {
      this.stick = true
      this.onFocus = () => this.seen()
      window.addEventListener('focus', this.onFocus)
      this.start()
      setTimeout(() => {
        this.follow()
        const box = document.querySelector('main textarea')
        if (box && !(this.state && (this.state.ng || this.state.setup))) box.focus()
      }, 0)
    }

    unmounted() {
      window.removeEventListener('focus', this.onFocus)
      clearTimeout(this.typingTimer)
      if (this.flow && this.onScroll) this.flow.removeEventListener('scroll', this.onScroll)
    }

    /** Keeps the newest message in sight while he is at the end of the chat. */
    follow() {
      if (!this.inChat) return
      const flow = flowOf()
      if (flow && flow !== this.flow) {
        if (this.flow && this.onScroll) this.flow.removeEventListener('scroll', this.onScroll)
        this.flow = flow
        this.onScroll = () => { this.stick = flow.scrollHeight - flow.scrollTop - flow.clientHeight < 90 }
        flow.addEventListener('scroll', this.onScroll)
        this.stick = true
      }
      if (flow && this.stick) flow.scrollTop = flow.scrollHeight
    }

    /** Fetches what was said, once the hub is there. */
    start() {
      const id = this.props.group
      if (!id || this.opened === id || hub.getState().state !== 'signedIn') return
      this.opened = id
      this.old = null
      hubActions.open(id)
      hubActions.openTasks(id)
    }

    /** What stands in front of him counts as read, while he looks at the chat. */
    seen() {
      const group = hub.getState().groups.find((g) => g.id === this.props.group)
      if (!group || !group.unread || !this.inChat || !document.hasFocus() || this.readAt === group.lastAt) return
      this.readAt = group.lastAt
      hubActions.read(group.id)
    }

    /** What he writes here and does not send stays with this chat, for the account that wrote it. */
    unsentAt() {
      const me = hub.getState().me
      const id = (this.props || {}).group
      return [[me && id ? me.id + ':group:' + id : '', ['draft', 'chips', 're']]]
    }

    updated() {
      this.start()
      this.seen()
      const h = hub.getState()
      // The group went (he left, was taken out, or it was deleted): there is nothing to stand on here.
      if (h.state === 'signedIn' && this.had && !h.groups.some((g) => g.id === this.props.group) && !this.left) {
        this.left = true
        go('groups')
      }
      this.follow()
    }

    async addFiles(list) {
      for (const file of list) {
        if (file.size > 50 * 1024 * 1024) { say(file.name + ': a file can have up to 50 MB'); continue }
        if (!file.size) { say(file.name + ': that file is empty'); continue }
        try {
          const kept = await hubActions.keep(file)
          this.addToUnsent(0, 'chips', kept)
        } catch (e) {
          say(file.name + ': ' + e.message)
        }
      }
    }

    renderVals() {
      const pr = this.props || {}
      const id = pr.group || ''
      const h = hub.getState()
      // He came from a kit's "Use in a new task": the dialog for a new task stands open, filled from the kit.
      const kitId = String(pr.start || '').startsWith('kit:') ? String(pr.start).slice(4) : ''
      const kit = kitId ? node.getState().kits.find((k) => k.id === kitId) : null
      const s = {
        tab: 'tasks', info: false, prof: '', profAt: null, roleOpen: '', emoji: false, pinsOpen: false, lit: '', litN: 0, shutParts: [], seenOpen: false, pfTab: 'tasks',
        whose: 'all', arch: false, menu: '', tinfo: '', popUp: false, del: '', delName: '', dragId: '', dragOver: '', dragX: 0, dragY: 0, dragW: 0, dragH: 0,
        dlg: false, pick: '', nq: '', tq: '', nTitle: '', nAbout: '', nPeople: [], nTag: 'Build', tags: [],
        draft: '', chips: [], re: '', drop: false, file: null,
        inv: false, invName: '', invRole: 'Contributor',
        setup: pr.start === 'setup', sd: null, suPic: null, shake: 0,
        ng: pr.start === 'new', ngName: '', ngSign: 'a', ngPic: null, ngAbout: '', ngPeople: [], ngRole: 'Contributor', ngPick: false, ngq: '',
        ...(kit ? { dlg: true, nKit: kit.id, nTitle: kit.name, nAbout: aboutOfKit(kit), nAgents: agentsOfKit(kit) } : { nKit: '' }),
        ...(this.state || {}),
      }
      const noop = () => {}
      const fail = (e) => say(e.message)
      const me = h.me
      const myId = me ? me.id : ''
      const group = h.groups.find((g) => g.id === id)
      if (group) this.had = true
      this.inChat = !!group && s.tab === 'chat'
      const name = group ? group.name : ''
      const members = group ? group.members : []
      const iRun = !!group && runs(group.role)
      const personOf = (pid) => (me && pid === myId ? me : h.people.find((p) => p.id === pid))
      const nameOf = (pid) => personOf(pid)?.name ?? 'Someone who left'
      const isOn = (pid) => !!personOf(pid)?.online
      const roleOf = (pid) => (group && group.roles[pid]) || 'Contributor'
      const face = (pid) => {
        const mine = pid === myId
        const called = nameOf(pid)
        return { name: called, ...circleOf(pid, called, mine) }
      }
      const shut = { info: false, prof: '', roleOpen: '', emoji: false, pinsOpen: false, menu: '', tinfo: '' }

      /** Where a pop-up about a person opens: beside what was pressed. */
      const openProf = (pid, from) => (e) => {
        if (!members.includes(pid)) return
        const el = e && e.currentTarget
        const root = el && el.closest ? el.closest('main')?.parentElement : null
        let at = null
        if (root && el.getBoundingClientRect) {
          const a = el.getBoundingClientRect()
          const b = root.getBoundingClientRect()
          const k = b.width && root.offsetWidth ? b.width / root.offsetWidth : 1
          const tall = root.offsetHeight || 900
          const top = Math.max(60, Math.min(tall - 170, Math.round((a.top - b.top) / k) + (from === 'list' ? 32 : 0)))
          at = from === 'side' ? { left: 'auto', right: Math.round((b.right - a.left) / k) + 8 + 'px', top: top + 'px', from: 'top right' }
            : { left: Math.round((a.left - b.left) / k) + (from === 'msg' ? 38 : 0) + 'px', right: 'auto', top: top + 'px', from: 'top left' }
        }
        this.setState({ ...shut, prof: s.prof === pid ? '' : pid, profAt: at, pfTab: 'tasks' })
      }
      /** Opens the conversation of the two; it is made when they had none. */
      // "Message" opens the conversation of two with somebody; "Call" opens it and calls them there.
      const write = (pid, calls) => async () => {
        const to = (chat) => { go('person', chat); if (calls) callActions.start(chat) }
        const direct = h.chats.find((c) => c.kind === 'direct' && c.members.includes(pid))
        if (direct) return to(direct.id)
        const other = personOf(pid)
        if (!other) return
        try {
          const made = await hubActions.add(other.tag)
          to(made.id)
        } catch (e) {
          say(e.message)
        }
      }

      // ---- the chat ----
      const all = (id && h.messages[id]) || []
      // What was there when he opened it stands still; what comes after comes in softly.
      if (!this.old && id && h.messages[id]) this.old = new Set(all.map((m) => m.id))
      const old = this.old || new Set()
      const openFile = (f, from, at) => () => this.setState({ ...shut, file: { ...f, from, at } })
      const lineOf = (m) => (m.text ? m.text : m.shared ? 'a shared answer' : m.files.length ? m.files[0].name : '')
      // A note of the hub ("Lena joined") stands as a line of that person, without their name said twice.
      const noteText = (m) => { const called = nameOf(m.from); return m.text.indexOf(called + ' ') === 0 ? m.text.slice(called.length + 1) : m.text }
      const msgs = all.map((m, i) => {
        const likes = (m.reactions && m.reactions[THUMB]) || []
        const mine = likes.includes(myId)
        const answered = m.replyTo ? all.find((x) => x.id === m.replyTo) : null
        const text = m.note ? noteText(m) : m.text
        const before = all[i - 1]
        const pinned = !!m.pinned
        return {
          ...face(m.from), who: nameOf(m.from), time: clock(m.at), text, hasText: text.length > 0,
          hasRe: !!answered, re: answered ? nameOf(answered.from) + ': ' + lineOf(answered) : '',
          newDay: !before || !sameDay(before.at, m.at), dayLong: dayLine(m.at),
          cls: 'msg' + (old.has(m.id) ? '' : ' msgin') + (s.lit === m.id ? (s.litN % 2 ? ' lit' : ' litb') : ''),
          open: openProf(m.from, 'msg'), openLabel: 'About ' + nameOf(m.from),
          // An answer of an agent its owner shared from a task. Files it names lie on its owner's computer: they stay words here.
          shared: !!m.shared, model: m.shared ? m.shared.model : '', from: m.shared ? m.shared.from : '', answer: m.shared ? md(m.shared.text) : '',
          hasFiles: m.files.length > 0, files: m.files.map((f) => ({ name: f.name, label: 'Open ' + f.name, open: openFile(f, m.from, m.at) })),
          hasLikes: likes.length > 0, likes: String(likes.length), mine: mine ? 'true' : 'false', likeCls: 'tog', likeLabel: likes.length + (likes.length === 1 ? ' thumb' : ' thumbs') + (mine ? (likes.length === 1 ? ', yours' : ', one is yours') : ''),
          like: () => { if (!m.note) hubActions.react(id, m.id, THUMB).catch(fail) },
          reply: () => { if (m.note) return; this.setState({ re: m.id }); const box = document.querySelector('main textarea'); if (box) box.focus() },
          isPinned: pinned, pinned: pinned ? 'true' : 'false', pinLabel: pinned ? 'Take the pin off' : 'Pin this message', pinTip: pinned ? 'Unpin' : 'Pin', pinFg: pinned ? '$t1' : '$t4', pinFill: pinned ? 'currentColor' : 'none',
          pin: () => { if (!m.note) hubActions.pin(id, m.id, !pinned).catch(fail) },
        }
      })
      // Pinned messages stand by the age of the message, the newest first; the bar shows the first.
      const pinList = all.filter((m) => m.pinned).sort((a, b) => b.at - a.at)
      const goTo = (m) => () => {
        this.setState({ ...shut, lit: m.id, litN: s.litN + 1 })
        const at = all.findIndex((x) => x.id === m.id)
        setTimeout(() => {
          const flow = this.flow
          const row = flow ? flow.querySelectorAll('.msg')[at] : null
          if (!row) return
          // Only the chat moves: asking the browser to bring the line into view would also shift the window's frame.
          const a = row.getBoundingClientRect()
          const b = flow.getBoundingClientRect()
          const k = b.height && flow.offsetHeight ? b.height / flow.offsetHeight : 1
          this.stick = false
          flow.scrollTop += (a.top - b.top - (b.height - a.height) / 2) / k
        }, 0)
      }

      // who is writing: told by the hub with its own clock, so counted here from when it was told
      const now = Date.now()
      let soonest = 0
      this.typing = this.typing || {}
      const last = all.length ? all[all.length - 1] : null
      const writing = members.filter((pid) => {
        if (pid === myId) return false
        const told = (group && group.typing && group.typing[pid]) || 0
        let known = this.typing[pid]
        if (told && (!known || known.told !== told)) known = this.typing[pid] = { told, until: now + 6000 }
        // What they were writing has arrived: the hub said "until" six seconds after it saw them write.
        if (known && last && last.from === pid && last.at >= known.told - 6000) known.until = 0
        const until = known ? known.until : 0
        if (until > now && (!soonest || until < soonest)) soonest = until
        return until > now
      }).map(nameOf)
      clearTimeout(this.typingTimer)
      if (soonest) this.typingTimer = setTimeout(() => this.forceUpdate(), soonest - now + 50)
      const typingText = writing.length > 3 ? 'Several people are writing' : writing.length > 1 ? writing.slice(0, -1).join(', ') + ' and ' + writing[writing.length - 1] + ' are writing' : (writing[0] || '') + ' is writing'

      // the box he writes in: as high as its lines, up to six; Enter sends, Shift+Enter breaks the line
      const draft = String(s.draft)
      const draftLines = draft.split('\n').reduce((sum, l) => sum + Math.max(1, Math.ceil(l.length / 100)), 0)
      const reMsg = s.re ? all.find((m) => m.id === s.re) : null
      const canSay = !!group && (draft.trim().length > 0 || s.chips.length > 0)
      const send = () => {
        if (!canSay || this.sending) return
        this.sending = true
        this.stick = true
        hubActions.send(id, draft.trim(), s.chips.map((c) => c.id), reMsg ? reMsg.id : '')
          .then(() => this.setState({ draft: '', chips: [], re: '' }))
          .catch(fail)
          .finally(() => { this.sending = false })
      }
      const typeDraft = (e) => {
        const text = String(e && e.target ? e.target.value : '')
        this.setState({ draft: text })
        if (group && text.trim() && (!this.toldTyping || Date.now() - this.toldTyping > 3000)) { this.toldTyping = Date.now(); hubActions.typing(id) }
      }
      const dragsFile = (e) => { const types = e && e.dataTransfer && e.dataTransfer.types; return !!types && Array.from(types).includes('Files') }

      // the right column of the chat: who is here, the agents at work, what waits for him, who is not here, and
      // the agents of his whose answer he has opened
      const sidePerson = (on) => (pid) => ({ ...face(pid), op: on ? '1' : '.45', nameFg: on ? '$t2' : '$t4', role: roleOf(pid) === 'Contributor' ? '' : roleOf(pid), open: openProf(pid, 'side'), openLabel: 'About ' + nameOf(pid) })
      const partOf = (key, title, people, agents = [], big = false) => {
        // "Seen" is folded until he opens it; the others are open until he folds them.
        const open = key === 'seen' ? !!s.seenOpen : !s.shutParts.includes(key)
        const n = people.length + agents.length
        return {
          id: key, name: title, n, count: String(n), label: title + ', ' + n, plain: !big, big, h: big ? '32px' : '28px',
          digits: big ? String(Math.min(n, 9999)).split('').map((c) => ({ y: '-' + Number(c) * 1.5 + 'em' })) : [], plus: big && n > 9999,
          open, openS: open ? 'true' : 'false', turn: open ? 'rotate(90deg)' : 'rotate(0deg)', people, agents,
          fold: () => this.setState(key === 'seen' ? { seenOpen: !s.seenOpen } : { shutParts: open ? s.shutParts.concat(key) : s.shutParts.filter((x) => x !== key) }),
        }
      }
      const sideAgent = (model, task, look, href, word, dim) => ({ model, task, face: look, href, hasWord: !!word, word, cls: 'row', wrap: '', open: () => {}, op: dim ? '.6' : '1', label: model + ' on ' + task + (word ? ', ' + word.toLowerCase() : '') })
      const sideTasks = (id && h.tasks[id]) || []
      const titleOf = (taskId) => (sideTasks.find((t) => t.id === taskId) || { title: '' }).title
      // His own agents in this group, as this computer knows them. The hub is told nothing of what is asked here.
      const ownHere = node.getState().conversations.filter((c) => c.group === id && !!c.groupTask && c.groupAs === myId)
      // The agents that work this moment. His own as this computer knows them (the hub hears of an answer a
      // moment later, and one agent must not stand in two parts); everyone else's as the hub knows them:
      // the model, the task, what the face does.
      const busySide = ownHere.filter((c) => c.state === 'working').map((c) => sideAgent(whoOf(c), titleOf(c.groupTask) || c.title, faceOf(c), hrefOf(c), '', false))
        .concat(sideTasks.filter((t) => t.state === 'work').flatMap((t) => agentsOf(t).filter((a) => a.state === 'working' && !ownHere.some((c) => c.id === a.id))
          .map((a) => sideAgent(a.model, t.title, agentFace(a), '#/task/' + encodeURIComponent(t.id) + '/' + id, '', false))))
      // What waits for him: an agent of his that asks, or that answered and was not opened.
      const waitSide = ownHere.filter((c) => wordOf(c)).sort((a, b) => b.updatedAt - a.updatedAt).map((c) => sideAgent(whoOf(c), titleOf(c.groupTask) || c.title, c.state === 'replied' ? '' : faceOf(c), hrefOf(c), wordOf(c), false))
      // His agents that answered and whose answer he opened.
      const seenSide = ownHere.filter((c) => !wordOf(c) && c.state !== 'working' && (!!c.last || !!c.workedMs)).sort((a, b) => b.updatedAt - a.updatedAt).map((c) => sideAgent(whoOf(c), titleOf(c.groupTask) || c.title, 'rest', hrefOf(c), '', true))
      const sideParts = [
        partOf('on', 'Online', members.filter(isOn).map(sidePerson(true))),
        partOf('busy', 'Agents at work', [], busySide, true),
        partOf('wait', 'Waiting for you', [], waitSide),
        partOf('off', 'Offline', members.filter((pid) => !isOn(pid)).map(sidePerson(false))),
        partOf('seen', 'Seen', [], seenSide),
      ].filter((part) => part.n > 0)

      // ---- the people ----
      let y = 112
      const persons = members.map((pid) => {
        const role = roleOf(pid)
        const open = s.roleOpen === pid
        const on = isOn(pid)
        const mine = pid === myId
        const canRole = iRun && role !== 'Owner' && !mine
        const top = y + 37
        y += 33
        return {
          ...face(pid), id: pid, top, op: on ? '1' : '.45', hasDot: !!personOf(pid), dot: dotOf(personOf(pid)?.status, mine || on), nameFg: on ? '$t1' : '$t3', sub: mine ? 'you' : !on ? 'Offline' : personOf(pid)?.inCall ? 'In a call' : '', hasSub: mine || !on || !!personOf(pid)?.inCall, hasCount: false, count: '',
          open: openProf(pid, 'list'), openLabel: 'About ' + nameOf(pid),
          // Whether somebody has a subscription is theirs to know: nothing is said of it here.
          plans: [], noPlans: false,
          role, canRole, fixRole: !canRole, roleOpen: open && canRole, roleOpenS: open ? 'true' : 'false', roleLabel: 'Role of ' + nameOf(pid),
          toggleRole: () => this.setState({ ...shut, roleOpen: open ? '' : pid }),
          roles: ROLE_NOTES.map((r) => ({
            name: r[0], note: r[1], can: r[0] !== 'Owner', fixed: r[0] === 'Owner', on: r[0] === role ? 'true' : 'false', picked: r[0] === role,
            pick: () => { this.setState({ roleOpen: '' }); if (r[0] !== role) hubActions.role(id, pid, r[0]).catch(fail) },
          })),
          out: () => { this.setState({ roleOpen: '' }); hubActions.takeOut(id, pid).catch(fail) },
          canWrite: !mine, msgHref: '#', write: write(pid), work: [],
        }
      })
      const invited = (group ? group.invited : []).map((v) => ({
        name: v.name, sub: 'Invited as ' + (v.role || 'Contributor').toLowerCase(), mark: circleOf(v.id, v.name, false).mark, bg: circleOf(v.id, v.name, false).bg, ring: '0', op: '.45',
        back: () => hubActions.takeBack(id, v.id).catch(fail),
      }))
      const tagTyped = s.invName.trim()
      const canInvite = /^.{2,}#[0-9]{4}$/.test(tagTyped)
      const sendInvite = () => {
        if (!canInvite || this.asking) return
        this.asking = true
        hubActions.askIn(id, { tag: tagTyped, role: s.invRole })
          .then(() => this.setState({ inv: false, invName: '', invRole: 'Contributor' }))
          .catch(fail)
          .finally(() => { this.asking = false })
      }

      // ---- the files of the chat, the newest day first, one block per day ----
      const sent = all.flatMap((m) => m.files.map((f) => ({ f, from: m.from, at: m.at }))).reverse()
      const fileDays = sent.reduce((list, x) => {
        const day = dayLine(x.at)
        let part = list.find((d) => d.key === day)
        if (!part) { part = { key: day, name: day, files: [] }; list.push(part) }
        part.files.push({
          ...face(x.from), name: x.f.name, byAgent: false, model: '', from: '', at: clock(x.at), size: sizeWord(x.f.size),
          line: part.files.length ? '1px solid $hair' : '0', label: x.f.name + ', from ' + nameOf(x.from) + ', ' + longWhen(x.at), open: openFile(x.f, x.from, x.at),
        })
        return list
      }, [])
      const vf = s.file

      // ---- the set-up: a copy is changed; Done writes it to the group, × drops it ----
      const kept = { name, about: group ? group.about : '', sign: group ? group.sign : 'a', allow: group ? group.allow : {}, skills: group ? !!group.skills : false, skillsUse: group ? group.skillsUse !== false : true }
      const su = { ...kept, ...(s.sd || {}) }
      // A picture he chose and has not saved yet is held by the window ({ blob, url }): its address is given back once it is shown no more.
      const heldPic = (slot, pic) => {
        if (this[slot] && (!pic || pic.url !== this[slot])) URL.revokeObjectURL(this[slot])
        this[slot] = pic ? pic.url : ''
      }
      heldPic('suUrl', s.suPic)
      heldPic('ngUrl', s.ngPic)
      const pickPic = async (taken) => {
        const file = (await pickFiles('image/png,image/jpeg,image/webp'))[0]
        if (!file) return
        if (file.size > 2 * 1024 * 1024) { say('A picture is at most 2 MB'); return }
        let blob
        try {
          blob = await squareOf(file)
        } catch {
          say('That file is not a picture')
          return
        }
        taken({ blob, url: URL.createObjectURL(blob) })
      }
      const suNewPic = su.sign === 'pic' ? s.suPic : null
      const suChanged = su.name !== kept.name || su.about !== kept.about || su.sign !== kept.sign || !!suNewPic || su.skills !== kept.skills || su.skillsUse !== kept.skillsUse || JSON.stringify(su.allow) !== JSON.stringify(kept.allow)
      // Only who runs the group changes its set-up; for the others it is there to read, and stays as it is.
      const draftSu = (part) => (iRun ? { sd: { ...(s.sd || {}), ...part } } : {})
      const closedSetup = { setup: false, sd: null, suPic: null, shake: 0 }
      const saveSetup = () => {
        if (!suChanged) return this.setState(closedSetup)
        if (this.saving) return
        this.saving = true
        // The picture goes first: the hub shows a group by its picture only once it has one.
        const pictureKept = suNewPic ? hubActions.groupPicture(id, suNewPic.blob) : Promise.resolve()
        pictureKept
          .then(() => hubActions.setUpGroup(id, { name: su.name.trim() || kept.name, about: su.about, sign: su.sign, allow: su.allow, skills: su.skills, skillsUse: su.skillsUse }))
          .then(() => this.setState(closedSetup))
          .catch(fail)
          .finally(() => { this.saving = false })
      }
      const allows = MAKERS.map((a) => {
        const on = !!su.allow[a[0]]
        return {
          name: a[1], list: a[2].length ? a[2].join(', ') + (a[3] ? ', ' + a[3] : '') : a[3], models: a[2].map((model) => ({ name: model })), on: on ? 'true' : 'false', op: on ? '1' : '.5', label: a[1] + ' may work in this group',
          track: on ? '$t1' : '$strong', knob: on ? '$ground' : '$t2', at: on ? 'translateX(12px)' : 'translateX(0)', flip: () => this.setState(draftSu({ allow: { ...su.allow, [a[0]]: !on } })),
        }
      })
      const signList = (called, cur, set) => SIGNS.map((sign) => {
        const l = lookOf(sign, called, '$pick')
        return { ...l, on: sign === cur ? 'true' : 'false', label: SIGN_NAMES[sign], size: sized(l.mark, '13px', '11px'), ring: sign === cur ? '0 0 0 2px $raised, 0 0 0 3.5px $t1' : 'none', pick: () => this.setState(set(sign)) }
      })
      const gLook = lookOf(kept.sign, name, '$raised', group ? pictureOfGroup(group) : '')
      const suLook = lookOf(su.sign, su.name, '$pick', s.suPic ? filled(s.suPic.url) : group ? pictureOfGroup({ ...group, sign: 'pic' }) : '')
      const ngLook = lookOf(s.ngSign, s.ngName, '$pick', s.ngPic ? filled(s.ngPic.url) : '')
      const shook = { shake: s.shake + 1 }

      // ---- a new group ----
      const known = h.people.map((p) => p.id)
      const canGroup = s.ngName.trim().length > 1
      const resetNg = { ng: false, ngName: '', ngSign: 'a', ngPic: null, ngAbout: '', ngPeople: [], ngRole: 'Contributor', ngPick: false, ngq: '', shake: 0 }
      const ngChanged = s.ngName.trim().length > 0 || s.ngAbout.trim().length > 0 || s.ngPeople.length > 0 || s.ngSign !== 'a'
      const ngShown = known.filter((pid, i) => i < 4 || s.ngPeople.includes(pid))
      const flipNg = (pid) => () => this.setState({ ngPeople: s.ngPeople.includes(pid) ? s.ngPeople.filter((x) => x !== pid) : s.ngPeople.concat(pid) })
      const pickRow = (pid) => { const on = s.ngPeople.includes(pid); return { ...face(pid), on: on ? 'true' : 'false', picked: on, flip: flipNg(pid) } }
      const found = known.filter((pid) => !s.ngq.trim() || nameOf(pid).toLowerCase().includes(s.ngq.trim().toLowerCase()))
      // With no group behind it, closing the dialog leads back to the list.
      const closeGroup = () => { if (group) this.setState(resetNg); else go('groups') }
      const makeGroup = () => {
        if (!canGroup || this.making) return
        this.making = true
        const ngNewPic = s.ngSign === 'pic' ? s.ngPic : null
        hubActions.newGroup(s.ngName.trim(), s.ngSign === 'pic' ? 'a' : s.ngSign, s.ngAbout.trim(), s.ngPeople, s.ngRole)
          .then(async (made) => {
            // The group is there first: a picture needs a group to belong to. A picture the hub refuses leaves the group with its letter.
            if (ngNewPic) await hubActions.groupPicture(made.id, ngNewPic.blob).catch(fail)
            go('group', made.id, 'setup')
          })
          .catch(fail)
          .finally(() => { this.making = false })
      }

      // his groups, for the button at the top left: the pinned ones first
      const groupRow = (g) => {
        const l = lookOf(g.sign, g.name, '$pick', pictureOfGroup(g))
        const here = g.id === id
        return { ...l, href: '#/group/' + g.id, size: sized(l.mark, '10px', '8px'), name: g.name, asks: false, hasCount: g.unread > 0 && !here, count: String(g.unread), here, cur: here ? 'page' : 'false', tileFg: l.fg, fg: here ? '$t1' : '$t2' }
      }
      const mine = sorted(h.groups)
      const groupParts = [['Pinned', mine.filter((g) => g.pinned)], [mine.some((g) => g.pinned) ? 'Other groups' : 'Groups', mine.filter((g) => !g.pinned)]].filter((part) => part[1].length).map((part) => ({ name: part[0], rows: part[1].map(groupRow) }))

      // who a press on a person shows
      const pk = s.prof && members.includes(s.prof) ? s.prof : ''
      const pf = pk ? face(pk) : { name: '', mark: '', bg: 'transparent', fg: '$t1' }
      const pfWho = pk ? personOf(pk) : null
      const at = s.profAt || { left: 'auto', right: '249px', top: '155px', from: 'top right' }
      const unread = group ? group.unread : 0

      // ---- the tasks: a bar per state, one line per task, with the agents on it as the hub knows them ----
      const role = group ? group.role : ''
      const tasksKnown = !!(id && h.tasks[id])
      const tasks = (id && h.tasks[id]) || []
      const canMake = role === 'Owner' || role === 'Admin' || role === 'Manager'
      const canMove = (t) => role !== 'Viewer' && (iRun || t.maker === myId || t.people.includes(myId))
      const canDelete = (t) => role !== 'Viewer' && (iRun || t.maker === myId)
      const move = (t, to) => hubActions.moveTask(id, t.id, to).catch(fail)
      const held = s.dragId ? tasks.find((t) => t.id === s.dragId) : null
      const dragging = !!held
      /** Near the end of the list a pop-up opens upward, when there is room for it there. */
      const upFor = (e, tall) => {
        const el = e && e.currentTarget
        const row = el && el.closest ? el.closest('.trow') : null
        const box = row ? row.closest('.scroll') : null
        if (!row || !box) return false
        const a = row.getBoundingClientRect()
        const b = box.getBoundingClientRect()
        const k = b.height && box.offsetHeight ? b.height / box.offsetHeight : 1
        return (b.bottom - a.bottom) / k < tall + 8 && (a.top - b.top) / k > tall
      }
      /** An agent of his own on a task at work asks him something. */
      const asksMe = (t) => t.state === 'work' && agentsOf(t).some((a) => a.owner === myId && a.state === 'asks')
      const partOfTask = (t) => (asksMe(t) ? 'ask' : t.state)
      /** His own agents on a task that answered and that he has not opened. Only this computer knows it: the hub is not told. */
      const unreadOn = (t) => node.getState().conversations.filter((c) => c.group === id && c.groupTask === t.id && c.groupAs === myId && c.state === 'replied')
      // ---- a person, pressed: their agents on the open tasks here, and what he shares with them ----
      const pfMe = !!pk && pk === myId
      const onTask = (t, pid) => t.maker === pid || t.people.includes(pid) || agentsOf(t).some((a) => a.owner === pid)
      // The agents as the hub knows them: the model, the task, the word for what it does. Never what it reads or writes.
      const pfA = pk ? tasks.filter((t) => t.state === 'work' || t.state === 'pause').flatMap((t) => agentsOf(t).filter((a) => a.owner === pk).map((a) => ({ a, t }))) : []
      const pfAgents = pfA.map(({ a, t }, n) => {
        // His own agent is read from this computer: it knows of an answer before the hub does.
        const own = pfMe ? ownHere.find((c) => c.id === a.id) : null
        const live = t.state === 'work' && (own ? own.state === 'working' : a.state === 'working')
        const need = live || !own ? '' : wordOf(own)
        const waits = !pfMe && a.state === 'asks'
        return {
          model: a.model, note: t.title, trunk: n === pfA.length - 1 ? '0' : '100%', stepCls: 'stepa', step: '',
          face: t.state === 'pause' ? 'rest' : own ? (need === 'Replied' ? '' : faceOf(own)) : agentFace(a),
          isLive: live, isAsk: !!need, isStill: !live && !need,
          word: live ? a.word || 'Thinking…' : need || (t.state === 'pause' ? 'Paused' : waits ? 'Waits for ' + pf.name : STAND_WORDS[a.state] || ''),
        }
      })
      // What he shares with them: the open tasks of this group both are on, and the groups both are in.
      const pfTabList = pk && !pfMe ? [['tasks', 'Tasks'], ['groups', 'Groups']] : []
      const pfTabNow = s.pfTab === 'groups' && !pfMe ? 'groups' : 'tasks'
      const pfRows = !pk ? [] : pfTabNow === 'groups'
        ? mine.filter((g) => g.members.includes(pk)).map((g) => ({ title: g.name, href: '#/group/' + g.id, isAsk: false, badge: '', isWord: false, state: '' }))
        : tasks.filter((t) => t.state !== 'done' && t.state !== 'arch' && onTask(t, pk) && onTask(t, myId)).map((t) => ({ title: t.title, href: '#/task/' + encodeURIComponent(t.id) + '/' + id, isAsk: asksMe(t), badge: 'Asks', isWord: !asksMe(t), state: TASK_WORD[t.state].replace(/^./, (c) => c.toUpperCase()) }))
      // "Add person" (his rule of 5 December): for somebody he has no conversation with yet. It is the ordinary way, by their tag.
      const pfCanAdd = !!pk && !pfMe && !!pfWho && !h.chats.some((c) => c.kind === 'direct' && c.members.includes(pk))
      const pfAdd = () => { if (pfWho) hubActions.add(pfWho.tag).catch(fail) }
      this.taskWords = this.taskWords || {}
      const taskRow = (t) => {
        const old = t.state === 'done' || t.state === 'arch'
        const menuOpen = s.menu === t.id
        const infoOpen = s.tinfo === t.id
        const moreOn = menuOpen || infoOpen
        const on = [t.maker].concat(t.people)
        const mayMove = canMove(t)
        const up = !!s.popUp
        const agents = agentsOf(t)
        const asking = asksMe(t)
        const unread = asking ? [] : unreadOn(t)
        const replied = unread.length > 0
        // What it does this moment: the one word of an agent that works, his own first. The hub has no more than the word.
        const busy = t.state === 'work' ? agents.filter((a) => a.state === 'working').sort((a, b) => (b.owner === myId ? 1 : 0) - (a.owner === myId ? 1 : 0))[0] : null
        const nowWord = busy ? busy.word || 'Thinking…' : ''
        const kept = this.taskWords[t.id] || { now: '', prev: '', turn: 0 }
        if (busy && kept.now !== nowWord) this.taskWords[t.id] = { now: nowWord, prev: kept.now, turn: kept.turn + 1 }
        const stepped = this.taskWords[t.id] || kept
        const latest = [...agents].sort((a, b) => b.at - a.at)[0]
        // Under each person the agents they put on the task; tokens and time are what those took, a dash where nothing was counted.
        const owners = on.concat([...new Set(agents.map((a) => a.owner))].filter((pid) => !on.includes(pid)))
        const infoRows = owners.reduce((rows, pid, k) => {
          const theirs = agents.filter((a) => a.owner === pid)
          return rows.concat(
            [{ isP: true, isA: false, ...face(pid), made: k === 0, model: '', did: '', from: '0', trunk: '0', elbow: '0', lift: '0', tok: tokWord(theirs.reduce((sum, a) => sum + a.tokens, 0)), time: timeWord(theirs.reduce((sum, a) => sum + a.seconds, 0)) }],
            theirs.map((a, j) => ({ isP: false, isA: true, name: '', mark: '', bg: 'none', fg: 'inherit', made: false, model: a.model, did: a.state === 'working' ? 'Working' : STAND_WORDS[a.state] || '',
              from: j === 0 ? '-5px' : '0', trunk: j === theirs.length - 1 ? '0' : j === 0 ? 'calc(100% + 5px)' : '100%', elbow: j === 0 ? '19px' : '14px', lift: '0', tok: tokWord(a.tokens), time: timeWord(a.seconds) })),
          )
        }, [])
        const infoTall = 96 + owners.length * 35 + agents.length * 28
        return {
          id: t.id, title: t.title, tag: t.tag, op: old ? '.55' : '1', rowOp: s.dragId === t.id ? '.3' : '1', href: '#', label: t.title + ', ' + TASK_WORD[t.state] + (replied ? ', replied' : ''),
          isLive: !!busy, isStill: !busy, word: nowWord, step: '', stepCls: stepped.turn % 2 ? 'stepa' : 'stepb', prevWord: busy ? stepped.prev : '', prevStep: '', goneCls: stepped.turn % 2 ? 'gonea' : 'goneb',
          what: t.state === 'pause' ? 'Paused by ' + (t.movedBy === myId ? 'you' : nameOf(t.movedBy)) : t.state === 'work' && latest ? STAND_WORDS[latest.state] || '' : '', whatFg: '$t4',
          agents: agents.map((a) => ({ model: a.model, face: agentFace(a), note: a.owner === myId ? (unread.some((c) => c.id === a.id) ? 'yours, replied' : 'yours') : nameOf(a.owner) })),
          people: on.map((pid, k) => ({ ...face(pid), made: k === 0 })), peopleLabel: 'Made by ' + nameOf(t.maker) + (t.people.length ? ', with ' + t.people.map(nameOf).join(' and ') : ''),
          hasBadge: asking || replied, badge: asking ? 'Asks' : replied ? 'Replied' : '', hasTime: !asking && !replied, time: old ? shortWhen(t.movedAt) : '', plan: '',
          hasAct: old && mayMove, actWord: t.state === 'done' ? 'Archive' : 'Bring back', act: () => { this.setState(shut); move(t, t.state === 'done' ? 'arch' : 'back') },
          menuOpen, menuS: moreOn ? 'true' : 'false', moreLabel: 'More for ' + t.title, moreFg: moreOn ? '$t1' : '$t4', moreBg: moreOn ? '$pick' : 'transparent',
          toggleMenu: (e) => this.setState({ ...shut, menu: menuOpen ? '' : t.id, popUp: upFor(e, 112) }),
          openInfo: (e) => this.setState({ ...shut, tinfo: t.id, popUp: upFor(e, infoTall) }),
          archWord: t.state === 'arch' ? 'Bring back' : 'Archive', arch: () => { this.setState(shut); move(t, t.state === 'arch' ? 'back' : 'arch') },
          askDel: () => {
            if (canDelete(t)) return this.setState({ ...shut, del: t.id, delName: '' })
            this.setState(shut)
            say('Only who made the task, an admin or the owner deletes it')
          },
          menuTop: up ? 'auto' : '38px', menuBottom: up ? '38px' : 'auto', menuFrom: up ? 'bottom right' : 'top right',
          infoTop: up ? 'auto' : '38px', infoBottom: up ? '38px' : 'auto', infoFrom: up ? 'bottom right' : 'top right',
          infoOpen, infoLabel: 'About ' + t.title, infoState: TASK_NAME[t.state] || '', infoRows,
          // A line is taken up to be dragged only by who may move it.
          down: (e) => { this.hold = mayMove && e ? { id: t.id, x: e.clientX, y: e.clientY } : null; this.dragged = false },
          click: () => { if (this.dragged) { this.dragged = false; return } go('task', t.id, id) },
        }
      }
      const whose = ['all', 'shared', 'mine'].includes(s.whose) ? s.whose : 'all'
      const shownTasks = tasks.filter((t) => whose === 'all' || (whose === 'mine' ? t.maker === myId : t.maker !== myId && t.people.includes(myId)))
      const sections = TASK_STATES.map((n) => {
        const key = n[0]
        // What waits stands in the order it was made; what is over, the newest first.
        const list = shownTasks.filter((t) => partOfTask(t) === key).sort((a, b) => (key === 'done' || key === 'arch' ? b.movedAt - a.movedAt : a.madeAt - b.madeAt))
        const folds = key === 'arch'
        const open = !folds || !!s.arch
        const target = dragging && TASK_TARGETS.includes(key)
        const over = target && s.dragOver === key
        return {
          name: n[1], count: String(list.length), any: list.length > 0 || target, plain: !folds, folds, open, openS: open ? 'true' : 'false', turn: s.arch ? 'rotate(90deg)' : 'rotate(0deg)',
          fold: () => this.setState({ arch: !s.arch }), ...(TASK_GLYPHS[key] || TASK_GLYPHS.done),
          op: dragging && !target ? '.35' : '1', barH: target ? '40px' : '32px', foldH: target ? '41px' : '33px', barBg: over ? '$pick' : target ? '$raised' : '$lift', barRing: over ? 'inset 0 0 0 1px $strong' : 'none', barFg: target ? '$t1' : '$t2',
          over: () => { if (target && s.dragOver !== key) this.setState({ dragOver: key }) },
          out: () => { if (this.hold && s.dragOver === key) this.setState({ dragOver: '' }) },
          rows: list.map(taskRow),
        }
      }).filter((part) => part.any)
      const openTasks = tasksKnown ? tasks.filter((t) => t.state !== 'arch').length : (group && group.tasks) || 0
      const delRow = s.del ? tasks.find((t) => t.id === s.del) : null
      const delOk = !!delRow && s.delName.trim() === delRow.title
      const doDelete = () => {
        if (!delOk) return
        hubActions.deleteTask(id, delRow.id, s.delName.trim()).catch(fail)
        this.setState({ del: '', delName: '' })
      }

      // ---- a new task: the people of the group who work in it, the tags the group uses ----
      const others = members.filter((pid) => pid !== myId && roleOf(pid) !== 'Viewer')
      const nPicked = s.nPeople.filter((pid) => others.includes(pid))
      const nShown = others.filter((pid, i) => i < 3 || nPicked.includes(pid))
      const flipN = (pid) => () => this.setState({ nPeople: nPicked.includes(pid) ? nPicked.filter((x) => x !== pid) : nPicked.concat(pid) })
      const nRow = (pid) => { const on = nPicked.includes(pid); return { ...face(pid), on: on ? 'true' : 'false', picked: on, flip: flipN(pid) } }
      const nHit = others.filter((pid) => !s.nq.trim() || nameOf(pid).toLowerCase().includes(s.nq.trim().toLowerCase()))
      const tags = TASK_TAGS.concat(tasks.map((t) => t.tag), s.tags).filter((name, i, list) => list.findIndex((x) => x.toLowerCase() === name.toLowerCase()) === i)
      const tq = s.tq.trim()
      const tagRow = (name) => ({ name, on: s.nTag === name ? 'true' : 'false', picked: s.nTag === name, set: () => this.setState({ nTag: name, pick: '', tq: '' }) })
      const canMakeTag = tq.length > 0 && tq.length <= 20 && !tags.some((name) => name.toLowerCase() === tq.toLowerCase())
      // The agents he puts on it as he makes it: his own models that the group allows, under the subscription each
      // runs on. None stands there before he adds one; nine at the most (the hub's limit for one person on a task).
      const nOwned = node.getState().subscriptions.filter((sub) => allowedIn(group ? group.allow : undefined, sub) && sub.models.some((m) => m.on))
      const nHas = (model, acct) => nOwned.some((sub) => sub.id === acct && sub.models.some((m) => m.on && m.name === model))
      const nChosen = (s.nAgents || []).filter((a) => nHas(a.model, a.acct))
      const nIs = (model, acct) => nChosen.some((a) => a.model === model && a.acct === acct)
      const flipAgent = (model, acct) => () => {
        if (nIs(model, acct)) return this.setState({ nAgents: nChosen.filter((a) => !(a.model === model && a.acct === acct)) })
        if (nChosen.length >= AGENTS_MOST) return say('A task takes ' + AGENTS_MOST + ' agents of yours')
        this.setState({ nAgents: nChosen.concat({ model, acct }) })
      }
      // A kit's agents he does not have, or the group does not allow, are left out: he is told once which.
      if (kit && group && s.dlg && !this.toldKit) {
        this.toldKit = true
        const out = kit.agents.filter((a) => !nOwned.some((sub) => (!a.account || sub.id === a.account) && sub.models.some((m) => m.on && m.name === a.model))).map((a) => a.model)
        const word = !canMake ? 'Only a manager, an admin or the owner makes a task here' : out.length ? 'Not for this group: ' + out.join(', ') : ''
        if (word) setTimeout(() => say(word), 0)
      }
      const nAllowed = nOwned.map((sub) => ({ name: subName(sub), rows: sub.models.filter((m) => m.on).map((m) => { const on = nIs(m.name, sub.id); return { name: m.name, on: on ? 'true' : 'false', picked: on, fg: on ? '$t1' : '$t2', pick: flipAgent(m.name, sub.id) } }) }))
      const resetNew = { dlg: false, pick: '', nq: '', tq: '', nTitle: '', nAbout: '', nPeople: [], nAgents: [], nKit: '', nTag: 'Build', tags: [], shake: 0 }
      const newChanged = s.nTitle.trim().length > 0 || s.nAbout.trim().length > 0 || nPicked.length > 0 || nChosen.length > 0 || s.nTag !== 'Build'
      const makeTask = () => {
        if (this.tasking) return
        this.tasking = true
        const first = startsWith()
        // From a kit: each agent thinks as hard as the kit says, the one that leads is made a lead with the others
        // under it, and what each is told first waits in its box, after the kit's skills. Nothing is sent: he reads
        // it and sends it himself.
        const used = s.nKit ? node.getState().kits.find((k) => k.id === s.nKit) : null
        const ofKit = (a) => (!used ? null : a.k != null && used.agents[a.k] && used.agents[a.k].model === a.model ? used.agents[a.k] : used.agents.find((x) => x.model === a.model && (!x.account || x.account === a.acct)))
        const leadOf = used && used.lead >= 0 ? used.agents[used.lead] : null
        const leadA = leadOf && nChosen.length > 1 ? nChosen.find((a) => ofKit(a) === leadOf) : null
        const order = leadA ? [leadA].concat(nChosen.filter((a) => a !== leadA)) : nChosen
        const slash = used && used.skills.length && (!group || group.skillsUse !== false) ? used.skills.map((k) => '/' + k).join(' ') + ' ' : ''
        const mayOf = (a) => order.filter((x) => x !== a).filter((x, i, list) => list.findIndex((y) => y.model === x.model) === i).map((x) => ({ model: x.model, account: x.acct }))
        hubActions.newTask(id, { title: s.nTitle.trim(), about: s.nAbout.trim(), tag: s.nTag, people: nPicked })
          .then(async (task) => {
            this.setState({ ...resetNew, tab: 'tasks' })
            let lead = null
            const jobs = []
            const under = []
            // The kit's files wait in the box with the prompt; the node puts them into the agent's folder when he sends.
            const filesOf = (ka) => (ka && ka.files ? ka.files : []).map((f) => ({ kitFile: f.id, name: f.name, size: f.size }))
            const leadFiles = []
            // Each agent is a conversation on this computer, not started; the hub is told its outside only.
            for (const a of order) {
              const ka = ofKit(a)
              const leads = a === leadA
              const made = await actions.create({ model: a.model, account: a.acct, effort: ka ? ka.effort : first.effort, mode: first.mode, title: task.title, group: id, groupTask: task.id, groupAs: myId, brief: task.title + (task.about ? '\n\n' + task.about : ''),
                ...(leads ? { leads: true, may: mayOf(a), mayAsk: node.getState().settings.leadAsks !== false } : {}) })
              try { await putNow(made) } catch (e) { await actions.remove(made.id).catch(() => {}); throw e }
              if (leads) { lead = made; continue }
              const prompt = ka ? ka.prompt : ''
              // A lead has one agent of each model, and he reaches those through the lead: what they are to do is
              // written into the lead's box. Any other stands on its own, with its own box.
              if (lead && !under.includes(a.model)) {
                under.push(a.model)
                await actions.change(made.id, { under: lead.id })
                if (prompt) jobs.push('For ' + a.model + ':\n' + prompt)
                // What its agents are to do is in the lead's box, so their files are there too.
                for (const f of filesOf(ka)) if (!leadFiles.some((x) => x.kitFile === f.kitFile)) leadFiles.push(f)
              } else if (slash + prompt || filesOf(ka).length) holdUnsent('work:' + made.id, { draft: slash + prompt, files: filesOf(ka) })
            }
            if (lead) {
              const words = [ofKit(leadA).prompt].concat(jobs).filter(Boolean).join('\n\n')
              const files = filesOf(ofKit(leadA)).concat(leadFiles.filter((f) => !filesOf(ofKit(leadA)).some((x) => x.kitFile === f.kitFile)))
              if (slash + words || files.length) holdUnsent('work:' + lead.id, { draft: slash + words, files })
            }
          })
          .catch(fail)
          .finally(() => { this.tasking = false })
      }
      /** Where the pointer is on the window as it is drawn, whatever size it is shown at. */
      const dragMove = (e) => {
        const hd = this.hold
        if (!hd || !e) return
        if (!s.dragId && Math.abs(e.clientX - hd.x) + Math.abs(e.clientY - hd.y) < 8) return
        const el = e.currentTarget
        const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null
        const k = r && r.width && el.offsetWidth ? el.offsetWidth / r.width : 1
        this.setState({ ...(s.dragId ? {} : shut), dragId: hd.id, dragX: r ? (e.clientX - r.left) * k : 640, dragY: r ? (e.clientY - r.top) * k : 400, dragW: r ? el.offsetWidth : 1440, dragH: r ? el.offsetHeight : 900 })
      }
      const dragUp = () => {
        const hd = this.hold
        this.hold = null
        if (!s.dragId) return
        this.dragged = !!hd
        const to = s.dragOver
        this.setState({ dragId: '', dragOver: '' })
        if (held && to && held.state !== to) move(held, to)
      }
      const dragOff = () => {
        if (!this.hold) return
        this.hold = null
        if (s.dragId) this.setState({ dragId: '', dragOver: '' })
      }

      return {
        rootCls: dragging ? 'held' : '', dragMove, dragUp, dragOff, keep: stop,
        dragOn: dragging, ghostLeft: Math.round(Math.max(256, Math.min((s.dragW || 1440) - 460, s.dragX - 110))) + 'px', ghostTop: Math.round(Math.max(60, Math.min((s.dragH || 900) - 54, s.dragY - 21))) + 'px', dragHand: false,
        ghostTitle: held ? held.title : '', ghostTag: held ? held.tag : '', ghostAgents: [], ghostPeople: held ? [held.maker].concat(held.people).map(face) : [],
        isTasks: s.tab === 'tasks',
        whose: [['all', 'Everyone'], ['shared', 'Shared with me'], ['mine', 'Mine']].map((w) => ({ name: w[1], on: whose === w[0] ? 'true' : 'false', set: () => this.setState({ ...shut, whose: w[0] }) })),
        sections, noTasks: sections.length === 0, noTasksWord: tasksKnown ? 'No task yet.' : '',
        delOpen: !!delRow, delTitle: delRow ? 'Delete “' + delRow.title + '”?' : '', delText: 'It goes for everyone in the group.', closeDel: () => this.setState({ del: '', delName: '' }),
        delWant: delRow ? delRow.title : '', delName: s.delName, delFieldLabel: 'Type the name of the task to delete it', typeDel: (e) => this.setState({ delName: e.target.value }),
        delOff: delOk ? 'false' : 'true', delOp: delOk ? '1' : '.4', delCur: delOk ? 'pointer' : 'default',
        delKey: (e) => { if (e && e.key === 'Enter') doDelete() }, doDel: doDelete,
        openNew: () => {
          if (!group) return
          if (canMake) this.setState({ ...shut, dlg: true, shake: 0 })
          else say('Only a manager, an admin or the owner makes a task here')
        },
        closeNew: () => this.setState(resetNew), shadeNew: () => this.setState(newChanged ? shook : resetNew), newOpen: !!s.dlg && !!group && (canMake || !s.nKit), nNote: s.shake > 0 ? '' : 'Made by you',
        nTitle: s.nTitle, typeTitle: (e) => this.setState({ nTitle: e.target.value }), nAbout: s.nAbout, typeAbout: (e) => this.setState({ nAbout: e.target.value }),
        nPeople: nShown.map(nRow), nHasMore: others.length > 3,
        nPeopleOpen: s.pick === 'people', nPeopleOpenS: s.pick === 'people' ? 'true' : 'false', toggleNPeople: () => this.setState({ pick: s.pick === 'people' ? '' : 'people', nq: '' }),
        nq: s.nq, typeNq: (e) => this.setState({ nq: e.target.value }), nFound: nHit.map(nRow), nNone: nHit.length === 0,
        closePick: () => this.setState({ pick: '', nq: '', tq: '' }),
        // "Any model" is not offered: the hub takes no agent of a maker the group does not allow, from an owner either.
        nAgents: nChosen.map((a) => ({ model: a.model, label: 'Take ' + a.model + ' off the task', drop: () => this.setState({ nAgents: nChosen.filter((x) => x !== a) }) })),
        pickOpen: s.pick === 'agent', pickOpenS: s.pick === 'agent' ? 'true' : 'false', togglePick: () => this.setState({ pick: s.pick === 'agent' ? '' : 'agent' }),
        nAllowed, nNoAllowed: nAllowed.length === 0, canAny: false, myRole: role, openAny: noop, anyModelOpen: false, addAgent: noop,
        nTags: tags.map(tagRow),
        tagOpen: s.pick === 'tag', tagOpenS: s.pick === 'tag' ? 'true' : 'false', toggleTag: () => this.setState({ pick: s.pick === 'tag' ? '' : 'tag', tq: '' }),
        tq: s.tq, tqShown: tq, typeTq: (e) => this.setState({ tq: e.target.value }), tFound: tags.filter((name) => !tq || name.toLowerCase().includes(tq.toLowerCase())).map(tagRow), canMakeTag,
        makeTag: () => { if (canMakeTag) this.setState({ tags: s.tags.concat(tq), nTag: tq, pick: '', tq: '' }) },
        make: makeTask,
        // agents in a group are not built yet
        isAgents1: false, owners: [], isAgents2: s.tab === 'agents', models2: [], noModels2: true, noModelsWord: 'Agents in a group are not built yet.', unused2: [], hasUnused2: false, unusedCount: '0',

        railCur: id, meMark: me ? circleOf(me.id, me.name, true).mark : '', meBg: me ? circleOf(me.id, me.name, true).bg : '$t1',
        gName: name, gMark: gLook.mark, gMarkSize: sized(gLook.mark, '12px', '10px'), gMarkTiny: sized(gLook.mark, '9px', '7px'), gHasD: gLook.hasD, gD: gLook.d, gBg: gLook.bg, gBgP: gLook.bg === '$raised' ? '$pick' : gLook.bg, gFg: gLook.fg, gLine: gLook.line,
        gSub: group ? peopleWord(members.length) : '', switchLabel: name + ', switch the group',
        crew: members.map((pid) => ({ ...face(pid), op: isOn(pid) ? '1' : '.5' })), crewLabel: members.map(nameOf).join(', '),
        infoOpen: !!s.info, toggleInfo: () => this.setState({ ...shut, info: !s.info }), groupParts,
        openGroup: () => this.setState({ ...shut, ng: true, shake: 0 }), closeGroup, shadeGroup: () => { if (ngChanged) this.setState(shook); else closeGroup() }, ngOpen: !!s.ng,

        tabs: [['tasks', 'Tasks'], ['chat', 'Chat'], ['people', 'People'], ['agents', 'Agents'], ['files', 'Files']].map((t) => ({
          name: t[1], on: s.tab === t[0] ? 'true' : 'false', set: () => { if (t[0] === 'chat') this.stick = true; this.setState({ ...shut, tab: t[0] }) },
          hasNum: t[0] === 'tasks', num: String(openTasks), hasNew: t[0] === 'chat' && s.tab !== 'chat' && unread > 0, fresh: String(unread),
        })),
        isChat: s.tab === 'chat', isPeople1: s.tab === 'people', isPeople2: false, isPeople3: false, showSeenAs: false, seenAs: [], isFiles: s.tab === 'files',

        hasPin: pinList.length > 0, pinWho: pinList.length ? nameOf(pinList[0].from) : '', pinText: pinList.length ? lineOf(pinList[0]) : '', pinCount: pinList.length + ' pinned',
        pinsOpen: !!s.pinsOpen && pinList.length > 0, pinsOpenS: s.pinsOpen ? 'true' : 'false', pinsTurn: s.pinsOpen ? 'rotate(180deg)' : 'rotate(0deg)', pinsLabel: pinList.length + (pinList.length === 1 ? ' pinned message' : ' pinned messages'),
        togglePins: () => this.setState({ ...shut, pinsOpen: !s.pinsOpen }),
        pinRows: pinList.map((m) => ({
          ...face(m.from), who: nameOf(m.from), day: longWhen(m.at).split(', ')[0], time: clock(m.at), text: lineOf(m), goLabel: 'Go to the message of ' + nameOf(m.from), offLabel: 'Take the pin off',
          go: goTo(m), off: () => hubActions.pin(id, m.id, false).catch(fail),
        })),
        msgs, noChat: !!group && !!h.messages[id] && msgs.length === 0, typing: writing.length > 0, typingText,
        hasRe: !!reMsg, reWho: reMsg ? nameOf(reMsg.from) : '', reText: reMsg ? lineOf(reMsg) : '', noRe: () => this.setState({ re: '' }),
        sayLabel: 'Message to ' + name, sayHint: 'Message ' + name + '…', draft, typeDraft,
        draftH: Math.min(6, draftLines) * 21 + 'px', draftFlow: draftLines > 6 ? 'auto' : 'hidden',
        sayKey: (e) => {
          if (!e) return
          if (e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent && e.nativeEvent.isComposing)) { e.preventDefault(); send() }
          else if (e.key === 'Escape' && reMsg) this.setState({ re: '' })
        },
        hasAtt: s.chips.length > 0, atts: s.chips.map((c) => ({ name: c.name, label: 'Take ' + c.name + ' off the message', drop: () => this.setState({ chips: s.chips.filter((x) => x.id !== c.id) }) })),
        addFile: async () => this.addFiles(await pickFiles()),
        // a file dragged over the chat: the whole screen says so; letting go puts it into the box as a chip
        dropOn: !!s.drop && s.tab === 'chat',
        fileOver: (e) => { if (s.tab !== 'chat' || !dragsFile(e)) return; if (e.preventDefault) e.preventDefault(); if (!s.drop) this.setState({ drop: true }) },
        fileOut: (e) => { const to = e && e.relatedTarget; const el = e && e.currentTarget; if (s.drop && (!to || !el || !el.contains || !el.contains(to))) this.setState({ drop: false }) },
        filePaste: (e) => { if (s.tab !== 'chat') return; const list = pasted(e); if (list.length) this.addFiles(list) },
        fileDrop: (e) => { if (s.tab !== 'chat' || !dragsFile(e)) return; if (e.preventDefault) e.preventDefault(); this.setState({ drop: false }); if (e.dataTransfer.files.length) this.addFiles([...e.dataTransfer.files]) },
        emojiOpen: !!s.emoji, toggleEmoji: () => this.setState({ ...shut, emoji: !s.emoji }),
        emojis: ['👍', '🎉', '😄', '🙏', '👀', '🔥', '✅', '❤️'].map((e) => ({ e, pick: () => this.setState({ draft: draft + e, emoji: false }) })),
        canSay, say: send,
        sideParts,

        persons, peopleCount: peopleWord(members.length) + (invited.length ? ' · ' + invited.length + ' invited' : ''),
        invited, hasInvited: invited.length > 0, invitedCount: String(invited.length),
        canInviteHere: s.tab === 'people' && iRun,
        people2: [], asOwner: false, seesTasks: false, hasInvited2: false, people3: [], p3Cols: '218px 104px', p2Cols: '250px 120px',
        openInv: () => this.setState({ ...shut, inv: true, invName: '', invRole: 'Contributor' }), closeInv: () => this.setState({ inv: false, invName: '' }), invOpen: !!s.inv,
        invRoles: GIVEN_ROLES.map((r) => ({ name: r[0], note: r[1], on: s.invRole === r[0] ? 'true' : 'false', pick: () => this.setState({ invRole: r[0] }) })),
        invName: s.invName, typeInv: (e) => this.setState({ invName: e.target.value }),
        invLabel: 'Their Branchy name', invHint: 'Branchy name, like nina#4821…',
        invModes: [['name', 'On Branchy'], ['email', 'Not on Branchy yet']].map((m) => ({ name: m[1], on: m[0] === 'name' ? 'true' : 'false', set: () => { if (m[0] === 'email') notBuilt('Inviting by e-mail') } })),
        invNote: '', invWord: 'Invite', invOff: canInvite ? 'false' : 'true', invOp: canInvite ? '1' : '.45', sendInvite,

        fileDays, noFiles: fileDays.length === 0,
        hasFile: !!vf, fileName: vf ? vf.name : '', fileSize: vf ? sizeWord(vf.size) : '', fileText: '', fileLook: '', fileFrom: vf ? (vf.from === myId ? 'You' : nameOf(vf.from)) : '',
        fileSrc: vf ? hubActions.fileUrl(vf.id) : '', closeFile: () => this.setState({ file: null }),

        // the set-up
        typeName: (e) => this.setState(draftSu({ name: e.target.value })), typeGAbout: (e) => this.setState(draftSu({ about: e.target.value })),
        suName: su.name, suAbout: su.about, suMark: suLook.mark, suSize: sized(suLook.mark, '13px', '11px'), suHasD: suLook.hasD, suD: suLook.d, suBg: suLook.bg, suFg: suLook.fg, suLine: suLook.line,
        signs: signList(su.name, su.sign, (sign) => draftSu({ sign })), suPicS: su.sign === 'pic' ? 'true' : 'false',
        suUpload: () => { if (iRun) pickPic((pic) => this.setState({ suPic: pic, sd: { ...((this.state || {}).sd || {}), sign: 'pic' } })) },
        // Whoever has the code comes in as a viewer. The hub tells it only to who runs the group.
        copy: () => { if (!group || !group.code) return; navigator.clipboard.writeText(codeWord(group.code)).then(() => say('Copied'), () => say('It could not be copied')) }, copyWord: 'Copy', code: group && group.code ? codeWord(group.code) : '',
        openSetup: () => { if (group) this.setState({ ...shut, setup: true, sd: null, shake: 0 }) }, closeSetup: () => this.setState(closedSetup), setupOpen: !!s.setup && !!group,
        shadeSetup: () => this.setState(suChanged ? shook : closedSetup), saveSetup,
        dlgCls: s.shake > 0 ? (s.shake % 2 ? 'dlg shakea' : 'dlg shakeb') : 'dlg', warnOn: s.shake > 0,
        skillsOn: su.skills ? 'true' : 'false', skillsTrack: su.skills ? '$t1' : '$strong', skillsKnob: su.skills ? '$ground' : '$t2', skillsAt: su.skills ? 'translateX(12px)' : 'translateX(0)', flipSkills: () => this.setState(draftSu({ skills: !su.skills })),
        useOn: su.skillsUse ? 'true' : 'false', useTrack: su.skillsUse ? '$t1' : '$strong', useKnob: su.skillsUse ? '$ground' : '$t2', useAt: su.skillsUse ? 'translateX(12px)' : 'translateX(0)', flipUse: () => this.setState(draftSu({ skillsUse: !su.skillsUse })),
        allows,

        // a new group
        ngName: s.ngName, ngAbout: s.ngAbout, ngMark: ngLook.mark, ngSize: sized(ngLook.mark, '13px', '11px'), ngHasD: ngLook.hasD, ngD: ngLook.d, ngBg: ngLook.bg, ngFg: ngLook.fg, ngLine: ngLook.line,
        typeNgName: (e) => this.setState({ ngName: e.target.value }), typeNgAbout: (e) => this.setState({ ngAbout: e.target.value }),
        ngSigns: signList(s.ngName, s.ngSign, (sign) => ({ ngSign: sign })), ngPicS: s.ngSign === 'pic' ? 'true' : 'false',
        ngUpload: () => pickPic((pic) => this.setState({ ngPic: pic, ngSign: 'pic' })),
        ngPeople: ngShown.map(pickRow), ngHasMore: known.length > ngShown.length, ngMore: '+' + (known.length - ngShown.length), ngMoreLabel: known.length - ngShown.length + ' more people',
        ngHasPeople: s.ngPeople.length > 0, ngRoles: GIVEN_ROLES.map((r) => ({ name: r[0], note: r[1], on: s.ngRole === r[0] ? 'true' : 'false', pick: () => this.setState({ ngRole: r[0] }) })),
        ngPeopleOpen: !!s.ngPick, ngPeopleOpenS: s.ngPick ? 'true' : 'false', toggleNgPeople: () => this.setState({ ngPick: !s.ngPick, ngq: '' }),
        ngq: s.ngq, typeNgq: (e) => this.setState({ ngq: e.target.value }), ngFound: found.map(pickRow), ngNone: found.length === 0,
        ngNote: s.shake > 0 ? '' : s.ngPeople.length ? 'Made by you · ' + s.ngPeople.length + (s.ngPeople.length === 1 ? ' person is invited' : ' people are invited') : 'Made by you',
        ngOff: canGroup ? 'false' : 'true', ngOp: canGroup ? '1' : '.45', makeGroup,

        // a person, pressed: who they are here, their agents, and what he shares with them
        profOpen: !!pk, pfHasBio: !!(pfWho && pfWho.bio), pfBio: (pfWho && pfWho.bio) || '', pfLabel: 'About ' + pf.name, pfName: pf.name, pfMark: pf.mark, pfBg: pf.bg, pfFg: pf.fg, pfOp: !pk || isOn(pk) ? '1' : '.45', pfHasDot: !!pfWho, pfDot: dotOf(pfWho?.status, pk === myId || !!pfWho?.online),
        pfTag: pfWho ? pfWho.tag : '', pfRole: pk ? roleOf(pk) : '', pfStatus: !pfWho ? '' : !pfWho.online ? 'Offline' : pfWho.inCall ? 'In a call' : pfWho.status, pfStatusFg: pk && isOn(pk) ? '$t3' : '$t4',
        // Their subscriptions are not shown: the hub is not told what a person has.
        pfHasTabs: pfTabList.length > 0, pfOnlyTasks: pfMe, pfShowSubs: false, pfShowTasks: !!pk, pfNoPlans: false, pfPlans: [],
        pfTabs: pfTabList.map((t) => ({ name: t[1], on: t[0] === pfTabNow ? 'true' : 'false', set: () => this.setState({ pfTab: t[0] }) })),
        pfHasAgents: pfAgents.length > 0, pfAgentsLabel: 'Agents of ' + pf.name + ' in this group', pfAgents, pfNoWork: !!pk && pfRows.length === 0, pfWork: pfRows,
        pfCanWrite: !!pk && pk !== myId, pfMsgHref: '#', pfWrite: pk ? write(pk) : noop, pfCallHref: '#', pfCall: pk ? write(pk, true) : noop, pfCanAdd, pfAdd,
        pfLeft: at.left, pfRight: at.right, pfTop: at.top, pfFrom: at.from,
        anyOpen: !!s.info || !!pk || !!s.roleOpen || !!s.emoji || !!s.pinsOpen || !!s.menu || !!s.tinfo, closeAll: () => this.setState(shut),
      }
    }
  }
