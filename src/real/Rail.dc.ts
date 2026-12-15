// @ts-nocheck
// The left side with his own things in it. The picture is the canvas's T3Rail; this is the logic behind it in the real
// program: his conversations (the pinned ones, the rest behind one line), his groups, the people he knows, he himself,
// Settings. A call he is in stands on its person's line with its clock and, under the pointer, mute, stop sharing and hang up.
import { call, callLive, clockOf, inIt } from './call'
import { callActions } from './calling'
import { faceOf, longWhen, ran, subName, whoOf, withStores, wordOf } from './base'
import { pickFiles, squareOf } from './files'
import { sorted, tileOf } from './groups'
import { hub } from './hub'
import { SIGNED_OUT, hubActions } from './hubClient'
import { go, nav, say } from './nav'
import { actions, node } from './node'
import { groupOf as workGroupOf, hrefOf, markOf } from './tasks'

const PERSON_COLOURS = ['#1f3d3a', '#3d321f', '#4a2330', '#27314d']
export const colourOf = (id) => PERSON_COLOURS[[...String(id)].reduce((n, ch) => (n * 31 + ch.charCodeAt(0)) % 997, 7) % PERSON_COLOURS.length]
/** Whether the rest of his conversations stands open; kept while the program runs, so going to another place does not fold it. */
let keptOpenT = false
let keptOpenG = false
/** What stood on the left when the pins were last looked at, for his conversations and for his groups. */
const before = { t: null, g: null }
const ids = (list) => list.map((x) => x.id)
/**
 * A pin or an unpin never folds the rest away: whether the rest has to open because the pins changed and something
 * that stood on the left would otherwise go out of sight. "fixed" is the arrow he pressed himself, which is left alone.
 */
const staysShown = (kind, pins, shown, rest, open, fixed) => {
  const was = before[kind]
  const key = pins.join(' ')
  const stays = !fixed && !open && !!was && was.key !== key && (was.open || was.shown.some((id) => rest.includes(id)))
  before[kind] = { key, shown, open: open || stays }
  return stays
}
export const marksOf = (name) => String(name || '?').slice(0, 2).toUpperCase()
const shown = (url) => 'center / cover no-repeat url("' + url + '")'
/** The picture a person chose, as what fills their circle. Nothing when they have none, or are not somebody he knows. */
export const pictureOf = (id) => {
  const h = hub.getState()
  const who = h.me && h.me.id === id ? h.me : h.people.find((p) => p.id === id)
  return who && who.picture ? shown(hubActions.pictureUrl(who.id, who.picture)) : ''
}
/** A person's circle: their picture, else two letters of their name on their colour (his own on the light one). */
export const circleOf = (id, name, mine) => {
  const picture = pictureOf(id)
  return { mark: picture ? '' : mine ? String(name || '').slice(0, 2) : marksOf(name), bg: picture || (mine ? '$t1' : colourOf(id)), fg: mine ? '$ground' : '$t1' }
}
/**
 * The dot beside a person's picture, so nobody has to open them to see it: green for online, amber for
 * away, red for busy (do not disturb), grey for offline or when no screen of theirs is connected.
 * Somebody in a call keeps their dot; their line says "In a call" (`callSign`, below).
 */
export const dotOf = (status, online) => (!online || status === 'Offline' ? '$unlit' : status === 'Busy' ? '$red' : status === 'Away' ? '$amber' : '$green')

