// @ts-nocheck
// The conversation with a person, or with a circle of up to ten, for real. The picture is the canvas's T3Person; what is
// said here goes through the hub, so the other one reads it on their own computer. Prop: chat (the conversation's id).
// Prop open: "group" opens the list of his groups to add the person to (the left side's "Add to a group…").
// An invitation to a group stands here as a card: the one who sent it can withdraw it, the other can look and join.
// Prop open: "call" comes from the call's line on the left: the call fills the screen.
// A call with the person is kept in `call.ts` and made in `calling.ts`; this screen shows it and passes his presses on.
// The canvas's own chooser of what to share (7Q) is not built: "Share screen" opens the computer's chooser.
import { withStores } from './base'
import { buttonOf, call, callLive, clockOf, clockWord, inIt as inCallNow, lineOf as callLineOf, otherOf, tileLabel } from './call'
import { callActions, callPictures } from './calling'
import { pasted, pickFiles, sizeWord } from './files'
import { GIVEN_ROLES, MAKERS, lettersOf, runs, sorted, tileOf } from './groups'
import { hub } from './hub'
import { hubActions } from './hubClient'
import { go, say } from './nav'
import { circleOf, dotOf } from './Rail.dc'

const signOf = (name) => {
  const end = String(name).split('.').pop().toLowerCase()
  return ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(end) ? 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4' : ['mp4', 'webm', 'mov'].includes(end) ? 'M4 6h12v12H4zM16 10l4-2v8l-4-2' : 'M7 3h7l4 4v14H7zM14 3v4h4'
}
const two = (n) => String(n).padStart(2, '0')
const clock = (at) => { const d = new Date(at); return two(d.getHours()) + ':' + two(d.getMinutes()) }
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString()
const dayOf = (at) => new Date(at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
/** The time of a message: of today the clock alone, of another day the day with it. */
const when = (at) => (sameDay(at, Date.now()) ? clock(at) : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ' ' + clock(at))
const THUMB = '👍'

export default (DCLogic) =>
  class RealPerson extends withStores(DCLogic) {
    mounted() {
      this.stick = true
      this.onFocus = () => this.seen()
      window.addEventListener('focus', this.onFocus)
      // The clock of a call and who speaks change more often than anything else here.
      this.offLive = callLive.subscribe(() => { if (call.getState().call) this.forceUpdate() })
      if (this.props.open === 'call') callActions.shown(this.props.chat)
      this.start()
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
      window.removeEventListener('focus', this.onFocus)
      if (this.offLive) this.offLive()
      clearTimeout(this.typingTimer)
      const flow = document.querySelector('main > .scroll')
      if (flow && this.onScroll) flow.removeEventListener('scroll', this.onScroll)
    }

    /** Fetches what was said, once the hub is there. */
    start() {
      const id = this.props.chat
      if (this.opened === id || hub.getState().state !== 'signedIn') return
      this.opened = id
      this.old = null
      hubActions.open(id)
    }

    /** What stands in front of him counts as read, while he looks at the window. */
    seen() {
      const chat = hub.getState().chats.find((c) => c.id === this.props.chat)
      if (!chat || !chat.unread || !document.hasFocus() || this.readAt === chat.lastAt) return
      this.readAt = chat.lastAt
      hubActions.read(chat.id)
    }

    /** What he writes here and does not send stays with this chat, for the account that wrote it. */
    unsentAt() {
      const me = hub.getState().me
      const id = (this.props || {}).chat
      return [[me && id ? me.id + ':person:' + id : '', ['draft', 'chips', 're']]]
    }

    updated() {
      this.start()
      this.seen()
      const h = hub.getState()
      // The conversation went (he left the circle, or it was removed): there is nothing to stand on here.
      if (h.state === 'signedIn' && this.had && !h.chats.some((c) => c.id === this.props.chat) && !this.left) {
        this.left = true
        go('home')
      }
      const flow = document.querySelector('main > .scroll')
      if (flow && this.stick) flow.scrollTop = flow.scrollHeight
      this.pictures()
    }

    /** The pictures of the call (a camera, a shared screen) are put into the places drawn for them. */
    pictures() {
      const shown = document.querySelectorAll('main video[data-call]')
      if (!shown.length) return
      const streams = callPictures()
      shown.forEach((el) => {
        const stream = streams[el.getAttribute('data-call')] || null
        if (el.srcObject === stream) return
        el.srcObject = stream
        if (stream) el.play().catch(() => {})
      })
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
      const id = this.props.chat
      const h = hub.getState()
      const s = { view: 'talk', draft: '', chips: [], picked: [], re: '', add: false, togroup: this.props.open === 'group', ask: '', askRole: 'Contributor', join: null, emoji: false, drag: false, file: null, ...(this.state || {}) }
      const noop = () => {}
      const me = h.me
      const chat = h.chats.find((c) => c.id === id)
      if (chat) this.had = true
      const personOf = (pid) => (me && pid === me.id ? me : h.people.find((p) => p.id === pid))
      const nameOf = (pid) => personOf(pid)?.name ?? 'Someone who left'
      const face = (pid) => {
        const mine = me && pid === me.id
        const name = nameOf(pid)
        return { name, ...circleOf(pid, name, mine) }
      }
      const others = chat ? chat.members.filter((m) => !me || m !== me.id) : []
      const one = !chat || chat.kind !== 'circle'
      const other = personOf(others[0])
      const names = one ? other?.name ?? '' : chat.name || others.map(nameOf).join(', ')
      const all = h.messages[id] || []
      // What was there when he opened it stands still; what comes after comes in softly.
      if (!this.old && h.messages[id]) this.old = new Set(all.map((m) => m.id))
      const old = this.old || new Set()
      const closePops = { add: false, togroup: false, emoji: false }

      const openFile = (f, from, at) => () => this.setState({ file: { ...f, from, at }, ...closePops })
      const lineOf = (m) => (m.card ? 'Invitation to ' + m.card.name : m.text ? m.text : m.files.length ? m.files[0].name : '')
      const fail = (e) => say(e.message)
      // An invitation to a group: what the invited sees of it before joining is asked of the hub when the card is pressed.
      const openJoin = (card) => () => {
        hubActions.asking(card.group).then((asking) => this.setState({ ...closePops, join: asking })).catch(fail)
      }
      const cardWords = { joined: 'Joined', back: 'Taken back', gone: 'The group is gone' }
      // A note of the hub ("Lena left") stands as a line of that person, without their name said twice.
      const noteText = (m) => { const name = nameOf(m.from); return m.text.indexOf(name + ' ') === 0 ? m.text.slice(name.length + 1) : m.text }
      const msgs = all.map((m) => {
        const likes = (m.reactions && m.reactions[THUMB]) || []
        const mine = !!me && likes.includes(me.id)
        const answered = m.replyTo ? all.find((x) => x.id === m.replyTo) : null
        const text = m.note ? noteText(m) : m.text
        const card = m.card || null
        const sentCard = !!card && !!me && m.from === me.id
        const openCard = !!card && card.state === 'open'
        return {
          ...face(m.from), who: me && m.from === me.id ? me.name : nameOf(m.from), time: when(m.at), cls: old.has(m.id) ? 'msg' : 'msg msgin',
          parts: [{ isText: true, isLink: false, text, href: '', label: '' }], hasText: text.length > 0,
          hasRe: !!answered, re: answered ? nameOf(answered.from) + ': ' + lineOf(answered) : '',
          hasFiles: m.files.length > 0, files: m.files.map((f) => ({ name: f.name, sign: signOf(f.name), label: 'Open ' + f.name, open: openFile(f, m.from, m.at) })),
          hasCard: !!card, cardLabel: !card ? '' : sentCard ? 'Your invitation to ' + card.name : 'Invitation to ' + card.name + ' from ' + nameOf(m.from),
          cardMark: card ? lettersOf(card) : '', cardName: card ? card.name : '', cardNote: !card ? '' : cardWords[card.state] || (sentCard ? 'Invitation sent' : 'Invitation'), cardDone: !!card && card.state === 'joined',
          // Withdrawing takes the card away, and the invitation with it.
          canWithdraw: sentCard && openCard, withdraw: () => hubActions.remove(id, m.id).catch(fail),
          canJoin: openCard && !sentCard, openJoin: card ? openJoin(card) : noop,
          hasLikes: likes.length > 0, likes: String(likes.length), mine: mine ? 'true' : 'false', likeCls: 'tog', likeLabel: likes.length + ' thumbs' + (mine ? ', one is yours' : ''),
          like: () => { if (!m.note && !card) hubActions.react(id, m.id, THUMB).catch((e) => say(e.message)) },
          reply: () => { if (m.note) return; this.setState({ re: m.id }); const box = document.querySelector('main textarea'); if (box) box.focus() },
        }
      })

      // who is writing: told by the hub with its own clock, so counted here from when it was told
      const now = Date.now()
      let soonest = 0
      this.typing = this.typing || {}
      const last = all.length ? all[all.length - 1] : null
      const writing = others.filter((pid) => {
        const told = (chat && chat.typing && chat.typing[pid]) || 0
        let known = this.typing[pid]
        if (told && (!known || known.told !== told)) known = this.typing[pid] = { told, until: now + 6000 }
        // What they were writing has arrived: the hub said "until" six seconds after it saw them write.
        if (known && last && last.from === pid && last.at >= known.told - 6000) known.until = 0
        const until = known ? known.until : 0
        if (until > now && (!soonest || until < soonest)) soonest = until
        return until > now
      })
      clearTimeout(this.typingTimer)
      if (soonest) this.typingTimer = setTimeout(() => this.forceUpdate(), soonest - now + 50)

      // the box
      const draft = String(s.draft)
      const lineCount = Math.max(1, draft.split('\n').length)
      const reMsg = s.re ? all.find((m) => m.id === s.re) : null
      const canSend = !!chat && (draft.trim().length > 0 || s.chips.length > 0)
      const send = () => {
        if (!canSend || this.sending) return
        this.sending = true
        this.stick = true
        hubActions.send(id, draft.trim(), s.chips.map((c) => c.id), reMsg ? reMsg.id : '')
          .then(() => this.setState({ draft: '', chips: [], re: '' }))
          .catch((e) => say(e.message))
          .finally(() => { this.sending = false })
      }
      const typeDraft = (e) => {
        const text = String(e && e.target ? e.target.value : '')
        this.setState({ draft: text })
        if (text.trim() && (!this.toldTyping || Date.now() - this.toldTyping > 3000)) { this.toldTyping = Date.now(); hubActions.typing(id) }
      }

      // adding people: to a conversation of two it makes a circle, to a circle it adds them
      const inIt = chat ? chat.members : []
      const canAdd = h.people.filter((p) => !inIt.includes(p.id))
      const picked = s.picked.filter((pid) => canAdd.some((p) => p.id === pid))
      const inCircle = inIt.concat(picked)
      const full = inCircle.length > 10
      const makeCircle = async () => {
        if (!picked.length || full || !chat) return
        try {
          if (one) {
            const made = await hubActions.circle(others.concat(picked))
            this.setState({ picked: [], add: false })
            go('person', made.id)
          } else {
            for (const pid of picked) await hubActions.addToCircle(id, pid)
            this.setState({ picked: [], add: false })
          }
        } catch (e) {
          say(e.message)
        }
      }

      // adding the person to a group of his: only the groups he runs can invite
      const myGroups = one && other ? sorted(h.groups).filter((g) => runs(g.role)) : []
      const askG = s.ask ? myGroups.find((g) => g.id === s.ask) : null
      const join = s.join
      const joinNow = () => {
        if (!join || this.joining) return
        this.joining = true
        hubActions.join(join.id)
          .then(() => { this.setState({ join: null }); go('group', join.id) })
          .catch(fail)
          .finally(() => { this.joining = false })
      }

      // the files of the conversation, the newest day first
      const allFiles = all.flatMap((m) => m.files.map((f) => ({ f, from: m.from, at: m.at }))).reverse()
      const days = allFiles.reduce((list, x) => {
        const day = sameDay(x.at, now) ? 'Today' : dayOf(x.at)
        const row = { ...face(x.from), name: x.f.name, size: sizeWord(x.f.size), at: clock(x.at), label: x.f.name + ', ' + sizeWord(x.f.size) + ', from ' + nameOf(x.from) + ', ' + day + ' ' + clock(x.at), open: openFile(x.f, x.from, x.at) }
        const last = list[list.length - 1]
        if (last && last.name === day) last.files.push(row)
        else list.push({ name: day, files: [row] })
        return list
      }, [])
      const vf = s.file

      // the call: his own, when this window is in one; with this person or with another
      const c = call.getState()
      const live = callLive.getState()
      const mine = inCallNow(c.phase) && !!c.call
      const here = mine && c.call.chat === id
      const big = here && c.big
      const rings = c.phase === 'in' && !!c.call && c.call.chat === id
      const callWith = c.call && me ? otherOf(c.call, me.id) : ''
      const callName = callWith ? nameOf(callWith) : ''
      const clockNow = live.now || now
      const sharing = big && c.phase === 'on' && (c.me.screen || c.them.screen)
      const theirs = sharing && c.them.screen
      const line = callLineOf(c.phase, c.connectedAt, clockNow)
      const tile = (pid, name, side, speaks, video) => ({
        ...face(pid), name, label: tileLabel(name, side, speaks), muted: !side.mic, deaf: !side.ear, hasPic: false, hasVideo: side.cam, video, hasMark: !side.cam,
        cls: speaks && side.mic ? 'grow speak' : 'grow', grow: speaks && side.mic ? 'scale(1.07)' : 'none',
      })
      const btn = (key, on, flip) => ({ ...buttonOf(key, on), flip })

      const status = !chat ? '' : !one ? 'Circle' : rings ? 'Calls you' : here ? (c.phase === 'on' ? 'In a call with you' : c.phase === 'out' ? 'Calling…' : 'Connecting…') : !other ? '' : !other.online ? 'Offline' : other.inCall ? 'In a call' : other.status
      return {
        railCur: '', railCall: '', railShare: '',
        heads: others.map((pid, i) => ({ ...face(pid), ml: i ? '-4px' : '0', ring: others.length > 1 ? '0 0 0 2px $panel' : 'none', hasDot: others.length === 1 && !!personOf(pid), dot: dotOf(personOf(pid)?.status, !!personOf(pid)?.online) })),
        title: names, status,
        hasViews: !!chat && !big,
        views: [['talk', 'Talk'], ['files', 'Files']].map((v) => ({ name: v[1], on: s.view === v[0] ? 'true' : 'false', set: () => this.setState({ view: v[0], ...closePops }), hasNum: v[0] === 'files', num: String(allFiles.length) })),
        isTalk: s.view === 'talk' && !big, isFiles: s.view === 'files' && !big,

        // the call. Only a conversation of two can be called; a call that rings here is answered or declined in the head.
        canCall: one && !!chat && !mine && !rings, call: () => { this.setState(closePops); callActions.start(id) },
        rings, answer: () => { this.setState(closePops); callActions.answer() }, decline: () => callActions.decline(),
        callLine: mine && !big, callLineWord: line[0], callLineClock: line[1],
        callLineLabel: (c.phase === 'on' ? 'In a call with ' + callName + ', ' + clockOf(c.connectedAt, clockNow) : c.phase === 'out' ? 'Calling ' + callName : 'Connecting to ' + callName) + '. Show the call',
        showCall: () => { this.setState(closePops); callActions.show() },
        hangUp: () => callActions.end(), callBig: big, callLabel: (c.phase === 'out' ? 'Calling ' : 'In a call with ') + callName, smallCall: () => callActions.small(),
        callClock: clockWord(c.phase, c.connectedAt, clockNow),
        callBtns: big ? [btn('mic', c.me.mic, () => callActions.mic()), btn('cam', c.me.cam, () => callActions.cam()), btn('ear', c.me.ear, () => callActions.ear())] : [],
        // The chooser the canvas draws (7Q) is not built: the computer's own chooser asks what to share, so the drawn one never opens.
        shareOn: c.me.screen ? 'true' : 'false', shareTip: c.me.screen ? 'Stop sharing' : 'Pick a screen or a window', pickOpen: false, pickOpenS: 'false', shareFlip: () => callActions.share(),
        shareGroups: [], soundOn: 'false', flipSound: noop, soundTrack: '$strong', soundKnob: '$t3', soundAt: 'none', cancelShare: noop, doShare: noop,
        sharing, shareDrawn: false, shareLive: sharing, shareName: theirs ? callName + '’s screen' : 'Your screen', shareLabel: theirs ? callName + '’s screen, shared with you' : 'Your screen, shared with ' + callName,
        tilesFlex: sharing ? '0 0 264px' : '1 1 0', tilesDir: sharing ? 'column' : 'row', tileFlex: sharing ? '0 0 auto' : '1 1 0', tileW: sharing ? '100%' : 'auto', tileCircle: sharing ? '64px' : '112px', tileFont: sharing ? '21px' : '36px',
        // Somebody is shown as speaking only while sound really comes from their microphone.
        tiles: big && me ? [tile(callWith, callName, c.them, c.phase === 'on' && live.theySpeak, 'them'), tile(me.id, 'You', c.me, c.phase === 'on' && live.meSpeaks, 'me')] : [],

        addLabel: one ? 'Add people: make a circle' : 'Add people to the circle', addWord: one ? 'Create circle' : 'Add to circle',
        addOpen: s.add ? 'true' : 'false', addIsOpen: !!s.add, toggleAdd: () => this.setState({ ...closePops, add: !s.add, picked: [] }),
        addList: canAdd.map((p) => { const on = picked.includes(p.id); return { ...face(p.id), on: on ? 'true' : 'false', line: on ? '$t1' : '$strong', fill: on ? '$t1' : 'transparent', tick: on ? '$ground' : 'transparent', pick: () => this.setState({ picked: on ? picked.filter((x) => x !== p.id) : picked.concat(p.id) }) } }),
        circle: inCircle.map(face), circleCount: inCircle.length + ' of 10', circleLabel: 'A circle of ' + inCircle.map(nameOf).join(', ') + '. ' + inCircle.length + ' of 10 people',
        addCls: picked.length && !full ? 'b main' : 'b line off', makeCircle,

        // an invitation to a group
        canGroup: one && !!chat && !big, groupLabel: 'Add ' + (other?.name ?? '') + ' to a group', groupOpen: s.togroup ? 'true' : 'false', groupIsOpen: !!s.togroup && myGroups.length > 0,
        toggleGroup: () => { if (!myGroups.length) { say('You run no group yet. Make one under Groups'); this.setState(closePops) } else this.setState({ ...closePops, togroup: !s.togroup }) },
        groupList: myGroups.map((g) => {
          const isIn = g.members.includes(other.id)
          const asked = g.invited.some((v) => v.id === other.id)
          const fixed = isIn || asked
          return {
            name: g.name, ...tileOf(g, '$pick'), cls: fixed ? 'opt in' : 'opt', fixed: fixed ? 'true' : 'false', pops: fixed ? 'false' : 'dialog', fg: fixed ? '$t4' : '$t1', hasTick: isIn, hasWord: asked && !isIn,
            label: isIn ? g.name + ', ' + other.name + ' is in it' : asked ? g.name + ', ' + other.name + ' is invited' : 'Invite ' + other.name + ' to ' + g.name,
            pick: () => { if (!fixed) this.setState({ ...closePops, ask: g.id, askRole: 'Contributor' }) },
          }
        }),
        askOpen: !!askG, askTitle: askG ? 'Invite ' + (other?.name ?? '') + ' to ' + askG.name + '?' : '', askMark: askG ? tileOf(askG, '$pick').mark : '', askTile: askG ? tileOf(askG, '$pick').tile : '$pick', closeAsk: () => this.setState({ ask: '' }),
        // The role they join with is his to choose as he invites them.
        askRoles: GIVEN_ROLES.map((r) => ({ name: r[0], note: r[1], on: s.askRole === r[0] ? 'true' : 'false', pick: () => this.setState({ askRole: r[0] }) })),
        invite: () => { if (askG && other) hubActions.askIn(askG.id, { person: other.id, role: s.askRole }).then(() => { this.stick = true; this.setState({ ask: '', view: 'talk' }) }).catch(fail) },
        joinOpen: !!join, joinLabel: join ? 'Join ' + join.name : '', joinMark: join ? tileOf(join, '$pick').mark : '', joinTile: join ? tileOf(join, '$pick').tile : '$pick', joinName: join ? join.name : '', joinAbout: join ? join.about : '',
        joinPeople: join ? join.people.map((p) => ({ name: p.name, ...circleOf(p.id, p.name, false) })) : [],
        joinModels: join ? MAKERS.filter((maker) => join.allow[maker[0]]).flatMap((maker) => maker[2]).map((model) => ({ model })) : [],
        joinFrom: join && join.from ? 'Invited by ' + join.from : '', closeJoin: () => this.setState({ join: null }), doJoin: joinNow,

        msgs, typing: writing.length > 0, typingText: writing.map(nameOf).join(' and ') + (writing.length > 1 ? ' are writing' : ' is writing'),
        hasRe: !!reMsg, reWho: reMsg ? nameOf(reMsg.from) : '', reText: reMsg ? lineOf(reMsg) : '', noRe: () => this.setState({ re: '' }),
        emojiOpen: s.emoji ? 'true' : 'false', emojiIsOpen: !!s.emoji, toggleEmoji: () => this.setState({ ...closePops, emoji: !s.emoji }),
        emojis: ['👍', '🎉', '😄', '🙏', '👀', '🔥', '✅', '❤️'].map((e) => ({ e, pick: () => this.setState({ draft: draft + e, emoji: false }) })),
        boxLabel: one ? 'Message to ' + (other?.name ?? '') : 'Message to the circle', boxHint: one ? 'Message ' + (other?.name ?? '') + '…' : 'Message the circle…',
        draft, typeDraft,
        boxH: Math.min(6, lineCount) * 21 + 'px', boxFlow: lineCount > 6 ? 'auto' : 'hidden',
        boxKey: (e) => {
          if (!e) return
          if (e.key === 'Enter' && !e.shiftKey && !(e.nativeEvent && e.nativeEvent.isComposing)) { e.preventDefault(); send() }
          else if (e.key === 'Escape' && reMsg) this.setState({ re: '' })
        },
        atOpen: false, atGroups: [],
        hasChips: s.chips.length > 0, chips: s.chips.map((c) => ({ name: c.name, sign: signOf(c.name), label: 'Take ' + c.name + ' off', off: () => this.setState({ chips: s.chips.filter((x) => x.id !== c.id) }) })),
        addFile: async () => this.addFiles(await pickFiles()),
        canSend, say: send,
        dropOpen: !!s.drag,
        dragOver: (e) => { if (e && e.preventDefault) e.preventDefault(); if (!s.drag && e.dataTransfer && [...e.dataTransfer.types].includes('Files')) this.setState({ drag: true }) },
        dragLeave: (e) => { const to = e && e.relatedTarget; const el = e && e.currentTarget; if (!to || !el || !el.contains || !el.contains(to)) this.setState({ drag: false }) },
        pasteFile: (e) => { if (s.view !== 'talk') return; const list = pasted(e); if (list.length) this.addFiles(list) },
        dropFile: (e) => { if (e && e.preventDefault) e.preventDefault(); this.setState({ drag: false, view: 'talk' }); if (e.dataTransfer && e.dataTransfer.files.length) this.addFiles([...e.dataTransfer.files]) },
        anyOpen: !!s.add || !!s.togroup || !!s.emoji, closeAll: () => this.setState(closePops),
        days,
        hasFile: !!vf, fileName: vf ? vf.name : '', fileSize: vf ? sizeWord(vf.size) : '', fileFrom: vf ? (me && vf.from === me.id ? 'You' : nameOf(vf.from)) : '', fileLook: '', fileText: '',
        fileSrc: vf ? hubActions.fileUrl(vf.id) : '', closeFile: () => this.setState({ file: null }),
      }
    }
  }
