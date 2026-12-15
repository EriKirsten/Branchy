// @ts-nocheck
// Market, Models, for real. The picture is the canvas's T3Market. A card is one of his subscriptions, keys, or the
// program that runs models on this computer, as the node found them: how full it is as far as its tool says, when it
// resets, and the models he brought in. The card opens to his name for it, which models he brings in, his names for
// them, and whether agents resume by themselves. "Add model" adds a subscription through the maker's own sign-in, a
// key, or models on this computer.
// Skills: his own skills, kept by the node. He writes one himself, or a model writes a draft from a sentence of his or
// from one of his conversations, which he changes before he saves it. A skill is used by beginning a message with its
// name after a slash (the node gives the agent its text). Skills of other people in his groups are not built.
// Kits: his own kits, kept by the node. A kit is a set-up: its agents with their models, what each is told first, who
// leads, which of his skills they get, the tasks it starts with. "Use in a new task" leads to the group's dialog for a
// new task, filled from the kit. A file beside a prompt (chosen with the plus, or dragged onto the kit while the prompt
// is open) is given to the node at once and held by the kit once it is saved; in the task it waits in the agent's box
// with the prompt. Not built: connections, kits of other people in his groups, and a conversation outside a group from
// a kit.
// Applications were taken out on his word of 9 December 2026. Connections and routers are not built yet.
import { shortWhen, withStores } from './base'
import { AGENTS_MOST, twoMark } from './groups'
import { keepForKit, pickFiles } from './files'
import { whatOf } from './slash'
import { hub } from './hub'
import { offered } from './Models.dc'
import { notBuilt, say } from './nav'
import { actions, node } from './node'
import { groupOf } from './tasks'
import { termView } from './TermView'

const ORDER = ['Anthropic', 'OpenAI', 'Google', 'xAI', 'Example']
const PAGE = { Anthropic: 'claude.ai', OpenAI: 'chatgpt.com' }
const D = {
  empty: 'M5 5h14v14H5z', task: 'M12 20a8 8 0 100-16 8 8 0 000 16zM8.5 12.2l2.4 2.4 4.6-5', copy: 'M9 9h10v10H9zM5 15V5h10',
  pen: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4', face: 'M6 6h12v12H6zM10 11v1.5M14 11v1.5', talk: 'M5 6h14v9h-8l-4 3v-3H5z',
  sub: 'M3 7h18v10H3zM3 11h18M7 14.5h3', key: 'M12 11a4 4 0 11-8 0 4 4 0 018 0zM12 11h9M18 11v3M21 11v2', conn: 'M9 12h6M10 8H7a4 4 0 000 8h3M14 8h3a4 4 0 010 8h-3', local: 'M4 5h16v11H4zM9 20h6M12 16v4',
}
const tf = (b) => (b ? 'true' : 'false')
const box = (on) => ({ on: tf(on), boxLine: on ? '$t1' : '$strong', boxBg: on ? '$t1' : 'none', tick: on ? '$ground' : 'none', fg: on ? '$t1' : '$t2' })
const sw = (on) => ({ on: tf(on), track: on ? '$t1' : '$strong', knob: on ? '$ground' : '$t2', at: on ? 'translateX(12px)' : 'translateX(0)' })
const hhmm = (ms) => new Date(ms).toTimeString().slice(0, 5)
const dayTime = (ms) => new Date(ms).toLocaleDateString('en-GB', { weekday: 'short' }) + ' ' + hhmm(ms)
// a skill's name: lower-case letters and dashes only. A space becomes a dash at once, any other sign is not taken.
const cleanName = (v) => String(v || '').toLowerCase().replace(/ /g, '-').replace(/[^a-z-]/g, '').slice(0, 40)
// how many lines a text takes in a box that fits "per" letters a line
const linesOf = (t, per) => String(t || '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / per)), 0)
const nLines = (t, per, max, min) => Math.max(min || 1, Math.min(max, linesOf(t, per)))
const menuLine = (name, go, bad) => ({ name, go, line: !!bad, cls: bad ? 'opt del' : 'opt' })
// the tabs that are built; the others say that they are not
const TABS = ['models', 'kits', 'skills']
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's')
const EFFORTS = ['Low', 'Medium', 'High', 'Max']
// a kit takes as many skills as one message carries (the node's limit)
const KIT_SKILLS = 3
// As many files as the node keeps beside one prompt of a kit.
const FILES_MOST = 10

