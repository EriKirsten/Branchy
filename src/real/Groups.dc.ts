// @ts-nocheck
// Every group of his, one line each, for real. The picture is the canvas's T3Groups; the groups come from the hub.
// A line opens the group; its menu pins it, opens its set-up, leaves it or (for its owner) deletes it.
// The column of tasks says how many it has, the archived ones left out.
// Reached from a kit's "Use in a new task" with several groups, a line opens that group's dialog for a new task.
import { withStores } from './base'
import { peopleWord, sorted, tileOf } from './groups'
import { hub } from './hub'
import { hubActions } from './hubClient'
import { go, nav, say } from './nav'
import { node } from './node'

const MOST = 20
const PIN = 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7'
const newWord = (n) => n + (n === 1 ? ' new message' : ' new messages')
const taskWord = (n) => n + (n === 1 ? ' task' : ' tasks')
const TILES = 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'

export default (DCLogic) =>
  class RealGroups extends withStores(DCLogic) {
    renderVals() {
      const h = hub.getState()
      const s = { menu: '', leave: '', del: '', delName: '', code: false, codeTyped: '', ...(this.state || {}) }
      const all = sorted(h.groups)
      const pinned = all.filter((g) => g.pinned)
      const full = pinned.length >= MOST
      const fail = (e) => say(e.message)
      // He came with a kit to make a task from: the group he presses gets it.
      const came = String(nav.getState().route.open || '')
      const kit = came.startsWith('kit:') ? node.getState().kits.find((k) => 'kit:' + k.id === came) : null
      if (kit && all.length && !this.toldKit) { this.toldKit = true; setTimeout(() => say('Choose the group for “' + kit.name + '”'), 0) }
      const rowOf = (g) => {
        const off = !g.pinned && full
        const open = s.menu === g.id
        const n = g.members.length
        return {
          name: g.name, ...tileOf(g, '$raised'), href: '#/group/' + g.id + (kit ? '/' + came : ''), infoHref: '#/group/' + g.id + '/setup',
          people: peopleWord(n), tasks: taskWord(g.tasks || 0), role: g.role, asks: false, hasCount: g.unread > 0, count: String(g.unread), countLabel: newWord(g.unread),
          label: g.name + ', ' + peopleWord(n) + ', ' + taskWord(g.tasks || 0) + ', you are ' + g.role.toLowerCase() + (g.unread ? ', ' + newWord(g.unread) : ''),
          menuOpen: open, menuS: open ? 'true' : 'false', moreLabel: 'More for ' + g.name, moreFg: open ? '$t1' : '$t4', moreBg: open ? '$pick' : 'transparent',
          toggleMenu: () => this.setState({ menu: open ? '' : g.id }),
          pinWord: g.pinned ? 'Unpin' : 'Pin', off: off ? 'true' : 'false', isOff: off, pinOp: off ? '.45' : '1', fullWord: MOST + ' of ' + MOST,
          pin: () => { if (off) return; this.setState({ menu: '' }); hubActions.pinGroup(g.id, !g.pinned).catch(fail) },
          askLeave: () => this.setState({ menu: '', leave: g.id }),
          mine: g.role === 'Owner', askDel: () => this.setState({ menu: '', del: g.id, delName: '' }),
        }
      }
      const sections = [['Pinned', pinned, true], [pinned.length ? 'Other groups' : 'Groups', all.filter((g) => !g.pinned), false]]
        .filter((part) => part[1].length)
        .map((part) => ({ name: part[0], count: part[2] ? part[1].length + ' of ' + MOST : String(part[1].length), d: part[2] ? PIN : TILES, fill: part[2] ? '$t4' : 'none', rows: part[1].map(rowOf) }))
      const leaveRow = all.find((g) => g.id === s.leave)
      const delRow = all.find((g) => g.id === s.del)
      const delOk = !!delRow && s.delName.trim() === delRow.name
      const doDelete = () => {
        if (!delOk) return
        hubActions.deleteGroup(delRow.id, s.delName.trim()).catch(fail)
        this.setState({ del: '', delName: '' })
      }
      // A group's code lets him in as a viewer. Eight signs, typed with or without the stroke.
      const codeOk = s.codeTyped.replace(/[^a-z0-9]/gi, '').length === 8
      const joinCode = () => {
        if (!codeOk || this.joining) return
        this.joining = true
        hubActions.joinByCode(s.codeTyped)
          .then((joined) => { this.setState({ code: false, codeTyped: '' }); go('group', joined.id) })
          .catch(fail)
          .finally(() => { this.joining = false })
      }
      return {
        codeOpen: !!s.code, openCode: () => this.setState({ menu: '', code: true, codeTyped: '' }), closeCode: () => this.setState({ code: false, codeTyped: '' }),
        codeTyped: s.codeTyped, typeCode: (e) => this.setState({ codeTyped: String(e.target.value).toUpperCase().slice(0, 12) }),
        codeKey: (e) => { if (e && e.key === 'Enter') joinCode() }, joinCode, codeOff: codeOk ? 'false' : 'true', codeOp: codeOk ? '1' : '.4',
        count: String(all.length),
        plan: all.length + ' of 30 groups',
        sections, none: all.length === 0,
        anyOpen: !!s.menu, closeAll: () => this.setState({ menu: '' }),
        leaveOpen: !!leaveRow, leaveTitle: leaveRow ? 'Leave “' + leaveRow.name + '”?' : '', closeLeave: () => this.setState({ leave: '' }),
        doLeave: () => { if (leaveRow) hubActions.leave(leaveRow.id).catch(fail); this.setState({ leave: '' }) },
        delOpen: !!delRow, delTitle: delRow ? 'Delete “' + delRow.name + '”?' : '',
        delText: delRow ? (delRow.members.length === 1 ? 'Its tasks, its chat and its files go.' : 'Its tasks, its chat and its files go, for all ' + delRow.members.length + ' people.') : '',
        delWant: delRow ? delRow.name : '', delName: s.delName, typeDel: (e) => this.setState({ delName: e.target.value }),
        delOff: delOk ? 'false' : 'true', delOp: delOk ? '1' : '.4', delCur: delOk ? 'pointer' : 'default',
        delKey: (e) => { if (e && e.key === 'Enter') doDelete() }, doDel: doDelete,
        closeDel: () => this.setState({ del: '', delName: '' }),
      }
    }
  }
