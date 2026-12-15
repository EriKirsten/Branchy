// @ts-nocheck
// The list of models with his own subscriptions in it. The picture is the canvas's T3Models: his favourites on top,
// then every model he brought in, under the subscription it runs on. A press calls onPick(model, subscription id).
import { subName, withStores } from './base'
import { actions, node } from './node'

/** The models he can choose from: every model that is switched on in one of his subscriptions. */
export function offered() {
  const n = node.getState()
  return n.subscriptions.flatMap((s) => s.models.filter((m) => m.on).map((m) => ({ model: m.name, own: m.own, sub: s })))
}

export default (DCLogic) =>
  class RealModels extends withStores(DCLogic) {
    renderVals() {
      const pr = this.props || {}
      const st = this.state || {}
      const n = node.getState()
      const favs = Array.isArray(n.settings.favs) ? n.settings.favs : []
      // A star does not move anything while the list is open; the next time it opens the favourites are in their new order.
      if (!this.atOpen) this.atOpen = favs.slice()
      const q = st.q || ''
      const hit = (name) => !q || name.toLowerCase().includes(q.toLowerCase())
      const curAcct = st.acct || pr.acct || ''
      const cur = st.cur || pr.cur || ''
      const subs = n.subscriptions.filter((s) => s.models.some((m) => m.on))
      const firstSubOf = (name) => subs.find((s) => s.models.some((m) => m.on && m.name === name))
      const row = (name, sub) => {
        const fav = favs.includes(name)
        const picked = name === cur && (!sub || !curAcct || sub.id === curAcct)
        const own = sub?.models.find((m) => m.name === name)?.own
        return {
          name: own ? name + ' “' + own + '”' : name, fg: picked ? '$t1' : '$t2', on: picked ? 'true' : 'false', picked, fav: fav ? 'true' : 'false',
          favLabel: fav ? 'Take ' + name + ' out of your favourites' : 'Make ' + name + ' a favourite', starFg: fav ? '$t1' : '$t4', starFill: fav ? 'currentColor' : 'none',
          pick: () => {
            const target = sub || firstSubOf(name)
            this.setState({ cur: name, acct: target?.id || '' })
            if (pr.onPick) pr.onPick(name, target?.id || '')
          },
          star: () => actions.settings({ favs: fav ? favs.filter((x) => x !== name) : favs.concat(name) }),
        }
      }
      const groups = [{ name: 'Favourites', hasMark: false, mark: '', hasNote: false, note: '', hasUse: false, use: '', useW: '0', useBg: 'none', useFg: 'inherit', useTip: '', rows: this.atOpen.filter((name) => hit(name) && firstSubOf(name)).map((name) => row(name, null)) }]
        .concat(
          subs.map((s) => {
            const known = s.used >= 0
            const full = s.used >= 100
            const note = s.signedIn === false ? 'not signed in' : s.kind === 'key' ? 'API key' : full && s.resetsAt ? 'back ' + new Date(s.resetsAt).toTimeString().slice(0, 5) : ''
            return {
              name: s.plan || s.maker, hasMark: !!s.name, mark: s.name, hasNote: !!note, note, hasUse: known, use: s.used + '%', useW: Math.min(100, Math.max(0, s.used)) + '%', useBg: full ? '$red' : '$t3', useFg: full ? '#f27f7f' : '$t3',
              useTip: s.used + ' percent used', rows: s.models.filter((m) => m.on && hit(m.name)).map((m) => row(m.name, s)),
            }
          }),
        )
        .filter((g) => g.rows.length)
      const effort = st.effort || pr.effort || ''
      const efforts = ['Low', 'Medium', 'High', 'Max'].map((name) => ({ name, on: name === effort ? 'true' : 'false', set: () => { this.setState({ effort: name }); if (pr.onEffort) pr.onEffort(name) } }))
      return { hasEffort: !!effort, efforts, q, type: (e) => this.setState({ q: e.target.value }), groups, none: groups.length === 0, tall: pr.tall || '440px', origin: pr.from || 'top left', subNameOf: subName }
    }
  }
