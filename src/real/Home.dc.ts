// @ts-nocheck
// Home with his own things: the greeting, the box that starts a conversation, what waits for him, his schedules, and
// how full his subscriptions are. The picture is the canvas's T3Home.
import { greeting, subName, whoOf, withStores, wordOf } from './base'
import { hub } from './hub'
import { offered } from './Models.dc'
import { usedSaid, usedWords } from './meter'
import { go, say } from './nav'
import { actions, node } from './node'
import { handOver, pickFiles } from './files'
import { groupOf, hrefOf, markOf } from './tasks'

const two = (n) => String(n).padStart(2, '0')
const letters = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const names = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const short = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const FULL_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const iso = (d) => d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate())
const dayOf = (d) => (d.getDay() + 6) % 7
const dateWord = (date) => { const d = new Date(date + 'T00:00'); return short[dayOf(d)] + ' ' + d.getDate() + ' ' + MONTHS[d.getMonth()] }
const isWeekdays = (d) => d.length === 5 && [0, 1, 2, 3, 4].every((x) => d.includes(x))
const daysWord = (d) => (d.length === 7 ? 'Every day' : isWeekdays(d) ? 'Weekdays' : d.length === 0 ? 'No day yet' : d.slice().sort().map((x) => short[x]).join(', '))
const timesWord = (t) => (t.length === 0 ? 'No time yet' : t.length <= 2 ? t.slice().sort().join(', ') : t.length + ' times')

/** The model a new conversation starts with: what he chose in Settings, else the first one he has. */
export function startsWith() {
  const n = node.getState()
  const quick = n.settings.quick || {}
  const all = offered()
  const found = all.find((o) => o.model === quick.model && (!quick.account || o.sub.id === quick.account)) || all.find((o) => o.model === quick.model) || all[0]
  return { model: found ? found.model : '', account: found ? found.sub.id : '', effort: quick.effort || 'High', mode: quick.mode || 'Manual' }
}