export default (DCLogic) =>
  class RealMarket extends withStores(DCLogic) {
    mounted() {
      actions.refreshSubscriptions().catch(() => {})
      // While he signs in on the maker's page, the node is asked now and then whether it is done.
      this.timer = setInterval(() => {
        const mx = (this.state || {}).mx
        if (mx && mx.wait) actions.refreshSubscriptions().catch(() => {})
      }, 4000)
    }

    unmounted() {
      clearInterval(this.timer)
      const mx = (this.state || {}).mx
      if (mx && mx.wait && mx.signId) actions.cancelSignIn(mx.signId)
    }

    renderVals() {
      const n = node.getState()
      const pr = this.props || {}
      const s = { tab: TABS.includes(pr.start) ? pr.start : 'models', pop: '', mc: '', mcd: null, mx: null, shake: 0, rowpop: '', ask: '', sk: null, skpop: false, way: '', ed: null, kpop: '', kopen: -1, ktask: -1, dirty: false, newTask: '', ...(this.state || {}) }
      const failed = (e) => say(e && e.message ? e.message : 'It did not work')
      const closeAll = { pop: '', mc: '', mcd: null, mx: null, shake: 0, rowpop: '', ask: '', sk: null, skpop: false, way: '', ed: null, kpop: '', kopen: -1, ktask: -1, kdrop: false, dirty: false, newTask: '' }
      const kindOf = (c) => (c.kind === 'key' ? 'key' : c.kind === 'local' ? 'local' : 'sub')
      const rank = (c) => (c.kind === 'local' ? 90 : Math.max(0, ORDER.indexOf(c.maker)) + (ORDER.includes(c.maker) ? 0 : 50)) * 2 + (c.kind === 'key' ? 1 : 0)
      // A card for everything he has; the program on this computer only once he brought one of its models in.
      const cards = n.subscriptions.filter((c) => c.kind !== 'local' || c.models.some((m) => m.on)).map((c, i) => [c, i]).sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1]).map((x) => x[0])
      const nameOf = (c) => (c.kind === 'key' ? 'API key' : c.plan || c.maker)
      // how full a card is: the percent, the note, twenty points; a key or a program shows a word instead
      const meter = (c) => {
        const use = kindOf(c) === 'sub' && c.used >= 0 && c.signedIn !== false ? c.used : null
        const full = use !== null && use >= 100
        const lit = use === null ? 0 : Math.max(use > 0 ? 1 : 0, Math.round(use / 5))
        const note = use === null ? '' : full ? 'Used up' + (c.resetsAt ? ' · back ' + hhmm(c.resetsAt) : '') : c.resetsAt ? 'Resets ' + dayTime(c.resetsAt) : ''
        const word = c.kind === 'key' ? c.tail || '' : c.kind === 'local' ? (c.signedIn === false ? 'Not running' : 'localhost:11434') : c.signedIn === false ? 'Signed out' : 'Signed in'
        return {
          hasUse: use !== null, use: use + '%', useNum: String(use), useFg: full ? '#f27f7f' : '$t1', note, noteFg: full ? '#f27f7f' : '$t4', useTip: use + ' percent used. ' + note,
          segs: Array.from({ length: 20 }, (x, i) => ({ bg: i < lit ? (full ? '$red' : '$t2') : '$frame' })), hasWord: use === null, word, d: D[kindOf(c)],
        }
      }
      const close = () => {
        if (s.mx && s.mx.wait && s.mx.signId) actions.cancelSignIn(s.mx.signId)
        this.setState(closeAll)
      }
      const subs = cards.map((c) => ({
        cls: 'card hov', arrowCls: s.mc === c.id ? '' : 'onhov', maker: c.maker, name: nameOf(c), mark: c.name, isNamed: !!c.name, ...meter(c),
        models: c.models.filter((m) => m.on).map((m) => ({ name: m.name, hasOwn: !!m.own, own: m.own || '' })),
        open: () => this.setState({ ...closeAll, mc: c.id }),
      }))

      // ---- one card opened
      const mcCard = s.mc ? n.subscriptions.find((c) => c.id === s.mc) : null
      const mcSub = !!mcCard && mcCard.kind !== 'key' && mcCard.kind !== 'local' && mcCard.kind !== 'example'
      const mc = mcCard
        ? {
            name: mcCard.name, resume: mcCard.resume !== false, changed: false,
            rs: mcCard.models.reduce((all, m) => (m.resume !== (mcCard.resume !== false) ? { ...all, [m.name]: m.resume } : all), {}),
            ticks: mcCard.models.filter((m) => m.on).map((m) => m.name), own: mcCard.models.reduce((all, m) => ({ ...all, [m.name]: m.own || '' }), {}),
            ...(s.mcd || {}),
          }
        : null
      const setMc = (p) => { if (mc) this.setState({ mcd: { ...mc, changed: true, ...p } }) }
      const mcM = mcCard ? meter(mcCard) : meter({ kind: 'key', used: -1 })
      const mcRes = sw(!!mc && mc.resume)
      const mcVals = {
        isCardDlg: !!mc, mcMaker: mcCard ? mcCard.maker : '', mcName: mcCard ? nameOf(mcCard) : '', mcMark: mc ? mc.name : '',
        mcFieldW: ((mc && String(mc.name).length ? Math.max(2, String(mc.name).length) : 9) * 0.6 + 0.3).toFixed(1) + 'em', typeMcName: (e) => setMc({ name: String(e.target.value).slice(0, 40) }),
        mcHasUse: mcM.hasUse, mcUse: mcM.use, mcUseNum: mcM.useNum, mcUseFg: mcM.useFg, mcNote: mcM.note, mcNoteFg: mcM.noteFg, mcUseTip: mcM.useTip, mcSegs: mcM.segs, mcHasWord: mcM.hasWord, mcWord: mcM.word, mcD: mcM.d,
        mcHasResume: mcSub, mcResOn: mcRes.on, mcResTrack: mcRes.track, mcResKnob: mcRes.knob, mcResAt: mcRes.at, mcResFlip: () => { if (mc) setMc({ resume: !mc.resume, rs: {} }) },
        mcCount: mc ? mc.ticks.length + ' of ' + mcCard.models.length : '', mcSwHead: mcSub ? 'Resumes' : '',
        mcRows: mc
          ? mcCard.models.map((m) => {
              const name = m.name
              const on = mc.ticks.includes(name)
              const res = typeof mc.rs[name] === 'boolean' ? mc.rs[name] : mc.resume
              const x = sw(res)
              return {
                name, size: m.size || '', ...box(on), flip: () => setMc({ ticks: on ? mc.ticks.filter((t) => t !== name) : mcCard.models.map((y) => y.name).filter((t) => t === name || mc.ticks.includes(t)) }),
                isIn: on, own: mc.own[name] || '', ownLabel: 'Your name for ' + name, typeOwn: (e) => setMc({ own: { ...mc.own, [name]: String(e.target.value).slice(0, 24) } }),
                hasSw: on && mcSub, sOn: x.on, sTrack: x.track, sKnob: x.knob, sAt: x.at, sLabel: name + ' resumes by itself', sFlip: () => setMc({ rs: { ...mc.rs, [name]: !res } }),
              }
            })
          : [],
        mcDone: () => {
          if (!mc) return
          const next = n.subscriptions.map((c) => (c.id !== mcCard.id ? c : {
            ...c, name: String(mc.name).trim(), resume: mc.resume,
            models: c.models.map((m) => ({ ...m, on: mc.ticks.includes(m.name), own: String(mc.own[m.name] || '').trim(), resume: mcSub ? (typeof mc.rs[m.name] === 'boolean' ? mc.rs[m.name] : mc.resume) : m.resume })),
          }))
          actions.subscriptions(next)
          this.setState({ mc: '', mcd: null, shake: 0 })
        },
      }

      // ---- adding: a subscription, a key, models on this computer
      const mx = s.mx ? { way: 'sub', maker: '', key: '', name: '', wait: false, fresh: false, get: '', busy: false, ...s.mx } : null
      const setMx = (p) => { if (mx) this.setState({ mx: { ...mx, ...p } }) }
      // only the makers whose models Branchy can run
      const makers = n.makers.filter((m) => m.answers && PAGE[m.name])
      const mxMaker = mx && mx.maker ? makers.find((m) => m.name === mx.maker) : null
      const local = n.subscriptions.find((c) => c.kind === 'local')
      const mxList = !!mx && mx.way === 'local'
      const had = local ? local.models.filter((m) => m.on).map((m) => m.name) : []
      const mxTicks = mxList ? (mx.ticks || had) : []
      const mxSame = mxList && mxTicks.slice().sort().join('|') === had.slice().sort().join('|')
      const mxCan = !!mx && !mx.busy && (mx.way === 'sub' ? !!mxMaker : mx.way === 'key' ? !!mxMaker && mx.key.trim().length > 0 : !mxSame)
      // He is signed in: the new subscription is there, and the dialog has done its work.
      if (mx && mx.wait && mx.signId && n.subscriptions.some((c) => c.id === mx.signId)) setTimeout(() => { if ((this.state || {}).mx) { this.setState({ mx: null }); say('Signed in') } }, 0)
      // He signed in with an account that is here already: the node did not list it twice, and says so.
      if (mx && mx.wait && mx.signId && n.refused && n.refused.id === mx.signId) setTimeout(() => { if ((this.state || {}).mx) { this.setState({ mx: null }); say(n.refused.why) } }, 0)
      const mxPull = () => {
        const name = String(mx.get || '').trim()
        if (!name) return
        actions.pull(name).then(() => setMx({ get: '', ticks: mxTicks })).catch(failed)
      }
      const mxVals = {
        mxHasMakers: !!mx && (mx.way === 'sub' || mx.way === 'key') && !mx.wait, mxCols: mx && mx.way === 'key' ? '3' : '4',
        mxMakers: mx ? makers.map((m) => ({ name: m.name, on: tf(mx.maker === m.name), faces: m.models.map((x) => ({ name: x.name })), set: () => setMx({ maker: m.name }) })) : [],
        mxIsKey: !!mx && mx.way === 'key', mxKey: mx ? mx.key : '', typeMxKey: (e) => setMx({ key: e.target.value }), mxName: mx ? mx.name : '', typeMxName: (e) => setMx({ name: String(e.target.value).slice(0, 40) }),
        mxIsList: mxList, mxListOp: mx && mx.fresh ? '.4' : '1',
        mxHasRefresh: mxList, mxSpinCls: mx && mx.fresh ? 'spin' : '',
        mxRefresh: () => { if (!mx || mx.fresh) return; setMx({ fresh: true }); actions.refreshSubscriptions().catch(() => {}).then(() => { const now = (this.state || {}).mx; if (now) this.setState({ mx: { ...now, fresh: false } }) }) },
        mxGroups: mxList
          ? [{
              name: 'Ollama', mark: 'O', at: local && local.signedIn !== false ? 'localhost:11434' : 'not running', atCls: 'mono', atSize: '12px',
              rows: (local ? local.models : []).map((m) => { const on = mxTicks.includes(m.name); return { cls: 'opt', name: m.name, size: m.size || '', sizeCls: 'mono', ...box(on), flip: () => setMx({ ticks: on ? mxTicks.filter((t) => t !== m.name) : mxTicks.concat(m.name) }) } }),
              pulls: n.pulls.map((p) => ({ name: p.name, pct: p.percent + '%', w: p.percent + '%', label: p.name + ', ' + p.percent + ' percent loaded' })),
              canGet: !!local && local.signedIn !== false, get: mx.get, typeGet: (e) => setMx({ get: e.target.value }), keyGet: (e) => { if (e && e.key === 'Enter') mxPull() }, pull: mxPull, pullOp: String(mx.get || '').trim() ? '1' : '.45',
            }]
          : [],
        mxHasTerm: !!mx && mx.wait && !!mx.terminal, mxTerm: mx && mx.wait && mx.terminal ? termView(mx.terminal, 236) : '',
        mxIsLock: !!mx && mx.way === 'sub' && !mx.wait, mxWaiting: !!mx && mx.wait, mxWaitWord: mxMaker ? 'Waiting for ' + PAGE[mxMaker.name] + '…' : '',
        mxShowMain: !!mx && !mx.wait, mxMainCls: mxCan ? 'b main' : 'b line', mxOut: !!mx && mx.way === 'sub',
        mxMainWord: !mx ? '' : mx.way === 'sub' ? 'Sign in on ' + (mxMaker ? PAGE[mxMaker.name] : 'the maker’s page') : mx.way === 'key' ? 'Add API key' : 'Save',
        mxMain: () => {
          if (!mxCan) return
          if (mx.way === 'sub') {
            setMx({ busy: true })
            actions.signIn(mx.maker).then((made) => this.setState({ mx: { ...mx, busy: false, wait: true, signId: made.id, terminal: made.terminal } })).catch((e) => { failed(e); this.setState({ mx: { ...mx, busy: false } }) })
          } else if (mx.way === 'key') {
            setMx({ busy: true })
            actions.addKey(mx.maker, mx.key.trim(), mx.name.trim()).then(() => this.setState({ mx: null })).catch((e) => { failed(e); this.setState({ mx: { ...mx, busy: false } }) })
          } else {
            actions.subscriptions(n.subscriptions.map((c) => (c.kind !== 'local' ? c : { ...c, models: c.models.map((m) => ({ ...m, on: mxTicks.includes(m.name) })) })))
            this.setState({ mx: null })
          }
        },
      }

      // ---- skills: his own, kept by the node
      const me = hub.getState().me
      const mine = { ownerWord: 'Yours', ownerTip: 'Yours', oMark: twoMark((me && me.name) || 'Me'), oBg: '$t1', oFg: '$ground' }
      const models = offered()
      const blankSk = { way: 'write', id: '', name: '', was: '', text: '', ask: '', model: models[0] ? models[0].model : '', account: models[0] ? models[0].sub.id : '', src: '', drafted: false, dirty: false, busy: false }
      const sk = s.sk ? { ...blankSk, ...s.sk } : null
      const setSk = (p, more) => { if (sk) this.setState({ sk: { ...sk, ...p }, ...(more || {}) }) }
      // what a model may read to make a skill: his conversations with an agent, and his agents on the tasks of the groups
      // that allow it (the switch "Skills may be made from this group’s tasks"; the hub keeps it, so it is this screen that keeps to it)
      const readable = n.conversations.filter((c) => c.tool !== 'shell').sort((a, b) => b.updatedAt - a.updatedAt)
      const srcRow = (c) => ({ id: c.id, title: c.title, model: c.model || 'Agent', time: shortWhen(c.updatedAt) })
      const srcGroups = [{ name: 'Conversations', mark: '', rows: readable.filter((c) => !c.group).map(srcRow) }]
        .concat(hub.getState().groups.filter((g) => g.skills).map((g) => ({ name: g.name, mark: twoMark(g.name).slice(0, 1), rows: readable.filter((c) => { const of = groupOf(c); return !!of && of.id === g.id }).map(srcRow) })))
        .filter((g) => g.rows.length)
      const skSrc = sk && sk.src ? readable.find((c) => c.id === sk.src) : null
      const skEdit = !!sk && (sk.way === 'write' || sk.drafted)
      const skCanSave = !!sk && skEdit && !sk.busy && sk.name.length > 0 && sk.text.trim().length > 0 && (!sk.id || sk.dirty)
      const skCanGo = !!sk && !sk.busy && !!sk.model && (sk.way === 'model' ? sk.name.length > 0 && sk.ask.trim().length > 0 : sk.way === 'from' ? !!skSrc : false)
      // The model needs time to read or to write: a ring turns, nothing else can be pressed, then the draft is there (or
      // replaced). A dialog that was closed and opened again meanwhile takes no draft of the one before.
      const skGo = () => {
        if (!skCanGo) return
        const run = (this.skRun = (this.skRun || 0) + 1)
        const mineStill = () => { const now = (this.state || {}).sk; return now && now.busy && this.skRun === run ? now : null }
        setSk({ busy: true }, { skpop: false })
        actions.draftSkill(sk.way === 'model' ? { model: sk.model, account: sk.account, name: sk.name, ask: sk.ask.trim() } : { model: sk.model, account: sk.account, from: sk.src })
          .then((d) => { const now = mineStill(); if (now) this.setState({ sk: { ...now, name: now.name || cleanName(d.name), was: now.name || cleanName(d.name), text: d.text, busy: false, drafted: true, dirty: true } }) })
          .catch((e) => { const now = mineStill(); if (now) { this.setState({ sk: { ...now, busy: false } }); failed(e) } })
      }
      const skSave = () => {
        if (!skCanSave) return
        actions.saveSkill({ id: sk.id || undefined, name: sk.name, text: sk.text }).then(() => this.setState({ sk: null, skpop: false })).catch(failed)
      }
      const none = () => {}
      const skVals = sk
        ? {
            skIsAsk: sk.way === 'model', skAskHasName: sk.way === 'model' && !sk.drafted, skAsk: sk.ask, skAskH: nLines(sk.ask, 92, 6, sk.drafted ? 1 : 4) * 22 + 22 + 'px', typeSkAsk: (e) => setSk({ ask: String(e.target.value).slice(0, 4000) }),
            skIsPick: sk.way === 'from' && !sk.drafted, skIsLine: sk.way === 'from' && sk.drafted, skSrcModel: skSrc ? skSrc.model || 'Agent' : sk.model, skSrcTitle: skSrc ? skSrc.title : '', skRepick: () => setSk({ drafted: false }),
            skGroups: srcGroups.map((g) => ({ name: g.name, hasMark: !!g.mark, mark: g.mark, count: String(g.rows.length), rows: g.rows.map((r) => ({ model: r.model, title: r.title, sub: r.model, time: r.time, on: tf(sk.src === r.id), picked: sk.src === r.id, pick: () => setSk({ src: r.id }) })) })),
            skHasDraft: skEdit, skDraftCls: sk.way !== 'write' && sk.drafted ? 'msgin' : '', skDraftPad: sk.way === 'write' ? '0 16px 16px' : '10px 16px 16px', skDraftLine: sk.way === 'write' ? 'transparent' : '$frame', skByModel: sk.way !== 'write', skRows: sk.way === 'write' ? '15' : '11',
            skName: sk.name, skFile: (sk.name || 'name') + '.md', skText: sk.text, typeSkText: (e) => { if (!sk.locked) setSk({ text: String(e.target.value).slice(0, 20000), dirty: true }) },
            typeSkName: (e) => { if (sk.locked) return; const v = cleanName(e.target.value); setSk({ name: v, was: v || sk.was || sk.name, dirty: true }) }, fixSkName: () => { if (!sk.name && sk.was) setSk({ name: sk.was }) },
            skHasModel: sk.way !== 'write', skModel: sk.model, skModelLabel: 'Model: ' + sk.model, skModelOpen: !!s.skpop && sk.way !== 'write' && !sk.busy, toggleSkModel: () => this.setState({ skpop: !s.skpop }),
            pickSkModel: (m, account) => setSk({ model: typeof m === 'string' && m ? m : sk.model, account: typeof account === 'string' ? account : sk.account }, { skpop: false }),
            skPopTop: sk.way === 'from' && !sk.drafted ? 'auto' : sk.drafted ? 'auto' : 'calc(100% + 6px)', skPopBottom: sk.way === 'from' || sk.drafted ? 'calc(100% + 6px)' : 'auto', skPopFrom: sk.way === 'from' || sk.drafted ? 'bottom left' : 'top left',
            skCanAgain: sk.way !== 'write' && sk.drafted && !sk.busy, skAgain: skGo, skAgainWord: sk.way === 'model' ? 'Write it again' : 'Read it again',
            skNote: sk.id ? (sk.locked ? 'Comes with Branchy · ' : '') + 'In ' + plural(n.kits.filter((k) => k.skills.includes(sk.was || sk.name)).length, 'kit') : '',
            skBusy: sk.busy, skIdle: !sk.busy, skBusyWord: sk.way === 'model' ? 'Writing…' : 'Reading…', skFaceState: !sk.busy ? '' : sk.way === 'model' ? 'write' : 'read', skOp: sk.busy ? '.45' : '1', skAskOp: sk.busy ? '.45' : '1',
            skMainCls: sk.locked ? 'b line' : (skEdit ? skCanSave : skCanGo) ? 'b main' : 'b line', skMainWord: sk.locked ? 'Close' : skEdit ? (!sk.id ? 'Save skill' : 'Save') : sk.way === 'model' ? 'Write it' : 'Read it', skMain: sk.locked ? () => this.setState({ sk: null, skpop: false }) : skEdit ? skSave : skGo,
          }
        : {
            skIsAsk: false, skAskHasName: false, skAsk: '', skAskH: '110px', typeSkAsk: none, skIsPick: false, skIsLine: false, skSrcModel: '', skSrcTitle: '', skRepick: none, skGroups: [], skHasDraft: false, skDraftCls: '', skDraftPad: '0', skDraftLine: 'transparent', skByModel: false, skRows: '12',
            skName: '', skFile: '', typeSkName: none, fixSkName: none, skText: '', typeSkText: none, skHasModel: false, skModel: '', skModelLabel: '', skModelOpen: false, toggleSkModel: none, pickSkModel: none, skPopTop: 'auto', skPopBottom: 'auto', skPopFrom: 'top left',
            skCanAgain: false, skAgain: none, skAgainWord: '', skNote: '', skBusy: false, skIdle: true, skBusyWord: '', skFaceState: '', skOp: '1', skAskOp: '1', skMainCls: 'b line', skMainWord: '', skMain: none,
          }
      const kitsWith = (name) => n.kits.filter((k) => k.skills.includes(name)).length
      const skillRows = [...n.skills].sort((a, b) => a.name.localeCompare(b.name)).map((k) => {
        const key = 'skill:' + k.id
        const menu = s.rowpop === key
        const open = () => this.setState({ ...closeAll, sk: { way: 'write', id: k.id, name: k.name, was: k.name, text: k.text, locked: !!k.locked } })
        // One that comes with Branchy has a lock where his own have his picture, and no way to delete it.
        const whose = k.locked ? { ...mine, ownerWord: 'Branchy', ownerTip: 'Comes with Branchy', locked: true, open2: false } : { ...mine, locked: false, open2: true }
        return {
          cls: 'row', name: '/' + k.name, what: whatOf(k.text), used: 'In ' + plural(kitsWith(k.name), 'kit'), ...whose, open,
          mine: true, menuOpen: tf(menu), hasMenu: menu, menuLabel: 'More for /' + k.name, toggleMenu: () => this.setState({ rowpop: menu ? '' : key, pop: '' }),
          menu: k.locked ? [menuLine('Open', open)] : [menuLine('Open', open), menuLine('Delete…', () => this.setState({ ask: key, rowpop: '' }), true)],
        }
      })
      // ---- kits: his own, kept by the node
      const subOf = (account) => n.subscriptions.find((c) => c.id === account)
      // his own name for a model, kept with the subscription it runs on: it stands in quotes beside the model's name
      const ownNote = (a) => { const sub = subOf(a.account); const m = sub && sub.models.find((x) => x.name === a.model); return m && m.own ? '“' + m.own + '”' : '' }
      const edOf = (k) => ({ id: k.id, name: k.name, what: k.what, agents: k.agents.map((a) => ({ ...a })), lead: k.lead, skills: k.skills.slice(), tasks: k.tasks.slice(), from: '' })
      const blankKit = { id: 'new', name: '', what: '', agents: [], lead: -1, skills: [], tasks: [], from: '' }
      const ed = s.ed
      const kpop = ed ? s.kpop : ''
      const openKit = (k, more) => () => this.setState({ ...closeAll, ed: { ...edOf(k), ...(more || {}) }, dirty: !!more })
      const setEd = (p, more) => { if (ed) this.setState({ ed: { ...ed, ...p }, dirty: true, ...(more || {}) }) }
      const flipK = (name) => () => this.setState({ kpop: kpop === name ? '' : name })
      const kitCard = (k) => {
        const key = 'kit:' + k.id
        const menu = s.rowpop === key
        return {
          cls: 'card', name: k.name, what: k.what, agents: k.agents.map((a) => ({ model: a.model, note: ownNote(a) })),
          sum: plural(k.agents.length, 'agent') + ' · ' + plural(k.skills.length, 'skill'), ...mine, open: openKit(k),
          menuOpen: tf(menu), hasMenu: menu, menuLabel: 'More for ' + k.name, toggleMenu: () => this.setState({ rowpop: menu ? '' : key, pop: '', way: '' }),
          menu: [menuLine('Open', openKit(k)), menuLine('Make a copy', openKit(k, { id: 'new', name: (k.name + ' copy').slice(0, 80) })), menuLine('Delete…', () => this.setState({ ask: key, rowpop: '' }), true)],
        }
      }
      const kitList = [...n.kits].sort((a, b) => a.name.localeCompare(b.name))
      const kitGroups = kitList.length ? [{ name: 'Yours', count: String(kitList.length), rows: kitList.map(kitCard) }] : []
      // his tasks, by the agents he has on them: a kit made from one copies its set-up, not what was said there
      const onTasks = n.conversations.filter((c) => c.tool !== 'shell' && c.group && c.groupTask).reduce((all, c) => { const key = c.group + '/' + c.groupTask; const at = all.find((t) => t.key === key); if (at) at.convs.push(c); else all.push({ key, group: c.group, task: c.groupTask, convs: [c] }); return all }, [])
      const groupName = (id) => { const g = hub.getState().groups.find((x) => x.id === id); return g ? g.name : '' }
      const fromTask = (t) => () => {
        const title = t.convs[t.convs.length - 1].title
        this.setState({ pop: '', way: '' })
        actions.kitFrom(t.group, t.task).then((d) => this.setState({ ...closeAll, ed: { ...blankKit, name: title.slice(0, 80), from: title, agents: d.agents, lead: d.lead, skills: d.skills }, dirty: true })).catch(failed)
      }
      const canSaveKit = !!ed && ed.name.trim().length > 0
      const kOpenAgent = !!ed && s.kopen >= 0 && !!ed.agents[s.kopen]
      // The node keeps each file as it is given; the kit holds it once it is saved with it.
      const addKitFiles = async (i, list) => {
        for (const file of list) {
          const now = this.state.ed
          const at = now && now.agents[i]
          if (!at) return
          const had = at.files || []
          if (had.some((f) => f.name === file.name && f.size === file.size)) continue
          if (had.length >= FILES_MOST) { say('An agent of a kit takes ' + FILES_MOST + ' files'); return }
          try {
            const kept = await keepForKit(file)
            const then = this.state.ed
            if (!then || !then.agents[i] || then.agents[i].model !== at.model) return
            this.setState({ ed: { ...then, agents: then.agents.map((x, j) => (j === i ? { ...x, files: (x.files || []).concat(kept) } : x)) }, dirty: true })
          } catch (e) { failed(e); return }
        }
      }
      const addTask = () => { const t = s.newTask.trim(); if (t) setEd({ tasks: ed.tasks.concat(t) }, { newTask: '' }) }
      const myGroups = hub.getState().groups
      const kitVals = ed
        ? {
            kName: ed.name, kWhat: ed.what, kWhatH: nLines(ed.what, 96, 5) * 22 + 'px', typeKName: (e) => setEd({ name: String(e.target.value).slice(0, 80) }), typeKWhat: (e) => setEd({ what: String(e.target.value).slice(0, 2000) }),
            kHow: [{ name: 'Each on its own', hasFace: false, model: '', padL: '10px', on: tf(ed.lead < 0), set: () => setEd({ lead: -1 }) }].concat(ed.agents.length > 1 ? ed.agents.map((a, i) => ({ name: a.model + ' leads', hasFace: true, model: a.model, padL: '5px', on: tf(ed.lead === i), set: () => setEd({ lead: i }) })) : []),
            kAgents: ed.agents.map((a, i) => {
              const setA = (p, more) => setEd({ agents: ed.agents.map((x, j) => (j === i ? { ...x, ...p } : x)) }, more)
              const open = s.kopen === i
              return {
                model: a.model, modelLabel: 'Model: ' + a.model, job: a.prompt.split('\n')[0] || 'What should it do…', jobFg: a.prompt ? '$t3' : '$t4', jobLabel: 'The prompt of ' + a.model, prompt: a.prompt, promptLabel: 'Prompt of ' + a.model, promptH: nLines(a.prompt, 96, 6) * 21 + 'px', effort: a.effort, effortLabel: 'Effort: ' + a.effort, lead: ed.lead === i,
                mOpen: kpop === 'm' + i, toggleModel: flipK('m' + i),
                pick: (m, account) => { if (typeof m !== 'string' || !m) return; const acct = typeof account === 'string' ? account : ''; setA({ model: m, account: acct }, { kpop: '' }) },
                open, turn: open ? 'rotate(90deg)' : 'rotate(0deg)', toggle: () => this.setState({ kopen: open ? -1 : i, kpop: '' }), type: (e) => setA({ prompt: String(e.target.value).slice(0, 20000) }),
                files: (a.files || []).map((f) => ({ name: f.name, label: 'Take ' + f.name + ' off', drop: () => setA({ files: (a.files || []).filter((x) => x !== f) }) })), addFile: async () => addKitFiles(i, await pickFiles()),
                eOpen: kpop === 'e' + i, toggleEffort: flipK('e' + i), efforts: EFFORTS.map((name) => ({ name, on: tf(name === a.effort), picked: name === a.effort, set: () => setA({ effort: name }, { kpop: '' }) })),
                dropLabel: 'Take ' + a.model + ' out', drop: () => setEd({ agents: ed.agents.filter((x, j) => j !== i), lead: ed.lead === i ? -1 : ed.lead > i ? ed.lead - 1 : ed.lead }, { kopen: -1, kpop: '' }),
              }
            }),
            kAddOpen: kpop === 'add', toggleKAdd: () => { if (kpop !== 'add' && ed.agents.length >= AGENTS_MOST) say('A kit takes ' + AGENTS_MOST + ' agents'); else flipK('add')() },
            addAgent: (m, account) => { if (typeof m !== 'string' || !m) return; const acct = typeof account === 'string' ? account : ''; setEd({ agents: ed.agents.concat([{ model: m, account: acct, prompt: '', effort: 'High', files: [] }]) }, { kpop: '', kopen: ed.agents.length }) },
            kSkills: ed.skills.map((name) => ({ name: '/' + name, label: 'Take /' + name + ' off', drop: () => setEd({ skills: ed.skills.filter((x) => x !== name) }) })),
            kSkOpen: kpop === 'sk', toggleKSk: () => { if (kpop !== 'sk' && ed.skills.length >= KIT_SKILLS) say('A kit takes ' + KIT_SKILLS + ' skills'); else flipK('sk')() },
            kSkLeft: n.skills.filter((k) => !ed.skills.includes(k.name)).map((k) => ({ name: '/' + k.name, add: () => setEd({ skills: ed.skills.concat(k.name) }, { kpop: '' }) })), kSkNone: n.skills.every((k) => ed.skills.includes(k.name)),
            kConns: [], kCnOpen: false, toggleKCn: () => notBuilt('Connections'), kCnLeft: [], kCnNone: false,
            // a task's text may have several lines: it shows up to three and cuts the rest; a press turns it into the field
            kTasks: ed.tasks.map((name, i) => ({
              name, label: 'Task ' + (i + 1), shown: s.ktask !== i, editing: s.ktask === i, h: nLines(name, 100, 3) * 21 + 'px', edit: () => this.setState({ ktask: i, kpop: '' }), done: () => this.setState({ ktask: -1 }),
              key: (e) => { if (e && e.key === 'Enter' && !e.shiftKey) { if (e.preventDefault) e.preventDefault(); this.setState({ ktask: -1 }) } },
              type: (e) => setEd({ tasks: ed.tasks.map((x, j) => (j === i ? String(e.target.value).slice(0, 2000) : x)) }), dropLabel: 'Take “' + name + '” out', drop: () => setEd({ tasks: ed.tasks.filter((x, j) => j !== i) }, { ktask: -1 }),
            })),
            kNewTask: s.newTask, kNewH: nLines(s.newTask, 100, 3) * 21 + 'px', kHasNewTask: s.newTask.trim().length > 0, typeNewTask: (e) => this.setState({ newTask: String(e.target.value).slice(0, 2000) }),
            keyNewTask: (e) => { if (e && e.key === 'Enter' && !e.shiftKey) { if (e.preventDefault) e.preventDefault(); addTask() } }, addTask,
            kIsOld: ed.id !== 'new', kIsNew: ed.id === 'new', kFrom: s.shake > 0 || ed.id === 'new' ? '' : 'Your kit',
            // With one group it is that group's dialog for a new task; with more, the list of his groups, where he picks one.
            kTalkHref: 'KitTalk.dc.html', kUseHref: ed.id === 'new' || s.dirty ? 'KitSave.dc.html' : myGroups.length === 1 ? '#/group/' + myGroups[0].id + '/kit:' + ed.id : '#/groups//kit:' + ed.id,
            kUseCls: s.dirty ? 'b line' : 'b main', kSaveCls: ed.id === 'new' ? (canSaveKit ? 'b main' : 'b line') : s.dirty && canSaveKit ? 'b main' : 'b line', kSaveWord: ed.id === 'new' ? 'Create kit' : 'Save',
            kDrop: !!s.kdrop && s.kopen >= 0 && !!ed.agents[s.kopen],
            saveKit: () => {
              if (!canSaveKit || (ed.id !== 'new' && !s.dirty)) return
              // a task he was still writing counts
              const tasks = ed.tasks.concat(s.newTask.trim() ? [s.newTask.trim()] : [])
              actions.saveKit({ id: ed.id === 'new' ? undefined : ed.id, name: ed.name.trim(), what: ed.what, agents: ed.agents, lead: ed.lead, skills: ed.skills, tasks }).then(() => this.setState(closeAll)).catch(failed)
            },
          }
        : {
            kName: '', kWhat: '', kWhatH: '22px', typeKName: none, typeKWhat: none, kHow: [], kAgents: [], kAddOpen: false, toggleKAdd: none, addAgent: none, kSkills: [], kConns: [], kSkOpen: false, toggleKSk: none, kSkLeft: [], kSkNone: false, kCnOpen: false, toggleKCn: none, kCnLeft: [], kCnNone: false,
            kTasks: [], kNewTask: '', kNewH: '21px', kHasNewTask: false, typeNewTask: none, keyNewTask: none, addTask: none, kIsOld: false, kIsNew: false, kFrom: '', kTalkHref: 'KitTalk.dc.html', kUseHref: '#/groups', kUseCls: 'b line', kSaveCls: 'b line', kSaveWord: 'Save', kDrop: false, saveKit: none,
          }

      // Applications were taken out on his word of 9 December 2026 (a list no agent could use). The picture still
      // has its parts, so each of them gets a value that shows nothing.
      const noApps = {
        axFoundMax: 'none', axFound: [], axPath: '', typeAxPath: none, axBrowse: none, axMark: '', axTileLine: '$frame', axName: '', typeAxName: none, axWhat: '', typeAxWhat: none, axAddCls: 'b line', axAdd: none,
        isAppEdit: false, aeMark: '', aeName: '', typeAeName: none, aeWhat: '', typeAeWhat: none, aePath: '', aeChoose: none, aeUsed: false, aeFaces: [], aeUsedWord: '', aeRemove: none,
        aeBusy: false, aeIdle: true, aeOp: '1', aeSaveCls: 'b line', aeSave: none, apps: [], isApps: false,
      }

      // ---- a plain question before something goes
      const askSkill = String(s.ask).startsWith('skill:') ? n.skills.find((k) => 'skill:' + k.id === s.ask) : null
      const askKit = String(s.ask).startsWith('kit:') ? n.kits.find((k) => 'kit:' + k.id === s.ask) : null
      const askN = askSkill ? kitsWith(askSkill.name) : 0
      const askDef = askKit ? ['Delete the kit “' + askKit.name + '”?', '', 'Delete', () => { actions.deleteKit(askKit.id).catch(failed); this.setState({ ask: '' }) }]
        : askSkill ? ['Delete the skill /' + askSkill.name + '?', askN ? 'In ' + plural(askN, 'kit') : '', 'Delete', () => { actions.deleteSkill(askSkill.id).catch(failed); this.setState({ ask: '', sk: null }) }] : null

      // ---- the page
      const count = new Set(cards.reduce((all, c) => all.concat(c.models.filter((m) => m.on).map((m) => m.name)), [])).size
      const openDlg = (p) => () => this.setState({ ...closeAll, ...p })
      const isSkills = s.tab === 'skills'
      const isKits = s.tab === 'kits'
      const subWay = (way) => () => this.setState({ way })
      const kitWays = [['Empty', D.empty, openDlg({ ed: blankKit }), '', false], ['From a task', D.task, subWay('task'), '', true], ['A copy of one of yours', D.copy, subWay('copy'), '', true]]
      const skWays = [['Write it yourself', D.pen, openDlg({ sk: { way: 'write' } }), ''], ['With a model', D.face, openDlg({ sk: { way: 'model' } }), ''], ['From a task or a conversation', D.talk, openDlg({ sk: { way: 'from' } }), '']]
      const ways = isKits ? kitWays : isSkills ? skWays : [['A subscription', D.sub, openDlg({ mx: { way: 'sub' } }), ''], ['An API key', D.key, openDlg({ mx: { way: 'key' } }), ''], ['A router', D.conn, () => { this.setState({ pop: '' }); notBuilt('Routers') }, 'OpenRouter, Bedrock, Vertex'], ['On this computer', D.local, openDlg({ mx: { way: 'local' } }), '']]
      const popOpen = s.pop === 'add'
      // "From a task" opens the list of his tasks; picking one opens the editor already filled from it
      const popList = popOpen && isKits && (s.way === 'task' || s.way === 'copy')
      const popRows = !popList ? [] : s.way === 'task'
        ? onTasks.map((t) => { const lead = t.convs.find((c) => c.leads) || t.convs[t.convs.length - 1]; return { name: lead.title, model: lead.model || 'Agent', note: [groupName(t.group), plural(t.convs.length, 'agent')].filter(Boolean).join(' · '), go: fromTask(t) } })
        : kitList.map((k) => ({ name: k.name, model: k.agents.length ? k.agents[0].model : 'Agent', note: '', go: openKit(k, { id: 'new', name: (k.name + ' copy').slice(0, 80) }) }))
      const dlgKind = ed ? 'kit' : sk ? 'skill' : mc ? 'card' : mx ? 'model' : ''
      const dlg = {
        kit: [ed && ed.id === 'new' ? 'New kit' : 'Kit', '760px', '40px'],
        skill: [!sk ? '' : sk.id ? 'Skill' : sk.way === 'write' ? 'New skill' : sk.way === 'model' ? 'New skill with a model' : 'New skill from a task or a conversation', '680px', '72px'],
        card: [!mcCard ? '' : { sub: 'Subscription', key: 'API key', local: 'On this computer' }[kindOf(mcCard)], '600px', '96px'],
        model: [!mx ? '' : mx.way === 'sub' ? 'Add a subscription' : mx.way === 'key' ? 'Add an API key' : 'Models on this computer', mxList ? '480px' : mx && mx.wait ? '720px' : '560px', mxList || (mx && mx.wait) ? '96px' : '130px'],
        '': ['', '600px', '130px'],
      }[dlgKind]
      const dlgChanged = dlgKind === 'kit' ? !!s.dirty : dlgKind === 'card' ? mc.changed : false
      const dlgBusy = dlgKind === 'skill' && sk.busy
      const tab = (id) => () => this.setState({ tab: id, pop: '', way: '', rowpop: '' })
      return {
        tabs: [['models', 'Models', String(count), tab('models')], ['kits', 'Kits', String(n.kits.length), tab('kits')], ['skills', 'Skills', String(n.skills.length), tab('skills')], ['conns', 'Connections', '', () => notBuilt('Connections')]]
          .map((t) => ({ name: t[1], num: t[2], on: tf(s.tab === t[0]), set: t[3] })),
        isModels: !isSkills && !isKits, isKits, isSkills, isConns: false,
        addWord: isKits ? 'New kit' : isSkills ? 'New skill' : 'Add model', addHas: 'menu', popOpen, popW: popList && s.way === 'task' ? '404px' : isKits ? '288px' : isSkills ? '316px' : '296px', pressAdd: () => this.setState({ pop: popOpen ? '' : 'add', way: '', rowpop: '' }),
        popIsWays: popOpen && !popList, popIsList: popList, popTitle: s.way === 'task' ? 'From a task' : 'A copy of one of yours', popBack: () => this.setState({ way: '' }), popRows,
        ways: ways.map((m) => ({ name: m[0], d: m[1], go: m[2], paid: false, more: !!m[4], sub: m[3] })),
        anyPop: popOpen || !!s.rowpop, closePops: () => this.setState({ pop: '', way: '', rowpop: '' }),
        subs, kitGroups,
        // His own first, then the ones that come with Branchy, each under its own heading.
        skillGroups: [['Yours', skillRows.filter((k) => !k.locked)], ['Comes with Branchy', skillRows.filter((k) => k.locked)]].filter((g) => g[1].length).map((g) => ({ name: g[0], count: String(g[1].length), rows: g[1] })),
        conns: [],
        dlgOpen: !!dlgKind, dlgTitle: dlg[0], dlgW: dlg[1], dlgTop: dlg[2], dlgHasMid: false, dlgHasMark: false, dlgHasFrom: dlgKind === 'kit' && ed.id === 'new' && !!ed.from, dlgFrom: ed && ed.from ? 'From ' + ed.from : '', dlgPaid: false,
        dlgCls: s.shake > 0 ? (s.shake % 2 ? 'shakea' : 'shakeb') : 'dlg', warnOn: s.shake > 0 && dlgChanged, dlgBusy, dlgCloseOp: dlgBusy ? '.45' : '1',
        pressShade: () => { if (dlgBusy) return; if (dlgChanged) this.setState({ shake: s.shake + 1 }); else if (!(mx && mx.wait)) close() },
        closeDlg: close, dpop: !!kpop || (!!sk && !!s.skpop), closeDpop: () => this.setState({ kpop: '', skpop: false }),
        // A file dragged onto a kit goes beside the prompt that is open. With none open there is nowhere for it.
        dragOver: (e) => { if (e && e.preventDefault) e.preventDefault(); if (kOpenAgent && !s.kdrop) this.setState({ kdrop: true }) },
        dragLeave: (e) => { const t = e && e.currentTarget; if (t && t.contains && e.relatedTarget && t.contains(e.relatedTarget)) return; if (s.kdrop) this.setState({ kdrop: false }) },
        dropFile: (e) => {
          if (e && e.preventDefault) e.preventDefault()
          const list = e && e.dataTransfer ? [...e.dataTransfer.files] : []
          if (s.kdrop) this.setState({ kdrop: false })
          if (kOpenAgent && list.length) addKitFiles(s.kopen, list)
        },
        isKitDlg: dlgKind === 'kit', isSkillDlg: dlgKind === 'skill', isAppDlg: false, isModelDlg: dlgKind === 'model',
        askOpen: !!askDef, askTitle: askDef ? askDef[0] : '', askHasNote: !!askDef && !!askDef[1], askNote: askDef ? askDef[1] : '', askWord: askDef ? askDef[2] : '', askYes: askDef ? askDef[3] : none, askNo: () => this.setState({ ask: '' }),
        ...kitVals, ...skVals, ...noApps, ...mcVals, ...mxVals,
      }
    }
  }