export default (DCLogic) =>
  class RealRail extends withStores(DCLogic) {
    mounted() {
      // The clock of his call, and whether the other speaks, change every second or faster.
      this.offLive = callLive.subscribe(() => { if (inIt(call.getState().phase)) this.forceUpdate() })
    }

    unmounted() {
      if (this.offLive) this.offLive()
    }

    renderVals() {
      const pr = this.props || {}
      const n = node.getState()
      const h = hub.getState()
      // Where he is comes from the program, not from the screen that draws the left side.
      const route = nav.getState().route
      const place = { home: 'home', groups: 'groups', terminal: 'terminal', conversation: 'terminal', studio: 'board', market: 'market', settings: 'settings', person: 'people', group: 'groups', task: 'groups' }[route.place] || pr.place || 'home'
      // On a task of a group the line of his conversation that is the work on it is the one he is at; without one, the group.
      // A task opened from its group shows the first agent he put on it: that one's row is the place he is at.
      const atTask = route.place === 'task' ? n.conversations.filter((c) => c.groupTask === route.id && c.group === route.open && !!workGroupOf(c)).sort((a, b) => a.createdAt - b.createdAt)[0] : null
      const cur = route.place === 'task' ? (atTask ? atTask.id : route.open) : route.place === 'conversation' || route.place === 'person' || route.place === 'group' ? route.id : ''
      const st = this.state || {}
      const first = String(pr.open || '').split(':')
      const folds = n.settings.fold === true
      const fluid = st.fluid !== undefined ? st.fluid : folds
      const width = Math.max(176, Math.min(300, st.w || Number(n.settings.railWidth) || 240))
      const on = { fg: '$t1', bg: '$raised' }
      const off = { fg: '$t3', bg: 'transparent' }
      const noop = () => {}
      const quiet = (e) => {
        if (e && e.preventDefault) e.preventDefault()
        if (e && e.stopPropagation) e.stopPropagation()
      }
      const placeDefs = [
        ['home', 'Home', '#/home', 'M3 11l9-8 9 8M5 10v10h14V10'],
        ['groups', 'Groups', '#/groups', 'M8 11a3 3 0 100-6 3 3 0 000 6zM16 11a3 3 0 100-6 3 3 0 000 6zM2 20a6 6 0 0112 0M14 14a6 6 0 018 6'],
        ['terminal', 'Terminal', '#/terminal', 'M4 6l6 6-6 6M12 18h8'],
        ['board', 'Studio', '#/studio', 'M4 5h16v14H4zM4 15l5-5 4 4 3-3 4 4'],
        ['market', 'Market', '#/market', 'M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6'],
      ]
      const convs = n.conversations
      const sel = (id) => (id === cur ? on : off)
      const does = { write: 'writing', run: 'running a command', read: 'reading', think: 'thinking', ask: 'needs you', rest: 'at rest', stop: 'stopped', '': '' }
      // The pinned ones always show. With nothing pinned, the three he used last stand there instead.
      const pinnedAll = convs.filter((c) => c.pinned)
      const pinnedC = (pinnedAll.length ? pinnedAll : convs.slice(0, 3)).slice(0, 20)
      const restC = convs.filter((c) => !pinnedC.includes(c))
      const autoT = keptOpenT || first[0] === 'lists' || restC.some((c) => c.id === cur)
      if (staysShown('t', ids(pinnedAll), ids(pinnedC), ids(restC), st.openT !== undefined ? st.openT : autoT, st.openT !== undefined)) keptOpenT = true
      const openT = st.openT !== undefined ? st.openT : keptOpenT || autoT
      const people = h.state === 'signedIn' ? h.chats.filter((c) => c.kind === 'direct' || c.kind === 'circle') : []
      // His groups: the pinned ones always show. With none pinned, the first three stand there instead.
      const groupsAll = h.state === 'signedIn' ? sorted(h.groups) : []
      const pinnedGAll = groupsAll.filter((g) => g.pinned)
      const pinnedG = (pinnedGAll.length ? pinnedGAll : groupsAll.slice(0, 3)).slice(0, 20)
      const restG = groupsAll.filter((g) => !pinnedG.includes(g))
      const autoG = keptOpenG || restG.some((g) => g.id === cur)
      if (staysShown('g', ids(pinnedGAll), ids(pinnedG), ids(restG), st.openG !== undefined ? st.openG : autoG, st.openG !== undefined)) keptOpenG = true
      const openG = st.openG !== undefined ? st.openG : keptOpenG || autoG
      const personOf = (id) => h.people.find((p) => p.id === id)
      const otherOf = (chat) => personOf(chat.members.find((m) => m !== h.me?.id))
      // the call this window is in, if any
      const kc = call.getState()
      const callMine = inIt(kc.phase) && !!kc.call
      const callClock = callMine && kc.phase === 'on' ? clockOf(kc.connectedAt, callLive.getState().now || Date.now()) : ''
      const muted = callMine && !kc.me.mic

      // what is open on top of the left side: a menu, a dialog, his own pop-up
      const key = String(pr.open || '')
      const ui0 = { key, menu: first[0] === 'menu' ? { kind: 't', id: first[1] } : null, dlg: ['info', 'del'].includes(first[0]) ? { view: first[0], id: first[1] } : null, me: first[0] === 'me' }
      const ui = st.ui && st.ui.key === key ? st.ui : ui0
      const menu = ui.menu
      const dlg = ui.dlg
      const meOpen = ui.me
      const setUi = (part, more) => this.setState({ ui: { ...ui, ...part }, ...(more || {}) })
      const shownC = pinnedC.concat(openT ? restC : [])
      const shownG = pinnedG.concat(openG ? restG : [])
      const rowTopT = (i) => 248 + 30 * i
      const rowTopG = (i) => 248 + 30 * shownC.length + (restC.length && !openT ? 24 : 0) + 42 + 30 * i
      const rowTopP = (i) => (typeof window !== 'undefined' ? window.innerHeight - 30 : 900) - 54 - 30 * (people.length - i)
      const yOf = (e, fallback) => {
        const el = e && e.currentTarget
        const nav = el && el.closest ? el.closest('nav') : null
        if (!nav || !nav.getBoundingClientRect) return fallback
        return Math.round(el.getBoundingClientRect().top - nav.getBoundingClientRect().top) - 3
      }
      const convOf = (c, i) => {
        const here = c.id === cur
        const isOpen = !!menu && menu.kind === 't' && menu.id === c.id
        const face = faceOf(c)
        const word = wordOf(c)
        return {
          title: c.title, model: whoOf(c), face, href: hrefOf(c), cur: here ? 'page' : 'false', ...sel(c.id),
          inGroup: !!workGroupOf(c), mark: markOf(c), hasWord: !!word && !here, word, menuS: isOpen ? 'true' : 'false', moreLabel: 'More for ' + c.title,
          more: (e) => { quiet(e); setUi({ menu: isOpen ? null : { kind: 't', id: c.id, y: yOf(e, rowTopT(i)) }, me: false }) },
          tip: c.title + ', ' + whoOf(c) + (word && !here ? ', ' + word.toLowerCase() : does[face] ? ', ' + does[face] : ''),
        }
      }
      const groupOf = (g, i) => {
        const here = g.id === cur
        const isOpen = !!menu && menu.kind === 'g' && menu.id === g.id
        // An agent of his own in the group needs him, or answered and was not opened: the word the agent's own row has.
        const own = n.conversations.filter((c) => c.group === g.id && !!workGroupOf(c))
        const word = own.some((c) => c.state === 'approve' || c.state === 'asks') ? 'Asks' : own.some((c) => c.state === 'replied') ? 'Replied' : ''
        return {
          name: g.name, ...tileOf(g, '$raised'), href: '#/group/' + g.id, cur: here ? 'page' : 'false', ...sel(g.id), asks: !!word && !here, word, hasCount: g.unread > 0 && !here, count: String(g.unread),
          menuS: isOpen ? 'true' : 'false', moreLabel: 'More for ' + g.name, more: (e) => { quiet(e); setUi({ menu: isOpen ? null : { kind: 'g', id: g.id, y: yOf(e, rowTopG(i)) }, me: false }) },
          ringShadow: 'none', tip: g.name + (word && !here ? ', an agent ' + (word === 'Asks' ? 'asks' : 'replied') : '') + (g.unread ? ', ' + g.unread + (g.unread === 1 ? ' new message' : ' new messages') : ''),
        }
      }
      const many = (count, word) => '+' + (count > 99 ? '99' : count) + ' ' + word + (count === 1 ? '' : 's')
      const terms = shownC.map(convOf)

      // the menu of a row
      const icons = { pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7', info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 7.6v.4', del: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', leave: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9' }
      const opt = (name, d, run, more) => ({ name, d, run: run || noop, isBtn: true, isLink: false, href: '', fg: '$t2', rule: false, side: '', ...(more || {}) })
      let opts = []
      let menuLabel = ''
      if (menu && menu.kind === 't') {
        const c = convs.find((x) => x.id === menu.id)
        if (c) {
          menuLabel = 'More for ' + c.title
          opts = [
            opt(c.pinned ? 'Unpin' : 'Pin', icons.pin, () => { setUi({ menu: null }); if (c.pinned || pinnedAll.length < 20) actions.change(c.id, { pinned: !c.pinned }) }, { side: c.pinned ? '' : pinnedAll.length + ' of 20' }),
            opt('Info', icons.info, () => setUi({ menu: null, dlg: { view: 'info', id: c.id } })),
            opt('Delete…', icons.del, () => setUi({ menu: null, dlg: { view: 'del', id: c.id } }), { fg: '#f27f7f', rule: true }),
          ]
        }
      }
      if (menu && menu.kind === 'p') {
        const chat = people.find((x) => x.id === menu.id)
        if (chat) {
          const other = otherOf(chat)
          menuLabel = 'More for ' + (other?.name ?? 'this conversation')
          const far = { call: 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z', add: 'M8 11a3 3 0 100-6 3 3 0 000 6zM2 20a6 6 0 0112 0M18 8v6M15 11h6' }
          opts = chat.kind === 'circle'
            ? [opt('Leave circle…', icons.leave, () => setUi({ menu: null, dlg: { view: 'cleave', id: chat.id } }), { fg: '#f27f7f' })]
            : [
                opt('Call', far.call, () => { setUi({ menu: null }); go('person', chat.id); callActions.start(chat.id) }),
                opt('Add to a group…', far.add, () => { setUi({ menu: null }); go('person', chat.id, 'group') }),
                opt('Remove…', icons.del, () => setUi({ menu: null, dlg: { view: 'pdel', id: chat.id } }), { fg: '#f27f7f', rule: true }),
              ]
        }
      }
      if (menu && menu.kind === 'g') {
        const g = groupsAll.find((x) => x.id === menu.id)
        if (g) {
          menuLabel = 'More for ' + g.name
          opts = [
            opt(g.pinned ? 'Unpin' : 'Pin', icons.pin, () => { setUi({ menu: null }); if (g.pinned || pinnedGAll.length < 20) hubActions.pinGroup(g.id, !g.pinned).catch((e) => say(e.message)) }, { side: g.pinned ? '' : pinnedGAll.length + ' of 20' }),
            opt('Info', icons.info, noop, { isBtn: false, isLink: true, href: '#/group/' + g.id + '/setup' }),
            opt('Leave group…', icons.leave, () => setUi({ menu: null, dlg: { view: 'leave', id: g.id } }), { fg: '#f27f7f', rule: true }),
          ].concat(g.role === 'Owner' ? [opt('Delete group…', icons.del, () => setUi({ menu: null, dlg: { view: 'gdel', id: g.id } }, { gDraft: '' }), { fg: '#f27f7f' })] : [])
        }
      }
      const mIdx = menu && menu.kind === 't' ? shownC.findIndex((c) => c.id === menu.id) : menu && menu.kind === 'g' ? shownG.findIndex((g) => g.id === menu.id) : menu ? people.findIndex((c) => c.id === menu.id) : -1
      const menuTop = menu ? (menu.y !== undefined ? menu.y : menu.kind === 't' ? rowTopT(Math.max(0, mIdx)) : menu.kind === 'g' ? rowTopG(Math.max(0, mIdx)) : rowTopP(Math.max(0, mIdx))) : 0

      // the dialogs
      const dc = dlg && (dlg.view === 'info' || dlg.view === 'del') ? convs.find((x) => x.id === dlg.id) : null
      const dchat = dlg && (dlg.view === 'pdel' || dlg.view === 'cleave') ? people.find((x) => x.id === dlg.id) : null
      const dother = dchat ? otherOf(dchat) : null
      const sub = dc ? n.subscriptions.find((s) => s.id === dc.account) : null
      const dg = dlg && (dlg.view === 'leave' || dlg.view === 'gdel') ? groupsAll.find((x) => x.id === dlg.id) : null
      const gDraft = String(st.gDraft || '')
      const gMatch = !!dg && gDraft.trim() === dg.name
      const deleting = !!dlg && dlg.view === 'gdel' && !!dg
      const closeDlg = () => setUi({ dlg: null }, { termDraft: undefined, tagDraft: '', tagBad: '', gDraft: '' })
      const asks = {
        del: { title: 'Delete ' + (dc?.title ?? '') + '?', text: (dc && n.studios.some((x) => x.conversation === dc.id) ? 'The conversation and its studio go.' : 'The conversation goes.') + ' The files in its folder stay.', verb: 'Delete conversation', run: () => { if (dc) actions.remove(dc.id).catch((e) => say(e.message)); setUi({ dlg: null }) } },
        pdel: { title: 'Remove ' + (dother?.name ?? '') + '?', text: 'Your conversation with ' + (dother?.name ?? 'them') + ' goes from your list.', verb: 'Remove person', run: () => { if (dchat) hubActions.leave(dchat.id).catch((e) => say(e.message)); setUi({ dlg: null }) } },
        cleave: { title: 'Leave this circle?', text: 'You no longer get its messages. The others stay in it.', verb: 'Leave circle', run: () => { if (dchat) hubActions.leave(dchat.id).catch((e) => say(e.message)); setUi({ dlg: null }) } },
        leave: { title: 'Leave ' + (dg?.name ?? '') + '?', text: 'You lose its chat. The others stay in it.', verb: 'Leave group', run: () => { if (dg) hubActions.leave(dg.id).catch((e) => say(e.message)); setUi({ dlg: null }) } },
        gdel: {
          title: 'Delete ' + (dg?.name ?? '') + '?', text: 'Its tasks, its chat and its files go for everyone. Type the name of the group to delete it.', verb: 'Delete group',
          run: () => { if (!gMatch) return; hubActions.deleteGroup(dg.id, gDraft.trim()).catch((e) => say(e.message)); setUi({ dlg: null }, { gDraft: '' }) },
        },
      }
      // Adding a person: the canvas draws no place for it, so the left side's own question is used, with its field for the tag.
      const tagDraft = String(st.tagDraft || '')
      const tagOk = /^.{2,}#[0-9]{4}$/.test(tagDraft.trim())
      const adding = !!dlg && dlg.view === 'padd'
      const addByTag = async () => {
        if (!tagOk || this.addingNow) return
        this.addingNow = true
        try {
          const made = await hubActions.add(tagDraft.trim())
          setUi({ dlg: null }, { tagDraft: '', tagBad: '' })
          go('person', made.id)
        } catch (e) {
          this.setState({ tagBad: e.message })
        } finally {
          this.addingNow = false
        }
      }
      asks.padd = { title: 'Add a person', text: st.tagBad || 'Write their tag: their name and four digits. They find it under their own name, bottom left.', verb: 'Add', run: addByTag }
      const ask = asks[dlg ? dlg.view : 'del'] || asks.del

      // he himself: the account on the hub when he is signed in, else what this computer remembers
      const local = n.settings.me || {}
      const me = { name: h.me?.name || local.name || 'You', status: h.me?.status || local.status || 'Online', bio: h.me?.bio || '' }
      const meDraft = { ...me, ...(st.meDraft || {}) }
      const letters = (v) => String(v || '').replace(/[^A-Za-zÀ-ÿ]/g, '').slice(0, 20)
      const tag = h.me?.tag || ''
      const myCircle = circleOf(h.me?.id, me.name, true)
      // The picture he chose in the pop-up and has not saved yet.
      const picDraft = st.picDraft
      const dropDraft = () => { if (picDraft) URL.revokeObjectURL(picDraft.url) }

      const infoLines = dc
        ? [
            ['Model', dc.tool === 'shell' ? 'A plain shell' : dc.model + (dc.effort ? ' · ' + dc.effort : ''), ''],
            ['Subscription', subName(sub), ''],
            ['Mode', dc.tool === 'shell' ? '' : dc.mode, ''],
            ['Folder', dc.folder, 'mono'],
            ['Started', longWhen(dc.createdAt), 'num'],
            ['Last used', longWhen(dc.updatedAt), 'num'],
            ['Working for', dc.workingSince ? ran(Date.now() - dc.workingSince) : '', 'num'],
          ]
        : []

      return {
        w: fluid ? '56px' : width + 'px', small: fluid, wide: !fluid, panelCls: fluid ? 'rpeek' : '', panelW: (fluid ? 240 : width) + 'px',
        hold: fluid && (!!menu || meOpen || !!ui.sw || !!dlg) ? 'true' : 'false', noop,
        fold: (e) => { const el = e && e.currentTarget; if (el && el.blur) el.blur(); this.setState({ fluid: !fluid }); actions.settings({ fold: !fluid }) },
        pinned: fluid ? 'false' : 'true',
        foldLabel: fluid ? 'Keep the left side open' : 'Fold the left side; it opens under the pointer', foldTip: fluid ? 'Keep open' : 'Fold', foldFg: fluid ? '$t1' : '$t4',
        places: placeDefs.map((p) => { const here = p[0] === place && !cur; return { label: p[1], href: p[2], d: p[3], isLink: !here, isHere: here, hereLabel: p[1] + ', you are here. Press to ' + (fluid ? 'keep the left side open' : 'fold the left side'), ...(p[0] === place && !cur ? on : off) } }),
        terms, stripTerms: pinnedC.slice(0, 6).map(convOf), hasMoreT: convs.length > Math.min(6, pinnedC.length), stripMoreT: '+' + Math.min(99, convs.length - Math.min(6, pinnedC.length)),
        showMoreT: restC.length > 0 && !openT, canLessT: restC.length > 0 && openT, moreT: many(restC.length, 'terminal'), moreTLabel: convs.length - Math.min(6, pinnedC.length) + ' more terminals', toggleT: () => { keptOpenT = !openT; setUi({ menu: null }, { openT: !openT }) },
        groups: shownG.map(groupOf), stripGroups: pinnedG.slice(0, 6).map(groupOf), hasMoreG: groupsAll.length > Math.min(6, pinnedG.length), stripMoreG: '+' + Math.min(99, groupsAll.length - Math.min(6, pinnedG.length)),
        showMoreG: restG.length > 0 && !openG, canLessG: restG.length > 0 && openG, moreG: many(restG.length, 'group'), moreGLabel: groupsAll.length - Math.min(6, pinnedG.length) + ' more groups', toggleG: () => { keptOpenG = !openG; setUi({ menu: null }, { openG: !openG }) },
        persons: people.map((chat, i) => {
          const other = otherOf(chat)
          const circle = chat.kind === 'circle'
          const names = circle ? chat.members.filter((m) => m !== h.me?.id).map((m) => personOf(m)?.name ?? '?').join(', ') : other?.name ?? '?'
          const isOpen = !!menu && menu.kind === 'p' && menu.id === chat.id
          const online = circle ? true : !!other?.online
          const one = circleOf(other?.id, names, false)
          // A circle is drawn as two of its people.
          const two = circle ? chat.members.filter((m) => m !== h.me?.id).slice(0, 2).map((m) => circleOf(m, personOf(m)?.name ?? '?', false)) : []
          // his own call stands on this line; one that rings for him shows the phone, as does a person who is in a call
          const mine = callMine && kc.call.chat === chat.id
          const ringsHere = kc.phase === 'in' && !!kc.call && kc.call.chat === chat.id
          const busy = !circle && !mine && (ringsHere || (online && !!other?.inCall))
          return {
            hasDots: !mine, menuS: isOpen ? 'true' : 'false', moreLabel: 'More for ' + names,
            more: (e) => { quiet(e); setUi({ menu: isOpen ? null : { kind: 'p', id: chat.id, y: yOf(e, rowTopP(i)) }, me: false }) },
            title: names, pMark: circle ? '' : one.mark, pBg: circle ? 'transparent' : one.bg, aBg: two[0]?.bg ?? 'transparent', aMark: two[0]?.mark ?? '', bBg: two[1]?.bg ?? 'transparent', bMark: two[1]?.mark ?? '', ring: '0', pOp: online ? '1' : '.45', isOne: !circle, isCircle: circle, hasDot: !circle && !!other, dot: dotOf(other?.status, !!other?.online),
            inCall: busy, callSign: ringsHere ? 'Calls you' : 'In a call', myCall: mine, picCls: mine && kc.phase === 'on' && kc.them.mic && callLive.getState().theySpeak ? 'speak' : '', invited: false, hasCount: chat.unread > 0 && chat.id !== cur, count: String(chat.unread),
            href: '#/person/' + chat.id + (mine ? '/call' : ''), cur: chat.id === cur ? 'page' : 'false', ...sel(chat.id), ...(mine && chat.id !== cur ? { bg: '$lift' } : {}), fg: chat.id === cur || mine ? '$t1' : online ? '$t2' : '$t4',
            tip: mine ? (kc.phase === 'on' ? 'In a call with ' + names + ', ' + callClock : kc.phase === 'out' ? 'Calling ' + names : 'Connecting to ' + names) + '. Press to open it'
              : ringsHere ? names + ' calls you. Press to open'
              : names + (circle ? ', a circle' : online ? ', online' : ', offline') + (busy ? ', in a call' : '') + (chat.unread ? ', ' + chat.unread + (chat.unread === 1 ? ' new message' : ' new messages') : ''),
          }
        }),
        callClock, sharing: callMine && kc.me.screen, micS: muted ? 'true' : 'false', micLabel: muted ? 'Switch your microphone on' : 'Switch your microphone off', micTip: muted ? 'Unmute' : 'Mute', micFg: muted ? '#f27f7f' : '$t3',
        micD: muted ? 'M12 4a2.5 2.5 0 012.5 2.5V11M9.5 9v2a2.5 2.5 0 004 2M6 11a6 6 0 0010 4.3M12 17v3M4 4l16 16' : 'M12 4a2.5 2.5 0 00-2.5 2.5V11a2.5 2.5 0 005 0V6.5A2.5 2.5 0 0012 4zM6 11a6 6 0 0012 0M12 17v3',
        flipMic: (e) => { quiet(e); callActions.mic() }, stopShare: (e) => { quiet(e); callActions.stopShare() }, hangUp: (e) => { quiet(e); callActions.end() },
        hasMyDot: !!h.me, myDot: dotOf(me.status, true),
        myName: me.name, myMark: myCircle.mark, myBg: myCircle.bg, myOp: me.status === 'Offline' ? '.5' : '1', hasStatus: me.status !== 'Online', statusWord: me.status,
        meS: meOpen ? 'true' : 'false', meOpen, meLabel: me.name + ', ' + me.status.toLowerCase() + '. Your name, picture and how others see you',
        flipMe: () => { dropDraft(); setUi({ me: !meOpen, menu: null }, { meDraft: undefined, copied: false, picDraft: undefined }) },
        nameDraft: meDraft.name, nameCount: meDraft.name.length + '/20', typeMyName: (e) => this.setState({ meDraft: { ...meDraft, name: letters(e && e.target && e.target.value) } }),
        myTag: tag || 'Sign in to get your tag', draftMark: picDraft || myCircle.mark === '' ? '' : (meDraft.name || me.name).slice(0, 2), draftBg: picDraft ? shown(picDraft.url) : myCircle.bg, draftOp: meDraft.status === 'Offline' ? '.5' : '1',
        copyWord: !tag ? '' : st.copied ? 'Copied' : 'Copy', copyTag: () => { if (tag && navigator.clipboard) navigator.clipboard.writeText(tag); this.setState({ copied: true }) },
        statuses: ['Online', 'Away', 'Busy', 'Offline'].map((name) => ({ name, isOn: meDraft.status === name, on: meDraft.status === name ? 'true' : 'false', fg: meDraft.status === name ? '$t1' : '$t2', pick: () => this.setState({ meDraft: { ...meDraft, status: name } }) })),
        // The picture lives with his account on the hub: without one there is nowhere to keep it.
        pickPicture: async () => {
          if (h.state !== 'signedIn') { say('Sign in to choose a picture'); return }
          const file = (await pickFiles('image/png,image/jpeg,image/webp,image/gif'))[0]
          if (!file) return
          try {
            const blob = await squareOf(file)
            dropDraft()
            this.setState({ picDraft: { blob, url: URL.createObjectURL(blob) } })
          } catch {
            say('That file is not a picture')
          }
        },
        // His bio lives with his account on the hub, as his picture does. The people who see him read it.
        bioDraft: meDraft.bio, bioCount: meDraft.bio.length + '/190', typeBio: (e) => this.setState({ meDraft: { ...meDraft, bio: String((e && e.target && e.target.value) || '').slice(0, 190) } }),
        // "Switch": the accounts that were signed in on this computer. One whose sign-in is kept opens at
        // once; one that was signed out asks for its password on the start screen.
        swOpen: !!ui.sw, openSwitch: () => { dropDraft(); setUi({ me: false, sw: true, menu: null }, { meDraft: undefined, picDraft: undefined }) }, closeSwitch: () => setUi({ sw: false }),
        swRows: [...h.accounts].sort((a, b) => Number(!!h.me && b.id === h.me.id) - Number(!!h.me && a.id === h.me.id)).map((a) => {
          const here = !!h.me && a.id === h.me.id
          const picture = hubActions.accountPicture(a.id)
          return {
            name: a.name, tag: a.tag, mark: picture ? '' : a.name.slice(0, 2), bg: picture ? shown(picture) : '$t1', isHere: here, cur: here ? 'true' : 'false',
            label: a.name + (here ? ', the account you are in' : a.signedIn ? ', switch to this account' : ', sign in to this account'),
            pick: () => {
              setUi({ sw: false })
              if (here) return
              // A sign-in that its hub ended asks for the password, on the start screen; anything else is said here.
              if (a.signedIn) hubActions.switchTo(a.id).catch((e) => (e.message === SIGNED_OUT ? hubActions.toStart('in:' + a.id) : say(e.message)))
              else hubActions.toStart('in:' + a.id)
            },
          }
        }),
        addAccount: () => { setUi({ sw: false }); hubActions.toStart('add') }, toStart: () => { setUi({ sw: false }); hubActions.toStart() },
        saveMe: () => {
          const next = { name: meDraft.name || me.name, status: meDraft.status }
          actions.settings({ me: next })
          if (h.state === 'signedIn') {
            hubActions.me(meDraft.bio.trim() !== me.bio ? { ...next, bio: meDraft.bio.trim() } : next).catch((e) => say(e.message))
            if (picDraft) hubActions.picture(picDraft.blob).catch((e) => say(e.message))
          }
          dropDraft()
          setUi({ me: false }, { meDraft: undefined, picDraft: undefined })
        },
        setCur: place === 'settings' ? 'page' : 'false', setFg: place === 'settings' ? '$t1' : '$t4', setBg: place === 'settings' ? '$raised' : 'transparent',
        menuOpen: !!menu && opts.length > 0, menuLabel, opts, closeMenu: () => setUi({ menu: null }), menuX: (fluid ? 240 : width) - 10 + 'px',
        menuY: Math.max(8, Math.min((typeof window !== 'undefined' ? window.innerHeight - 30 : 900) - 16 - 31 * opts.length - (opts.some((o) => o.rule) ? 9 : 0), menuTop)) + 'px',
        canAddPerson: h.state === 'signedIn', addPerson: () => setUi({ dlg: { view: 'padd', id: '' }, menu: null, me: false }, { tagDraft: '', tagBad: '' }),
        dlgOpen: !!dlg && (!!dc || !!dchat || !!dg || adding), isInfo: !!dlg && dlg.view === 'info' && !!dc, isAsk: !!dlg && dlg.view !== 'info', closeDlg,
        typed: deleting ? gDraft : tagDraft,
        typeName: (e) => { const text = String((e && e.target && e.target.value) || ''); this.setState(deleting ? { gDraft: text.slice(0, 40) } : { tagDraft: text.slice(0, 30), tagBad: '' }) },
        typeTermName: (e) => this.setState({ termDraft: String((e && e.target && e.target.value) || '').slice(0, 60) }),
        saveTerm: () => {
          const title = (st.termDraft !== undefined ? st.termDraft : dc?.title ?? '').trim()
          if (dc && title && title !== dc.title) actions.change(dc.id, { title })
          setUi({ dlg: null }, { termDraft: undefined })
        },
        d: {
          label: 'Info: ' + (dc?.title ?? ''), model: dc ? whoOf(dc) : '', face: dc ? faceOf(dc) : '', nameDraft: st.termDraft !== undefined ? st.termDraft : dc?.title ?? '',
          lines: infoLines.filter((l) => l[1]).map((l) => ({ name: l[0], value: l[1], cls: l[2] })),
          pinS: dc?.pinned ? 'true' : 'false', pinBg: dc?.pinned ? '$t1' : '$strong', pinX: dc?.pinned ? '14px' : '2px', pinKnob: dc?.pinned ? '$ground' : '$t2',
          flipPin: () => { if (dc) actions.change(dc.id, { pinned: !dc.pinned }) },
          askDelete: () => setUi({ dlg: { view: 'del', id: dc?.id } }),
        },
        q: deleting
          ? { title: ask.title, text: ask.text, typed: true, name: dg.name, fieldLabel: 'Type ' + dg.name, verb: ask.verb, run: ask.run, deadS: gMatch ? 'false' : 'true', bg: gMatch ? '$rtint' : '$pick', fg: gMatch ? '#f27f7f' : '$t4', op: gMatch ? '1' : '.7' }
          : adding
          ? { title: ask.title, text: ask.text, typed: true, name: 'name#1234', fieldLabel: 'Their tag', verb: ask.verb, run: ask.run, deadS: tagOk ? 'false' : 'true', bg: tagOk ? '$t1' : '$pick', fg: tagOk ? '$ground' : '$t4', op: tagOk ? '1' : '.7' }
          : { title: ask.title, text: ask.text, typed: false, name: '', fieldLabel: '', verb: ask.verb, run: ask.run, deadS: 'false', bg: '$rtint', fg: '#f27f7f', op: '1' },
        dragging: !!st.grab,
        grab: (e) => this.setState({ grab: { x: e.clientX, w: width } }),
        drag: (e) => { if (st.grab) this.setState({ w: Math.max(176, Math.min(300, st.grab.w + e.clientX - st.grab.x)) }) },
        drop: () => { if (st.w) actions.settings({ railWidth: st.w }); this.setState({ grab: null }) },
      }
    }
  }