export default (DCLogic) =>
  class RealHome extends withStores(DCLogic) {
    /** What he writes here and does not send stays until he starts a conversation with it. */
    unsentAt() {
      return [['home', ['draft']]]
    }

    renderVals() {
      const n = node.getState()
      const h = hub.getState()
      const first = startsWith()
      const s = { open: false, model: first.model, acct: first.account, draft: '', ed: null, pop: '', month: 0, newTime: '', allSubs: false, ...(this.state || {}) }
      const now = new Date()
      const today = dayOf(now)
      const nowTime = two(now.getHours()) + ':' + two(now.getMinutes())
      const text = (v, or) => (typeof v === 'string' ? v : or)
      const subOf = (id) => n.subscriptions.find((x) => x.id === id)
      const mine = subOf(s.acct)

      const start = async (files) => {
        const draft = s.draft.trim()
        if (!s.model) { say('No model yet. Add a subscription in Market, Models'); return }
        if (!draft && !(files && files.length)) return
        const made = await actions.create({ model: s.model, account: s.acct, effort: first.effort, mode: first.mode })
        this.setState({ draft: '' })
        // He leaves this screen with it: it is forgotten here at once.
        this.sentUnsent(0)
        // Files go with him to the new conversation: they are shown there before anything is sent.
        if (files && files.length) handOver(made.id, files, draft)
        else actions.send(made.id, draft).catch((e) => say(e.message))
        go('conversation', made.id)
      }

      const waits = n.conversations.filter((c) => wordOf(c)).map((c) => ({ title: c.title, model: whoOf(c), inGroup: !!groupOf(c), mark: markOf(c), what: c.last, cmd: '', badge: wordOf(c), href: hrefOf(c), face: c.state === 'replied' ? '' : 'ask' }))

      const nextOf = (k) => {
        if (!k.times.length) return 'Pick a time'
        const times = k.times.slice().sort()
        if (k.date) return 'Runs once: ' + dateWord(k.date) + ', ' + times.join(' and ')
        if (!k.days.length) return 'Pick a day'
        for (let i = 0; i < 8; i += 1) {
          const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
          const t = i === 0 ? times.find((x) => x > nowTime) : times[0]
          if (k.days.includes(dayOf(d)) && t) return 'Next: ' + (i === 0 ? 'today' : i === 1 ? 'tomorrow' : dateWord(iso(d))) + ', ' + t
        }
        return ''
      }
      const ranWord = (ms) => {
        if (!ms) return ''
        const d = new Date(ms)
        const at = two(d.getHours()) + ':' + two(d.getMinutes())
        const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000)
        return days === 0 ? 'Ran today at ' + at : days === 1 ? 'Ran yesterday at ' + at : 'Ran on ' + dateWord(iso(d))
      }
      const blank = { id: 'new', days: [0, 1, 2, 3, 4], date: '', times: ['09:00'], what: '', model: s.model, account: s.acct, on: true, ranAt: 0, conversation: '' }
      const list = n.schedules
      const scheds = list.map((k) => {
        const on = k.on
        const times = k.times.slice().sort()
        const when = (k.date ? dateWord(k.date) : daysWord(k.days)) + ' at ' + times.join(' and ')
        return {
          time: times[0] || '', more: times.length > 1 ? '+' + (times.length - 1) : '', isWeek: !k.date, isDate: !!k.date, date: k.date ? dateWord(k.date) : '', text: k.what, model: k.model, face: on ? '' : 'rest',
          days: k.date ? [] : letters.map((l, i) => ({ l, fg: k.days.includes(i) ? '$t1' : '#45474e', today: i === today ? '0 1px 0 ' + (k.days.includes(i) ? '$t1' : '#45474e') : 'none' })),
          daysLabel: k.date ? '' : k.days.slice().sort().map((i) => names[i]).join(', '),
          label: k.what + ', ' + when + '. Open it',
          on: on ? 'true' : 'false', op: on ? '1' : '.6', track: on ? '$t1' : '$strong', knob: on ? '$ground' : '$t2', at: on ? 'translateX(12px)' : 'translateX(0)', swLabel: k.what + ', ' + (on ? 'on' : 'off'),
          open: () => this.setState({ ed: { ...blank, ...k }, pop: '', newTime: '' }),
          flip: () => actions.schedules(list.map((x) => (x.id === k.id ? { ...x, on: !on } : x))),
        }
      })

      // the dialog of one schedule: a new one, or a saved one
      const ed = s.ed
      const pop = ed ? s.pop : ''
      const setEd = (p) => this.setState({ ed: { ...ed, ...p } })
      const flipPop = (name, more) => () => this.setState({ pop: pop === name ? '' : name, ...(more || {}) })
      const close = { ed: null, pop: '', newTime: '' }
      const canSave = !!ed && ed.what.trim().length > 0 && ed.times.length > 0 && (!!ed.date || ed.days.length > 0)
      const firstOf = new Date(now.getFullYear(), now.getMonth() + s.month, 1)
      const month = { name: FULL_MONTHS[firstOf.getMonth()] + ' ' + firstOf.getFullYear(), first: dayOf(firstOf), len: new Date(firstOf.getFullYear(), firstOf.getMonth() + 1, 0).getDate(), today: s.month === 0 ? now.getDate() : 0 }
      const newTime = s.newTime.trim()
      const timeOk = /^([01]?\d|2[0-3]):[0-5]\d$/.test(newTime)
      const none = () => {}
      const few = !!ed && ed.times.length > 0 && ed.times.length <= 2
      const monthsTo = (date) => { const d = new Date(date + 'T00:00'); return Math.max(0, (d.getFullYear() - now.getFullYear()) * 12 + d.getMonth() - now.getMonth()) }
      const dlg = ed
        ? {
            dLabel: ed.id === 'new' ? 'New schedule' : 'Schedule: ' + ed.what, dTitle: ed.id === 'new' ? 'New schedule' : 'Schedule',
            dText: ed.what, dType: (e) => setEd({ what: e.target.value }),
            dClosePop: () => this.setState({ pop: '' }),
            dModel: ed.model, dAgentLabel: 'Agent: ' + ed.model, dOpenAgent: flipPop('agent'), dPickModel: (m, a) => this.setState({ ed: { ...ed, model: text(m, ed.model), account: text(a, ed.account) }, pop: '' }),
            dDayWord: ed.date ? dateWord(ed.date) : daysWord(ed.days), dDayLabel: 'Day: ' + (ed.date ? dateWord(ed.date) : daysWord(ed.days)), dOpenDay: flipPop('day', { month: ed.date ? monthsTo(ed.date) : 0 }),
            dMonth: month.name, dPrevMonth: () => this.setState({ month: Math.max(0, s.month - 1) }), dNextMonth: () => this.setState({ month: Math.min(11, s.month + 1) }), dPrevOp: s.month === 0 ? '.35' : '1', dNextOp: s.month === 11 ? '.35' : '1',
            dHeads: letters.map((l) => ({ l })),
            dCells: Array.from({ length: month.first + month.len }, (x, i) => {
              const d = i - month.first + 1
              const real = d > 0
              const past = real && month.today > 0 && d < month.today
              const key = real ? iso(new Date(firstOf.getFullYear(), firstOf.getMonth(), d)) : ''
              const on = real && ed.date === key
              return {
                d: real ? String(d) : '', vis: real ? 'visible' : 'hidden', pe: past ? 'none' : 'auto', label: real ? dateWord(key) + (on ? ', chosen' : '') : '', on: on ? 'true' : 'false', fg: on ? '$ground' : past ? '#45474e' : '$t2', line: real && d === month.today && !on ? '$strong' : 'transparent',
                pick: () => { if (real && !past) setEd({ date: on ? '' : key, days: [] }) },
              }
            }),
            dDays: letters.map((l, i) => { const on = !ed.date && ed.days.includes(i); return { l, name: names[i], on: on ? 'true' : 'false', flip: () => setEd({ date: '', days: on ? ed.days.filter((x) => x !== i) : ed.date ? [i] : ed.days.concat(i) }) } }),
            dIsWeekdays: !ed.date && isWeekdays(ed.days) ? 'true' : 'false', dWeekdays: () => setEd({ date: '', days: [0, 1, 2, 3, 4] }),
            dIsEveryDay: !ed.date && ed.days.length === 7 ? 'true' : 'false', dEveryDay: () => setEd({ date: '', days: [0, 1, 2, 3, 4, 5, 6] }),
            dTimeWord: timesWord(ed.times), dTimeLabel: 'Time: ' + timesWord(ed.times), dTimeCls: few ? 'mono' : 'num', dTimeSize: few ? '12px' : '13px', dOpenTime: flipPop('time'),
            dTimes: ed.times.slice().sort().map((t) => ({ at: t, canDrop: ed.times.length > 1, dropLabel: 'Take ' + t + ' away', drop: () => setEd({ times: ed.times.filter((x) => x !== t) }) })),
            dNewTime: s.newTime, dTypeTime: (e) => this.setState({ newTime: e.target.value }), dAddOp: timeOk ? '1' : '.45',
            dAddTime: () => { const t = newTime.length === 4 ? '0' + newTime : newTime; if (timeOk && !ed.times.includes(t)) this.setState({ ed: { ...ed, times: ed.times.concat(t) }, newTime: '' }) },
            dNext: nextOf(ed), dRan: ranWord(ed.ranAt),
            dIsOld: ed.id !== 'new', dRemove: () => { actions.schedules(list.filter((x) => x.id !== ed.id)); this.setState(close) },
            dConvHref: ed.conversation && n.conversations.some((c) => c.id === ed.conversation) ? '#/conversation/' + ed.conversation : '#/terminal',
            dCancel: () => this.setState(close),
            dSaveCls: canSave ? 'b main' : 'b line', dSaveWord: ed.id === 'new' ? 'Add' : 'Save',
            dSave: () => {
              if (!canSave) return
              const k = { ...ed, what: ed.what.trim() }
              if (ed.id === 'new') actions.schedules(list.concat([{ ...k, id: 's' + Date.now().toString(36) }]))
              else actions.schedules(list.map((x) => (x.id === ed.id ? k : x)))
              this.setState(close)
            },
          }
        : { dLabel: '', dTitle: '', dText: '', dType: none, dClosePop: none, dModel: s.model, dAgentLabel: '', dOpenAgent: none, dPickModel: none, dDayWord: '', dDayLabel: '', dOpenDay: none, dMonth: '', dPrevMonth: none, dNextMonth: none, dPrevOp: '1', dNextOp: '1', dHeads: [], dCells: [], dDays: [], dIsWeekdays: 'false', dWeekdays: none, dIsEveryDay: 'false', dEveryDay: none, dTimeWord: '', dTimeLabel: '', dTimeCls: 'mono', dTimeSize: '12px', dOpenTime: none, dTimes: [], dNewTime: '', dTypeTime: none, dAddOp: '.45', dAddTime: none, dNext: '', dRan: '', dIsOld: false, dRemove: none, dConvHref: '#/terminal', dCancel: none, dSaveCls: 'b line', dSaveWord: 'Add', dSave: none }

      const subs = n.subscriptions
      const subRoom = 6
      const name = h.me?.name || (n.settings.me || {}).name || ''
      return {
        railSmall: n.settings.fold === true ? 'true' : 'false', railW: '240', railOpen: '', railCall: '',
        hello: greeting() + (name ? ', ' + name : ''), effort: s.model ? first.effort : '', sendHref: '#', send: () => start(),
        draft: s.draft, typeDraft: (e) => this.setState({ draft: e.target.value }),
        keyDraft: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent?.isComposing) { e.preventDefault(); start() } },
        addFile: async () => { const files = await pickFiles(); if (files.length) start(files) },
        model: s.model || 'No model yet', open: !!s.open, toggle: () => this.setState({ open: !s.open }), pick: (m, a) => this.setState({ model: text(m, s.model), acct: text(a, ''), open: false }),
        many: 'true', acct: s.acct, hasMark: !!(mine && mine.name), mark: mine ? mine.name : '', markTip: mine ? 'On ' + subName(mine) : '',
        hasWaits: waits.length > 0, waits, waitCount: String(waits.length), schedTop: waits.length ? '28px' : '40px',
        scheds, addNew: () => this.setState({ ed: { ...blank }, pop: '', newTime: '' }),
        hasMoreSubs: subs.length > subRoom, allSubsS: s.allSubs ? 'true' : 'false', flipSubs: () => this.setState({ allSubs: !s.allSubs }), subsTurn: s.allSubs ? 'rotate(180deg)' : 'rotate(0deg)',
        moreSubs: s.allSubs ? 'Show fewer' : 'View ' + (subs.length - subRoom) + ' more subscription' + (subs.length - subRoom === 1 ? '' : 's'),
        subs: subs.slice(0, s.allSubs ? subs.length : subRoom).map((a) => {
          // Models on this computer have no limit: their names stand where a subscription has its meter.
          const local = a.kind === 'local'
          const known = !local && a.used >= 0
          const full = known && a.used >= 100
          const names = local ? a.models.filter((m) => m.on).map((m) => m.name).join(', ') : ''
          const note = a.signedIn === false ? (local ? 'not running' : 'not signed in') : full && a.resetsAt ? 'back ' + two(new Date(a.resetsAt).getHours()) + ':' + two(new Date(a.resetsAt).getMinutes()) : ''
          return { name: a.plan || a.maker, hasMark: !!a.name, mark: a.name, hasMeter: !local, hasModels: local && a.signedIn !== false, models: names || 'No model yet', w: known ? Math.min(100, a.used) + '%' : '0%', use: known ? usedWords(a.used, a.windows) : '', bg: full ? '$red' : '$t3', fg: full ? '#f27f7f' : '$t4', hasNote: !!note, note, tip: subName(a) + (known ? ', ' + usedSaid(a.used, a.windows) : '') + (local && a.signedIn !== false ? ', ' + (names || 'No model yet') : '') + (note ? ', ' + note : '') }
        }),
        dOpen: !!ed, dPop: !!pop, dIsAgent: pop === 'agent', dIsDay: pop === 'day', dIsTime: pop === 'time',
        dAgentOpen: pop === 'agent' ? 'true' : 'false', dDayOpen: pop === 'day' ? 'true' : 'false', dTimeOpen: pop === 'time' ? 'true' : 'false',
        ...dlg,
      }
    }
  }
