// @ts-nocheck
// The Terminal page with his own conversations: one line each, under "Waiting for you", "Working" and "At rest".
// The picture is the canvas's T3Terms. A working line shows the word and the step of its agent as the node tells them.
import { faceOf, ran, shortWhen, whoOf, withStores, wordOf } from './base'
import { go } from './nav'
import { actions, node } from './node'
import { groupOf, hrefOf, inLabelOf, markOf } from './tasks'

export default (DCLogic) =>
  class RealTerms extends withStores(DCLogic) {
    mounted() {
      // The clocks of the working lines walk.
      this.timer = setInterval(() => { if (node.getState().conversations.some((c) => c.state === 'working')) this.forceUpdate() }, 1000)
    }

    unmounted() {
      clearInterval(this.timer)
    }

    renderVals() {
      const pr = this.props || {}
      const n = node.getState()
      const s = { newOpen: pr.open === 'new', menu: '', railOpen: '', asked: 0, ...(this.state || {}) }
      const convs = n.conversations
      const pinnedCount = convs.filter((c) => c.pinned).length
      const glyphs = {
        ask: { ring: '$red', dash: 'none', disc: 'none', d: 'M7 4.2v3.2M7 9.7v.1', fill: 'none', line: '$red' },
        work: { ring: '$green', dash: 'none', disc: 'none', d: 'M7 3.5a3.5 3.5 0 010 7z', fill: '$green', line: 'none' },
        rest: { ring: '$t4', dash: 'none', disc: 'none', d: '', fill: 'none', line: 'none' },
      }
      const kindOf = (c) => (c.state === 'working' ? 'work' : wordOf(c) ? 'ask' : 'rest')
      const names = [['ask', 'Waiting for you'], ['work', 'Working'], ['rest', 'At rest']]
      const order = (what, id) => () => this.setState({ menu: '', asked: s.asked + 1, railOpen: what + ':' + id + ':' + (s.asked + 1) })
      // When a line's step changes, the old one leaves upward and the new one comes from below.
      this.steps = this.steps || {}
      const sections = names
        .map((name) => {
          const list = convs.filter((c) => kindOf(c) === name[0])
          return {
            name: name[1], count: String(list.length), ...glyphs[name[0]],
            rows: list.map((c) => {
              const live = c.state === 'working'
              const now = c.word + '|' + c.step
              const kept = this.steps[c.id] || { now: '', prevWord: '', prevStep: '', turn: 0 }
              if (live && kept.now !== now) {
                const [prevWord, prevStep] = kept.now ? kept.now.split('|') : ['', '']
                this.steps[c.id] = { now, prevWord, prevStep, turn: kept.turn + 1 }
              }
              const step = this.steps[c.id] || kept
              const badge = wordOf(c)
              return {
                title: c.title, titleFg: name[0] === 'rest' ? '$t2' : '$t1', model: whoOf(c), sub: c.tool === 'shell' ? 'A plain shell' : c.model + (c.effort ? ' · ' + c.effort : ''),
                href: hrefOf(c), label: c.title + ', ' + whoOf(c) + ', ' + (badge || name[1]).toLowerCase(), inGroup: !!groupOf(c), mark: markOf(c), inLabel: inLabelOf(c), infoHref: '#/group/' + c.group, delHref: '#/group/' + c.group, timed: false,
                face: faceOf(c), isLive: live, isStill: !live, word: live ? c.word || 'Thinking…' : '', step: live ? c.step : '', stepCls: step.turn % 2 ? 'stepa' : 'stepb',
                prevWord: live ? step.prevWord : '', prevStep: live ? step.prevStep : '', goneCls: step.turn % 2 ? 'gonea' : 'goneb',
                text: live ? '' : c.last || (c.tool === 'shell' ? '' : c.state === 'rest' && !c.last ? 'Write its first message.' : ''), cmd: '', textFg: name[0] === 'ask' ? '$t2' : '$t4',
                hasBadge: !!badge, badge, time: live && c.workingSince ? ran(Date.now() - c.workingSince) : shortWhen(c.updatedAt),
                isPinned: c.pinned, pinWord: c.pinned ? 'Unpin' : 'Pin', pinSide: c.pinned ? '' : pinnedCount + ' of 20',
                menuOpen: s.menu === c.id, menuS: s.menu === c.id ? 'true' : 'false', z: s.menu === c.id ? '8' : 'auto', rowBg: s.menu === c.id ? '$pick' : 'transparent', moreLabel: 'More for ' + c.title, own: !groupOf(c),
                more: () => this.setState({ menu: s.menu === c.id ? '' : c.id, newOpen: false }), info: order('info', c.id), del: order('del', c.id),
                pin: () => { this.setState({ menu: '' }); if (c.pinned || pinnedCount < 20) actions.change(c.id, { pinned: !c.pinned }) },
              }
            }),
          }
        })
        .filter((section) => section.rows.length > 0)
      return {
        count: String(convs.length), railPins: '', railOpen: s.railOpen, anyMenu: !!s.menu, closeMenu: () => this.setState({ menu: '' }), mainZ: s.menu ? '6' : 'auto',
        newOpen: !!s.newOpen, toggleNew: () => this.setState({ newOpen: !s.newOpen }),
        pickNew: async (model, account) => {
          this.setState({ newOpen: false })
          const quick = n.settings.quick || {}
          const made = await actions.create({ model, account, effort: quick.effort || 'High', mode: quick.mode || 'Manual' })
          go('conversation', made.id)
        },
        sections,
      }
    }
  }
