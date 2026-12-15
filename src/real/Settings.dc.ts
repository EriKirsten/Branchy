// @ts-nocheck
// Settings with what the program really keeps. The picture is the canvas's T3Settings. A switch works at once and is
// kept by the node; what belongs to his account is kept by the hub. A part the program cannot do yet says so in its
// second line and has nothing to press.
import qrcode from 'qrcode-generator'
import { applyLook, LOOKS } from '../dc/looks'
import { flavor } from '../app/flavor'
import { withStores } from './base'
import { keepCallDevices, meter, meterActions } from './calling'
import { hub } from './hub'
import { hubActions, hubWord } from './hubClient'
import { writeInvitation } from './invitation'
import { comboOf, keyOf } from './keys'
import { startsWith } from './Home.dc'
import { say } from './nav'
import { circleOf } from './Rail.dc'
import { actions, atWorkHere, node, nodeUrl } from './node'
import { askNotices, tellsOn } from './tell'
import { buttonOf, lineOf } from './update'
import { update, updateActions } from './updating'

const NOT = 'Not built yet'

export default (DCLogic) =>
  class RealSettings extends withStores(DCLogic) {
    mounted() {
      // Calls: the names of the devices and the meter of the microphone. Nothing is asked of a device until a row is pressed.
      this.offMeter = meter.subscribe(() => this.forceUpdate())
      // About: where the window stands with a new version.
      this.offUpdate = update.subscribe(() => this.forceUpdate())
    }

    updated() {
      // The microphone is listened to only while he is on "Calls".
      const sec = (this.state && this.state.sec) || (this.props || {}).start || 'general'
      if (sec !== 'calls' && meter.getState().listening) meterActions.stop()
    }

    unmounted() {
      if (this.offMeter) this.offMeter()
      if (this.offUpdate) this.offUpdate()
      meterActions.stop()
    }

    renderVals() {
      const pr = this.props || {}
      const n = node.getState()
      const h = hub.getState()
      const set = n.settings
      const s = { sec: pr.start || 'general', pop: '', cap: '', code: '', form: null, two: null, asked: 0, railOpen: '', ...(this.state || {}) }
      const noop = () => {}
      const first = { fold: false, boot: false, keepWorking: true, awake: true, resume: true, readAsk: true, shareHub: false }
      const isOn = (id) => (set[id] !== undefined ? set[id] === true : first[id])
      const swOf = (on, flip) => ({ on: on ? 'true' : 'false', track: on ? '$t1' : '$strong', x: on ? '14px' : '2px', knob: on ? '$ground' : '$t2', flip })
      const sw = (id) => { const on = isOn(id); return swOf(on, () => actions.settings({ [id]: !on })) }
      const blank = { name: '', hasSub: false, sub: '', subCls: '', hasPic: false, pic: '', picBg: '$t1', hasMeter: false, meter: [], isSw: false, on: 'false', track: '$strong', x: '2px', knob: '$t2', flip: noop, isTwo: false, pair: [], isSeg: false, opts: [], isKey: false, keyLabel: '', capS: 'false', capturing: false, caps: [], keyDown: noop, isPick: false, hasFace: false, value: '', value2: '', openS: 'false', listOpen: false, modelsOpen: false, isBtn: false, btn: '', btnCls: 'b line', hasBtn2: false, btn2: '', btn2Cls: 'b bad', flip2: noop, isWays: false, ways: [], z: 'auto' }
      const row = (name, more) => ({ ...blank, name, ...more })
      const swRow = (name, id, sub) => row(name, { isSw: true, ...sw(id), hasSub: !!sub, sub: sub || '' })
      const pickRow = (name, id, value, list, pick) => {
        const open = s.pop === id
        return row(name, { isPick: true, value, openS: open ? 'true' : 'false', listOpen: open, z: open ? '8' : 'auto', flip: () => this.setState({ pop: open ? '' : id, cap: '' }), opts: list.map((o) => ({ name: o, isOn: o === value, on: o === value ? 'true' : 'false', pick: () => { this.setState({ pop: '' }); pick(o) } })) })
      }
      // Side by side: where another agent opens, as two small pictures to press.
      const waysRow = (name, value, pick) => row(name, { isWays: true, ways: [['right', 'To the right', 'scr'], ['down', 'Down', 'scr dn']].map((w) => ({ name: w[1], scr: w[2], on: w[0] === value ? 'true' : 'false', pick: () => pick(w[0]) })) })
      const segRow = (name, value, list, pick) => row(name, { isSeg: true, opts: list.map((o) => ({ name: o, isOn: o === value, on: o === value ? 'true' : 'false', pick: () => pick(o) })) })
      const btnRow = (name, sub, btn, run, more) => row(name, { hasSub: !!sub, sub: sub || '', isBtn: !!btn, btn: btn || '', flip: run || noop, ...(more || {}) })
      const later = (name, why) => btnRow(name, why || NOT, '')
      const notes = set.notes || {}
      const twoRow = (name, id) => row(name, { isTwo: true, pair: [['Notice', 'n_'], ['Sound', 's_']].map((p) => { const on = tellsOn(p[1] + id); return { name: p[0], label: name + ': ' + p[0].toLowerCase(), ...swOf(on, () => { if (!on && p[1] === 'n_') askNotices(); actions.settings({ notes: { ...notes, [p[1] + id]: !on } }) }) } }) })
      // His devices for calls belong to this computer, so the window keeps them and the node does not.
      const md = meter.getState()
      const devRow = (name, id, kind, list, look, after) => {
        const open = s.pop === id
        const chosen = md.devices[kind]
        return {
          ...pickRow(name, id, chosen ? chosen.name : 'Default', ['Default'].concat(list.map((d) => d.name)), (o) => { keepCallDevices({ [kind]: list.find((d) => d.name === o) || null }); if (after) after() }),
          // The names are read when the row is pressed: only then is the device asked for.
          flip: () => { if (open) this.setState({ pop: '' }); else look().then((ok) => { if (ok) this.setState({ pop: id, cap: '' }) }) },
        }
      }
      const keys = set.keys || {}
      const keyRow = (name, id, sub) => {
        const cap = s.cap === id
        return row(name, {
          hasSub: !!sub, sub: sub || '', isKey: true, keyLabel: name + ': ' + keyOf(id) + '. Press to change', capS: cap ? 'true' : 'false', capturing: cap, caps: cap ? [] : keyOf(id).split(' ').map((k) => ({ k })),
          flip: () => this.setState({ cap: cap ? '' : id, pop: '' }),
          keyDown: (e) => {
            if (!cap || !e) return
            const combo = comboOf(e)
            if (!combo) return
            e.preventDefault()
            e.stopPropagation()
            if (combo === 'Esc' && id !== 'k_stop') { this.setState({ cap: '' }); return }
            // "Go to a place" keeps its five numbers; only what is held with them changes.
            const kept = id === 'k_places' ? combo.replace(/\s*\S+$/, '') + ' 1…5' : combo
            actions.settings({ keys: { ...keys, [id]: kept.trim() } })
            this.setState({ cap: '' })
          },
        })
      }
      const quick = startsWith()
      const modes = ['Manual', 'Accept edits', 'Plan', 'Auto', 'Bypass permissions']
      const modelOpen = s.pop === 'model'
      const signedIn = h.state === 'signedIn' && !!h.me
      // The hub inside this computer's own service, not one that merely runs on the same machine.
      const own = !h.url || h.url === nodeUrl
      // What is typed on another computer to reach this one: its numbers, the name only where there are none.
      const share = n.sharing
      const numbers = share.addresses.filter((a) => /\/\/\d/.test(a))
      const shareSub = share.on ? (numbers.length ? numbers : share.addresses).join('   ') : isOn('shareHub') ? share.problem : ''

      // An invitation he just made, as he hands it on: with where this hub is reached in front of the hub's code, so
      // the other person pastes one line and types no address (invitation.ts). A hub no other computer reaches
      // (sharing off) hands out the code alone.
      const reach = own ? (share.on ? share.addresses : []) : [h.url]
      const given = s.fresh ? writeInvitation(reach, s.fresh.code) || s.fresh.code : ''
      // The row shows its beginning: the whole line is long, and it is handed on with Copy.

      // one small dialog for what must be typed: a new e-mail, a new password, the password to confirm something
      const form = s.form
      const ask = (title, text, fields, verb, run, bad) => this.setState({ form: { title, text, fields: fields.map((f) => ({ ...f, value: '' })), verb, run, bad: !!bad, problem: '' }, pop: '' })
      const up = update.getState().status
      const upBtn = buttonOf(up)
      // Starting again as the new version ends the service, and with it every agent that works: said before it is done.
      const atWork = atWorkHere()
      const restart = () => (atWork ? ask('Restart Branchy?', atWork === 1 ? 'One agent is working. It stops.' : atWork + ' agents are working. They stop.', [], 'Restart Branchy', async () => updateActions.restart()) : updateActions.restart())
      const runForm = async () => {
        if (!form || form.busy) return
        const values = Object.fromEntries(form.fields.map((f) => [f.id, f.value]))
        if (form.fields.some((f) => !f.value)) { this.setState({ form: { ...form, problem: 'Fill in every field' } }); return }
        this.setState({ form: { ...form, busy: true, problem: '' } })
        try { await form.run(values); this.setState({ form: null }) } catch (e) { this.setState({ form: { ...form, busy: false, problem: e.message } }) }
      }
      // The password first: a sign-in in other hands must not put a second step of its own on the account.
      const startTwo = () => ask('Set up two-step sign-in', '', [{ id: 'password', label: 'Your password', type: 'password' }], 'Continue', async (v) => {
        const made = await hubActions.twoStepStart(v.password)
        this.setState({ pop: 'two', code: '', two: made, twoBad: '' })
      })

      // Whose hub it is. An owner is made at the hub's own computer (or with the code shown where a hub
      // alone was started); from then on that person decides who gets an account.
      const day = (at) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
      const admin = h.admin
      const fresh = s.fresh
      const password = { id: 'password', label: 'Your password', type: 'password' }
      const failed = (e) => say(e instanceof Error ? e.message : 'It did not work')
      const hubParts = !signedIn
        ? []
        : h.owner && admin
        ? [
            ['This hub is yours', [
              row('New accounts need an invitation', { isSw: true, ...swOf(admin.inviteOnly, () => { hubActions.inviteOnly(!admin.inviteOnly).catch(failed) }) }),
              btnRow('Invitations', 'One account each, good for 7 days', 'Make one', () => { hubActions.invite().then((made) => this.setState({ fresh: made })).catch(failed) }),
              ...admin.invitations.map((i) => fresh && fresh.id === i.id
                ? btnRow(given.length > 30 ? given.slice(0, 24) + '…' : given, 'Shown only now', 'Copy', () => { navigator.clipboard.writeText(given).then(() => say('Invitation copied'), failed) }, { subCls: '', hasBtn2: true, btn2: 'Remove', btn2Cls: 'b line', flip2: () => { hubActions.uninvite(i.id).catch(failed) } })
                : btnRow('Invitation of ' + day(i.madeAt), 'Good until ' + day(i.until), 'Remove', () => { hubActions.uninvite(i.id).catch(failed) })),
            ]],
            ['People on this hub', admin.accounts.map((a) => btnRow(a.name, a.tag + '   ' + a.email, a.me ? '' : 'Remove…', () => ask('Remove ' + a.name + '?', 'Their account, their conversations of two and their files on this hub go. This cannot be undone.', [password], 'Remove', (v) => hubActions.removeAccount(a.id, v.password), true), { hasPic: true, pic: a.name.slice(0, 2), subCls: 'mono', btnCls: 'b bad' }))],
          ]
        : h.hubOwner
        ? [['This hub', [btnRow('Owner', h.hubOwner, '')]]]
        : [['This hub', [btnRow('Owner', 'Nobody yet', 'Become the owner…', () => ask('Become the owner of this hub', 'New accounts then need an invitation from you.', own ? [password] : [{ id: 'code', label: 'The code shown where the hub was started', type: 'text' }, password], 'Become the owner', (v) => hubActions.claim(v.password, v.code || '')))]]]

      const parts = {
        general: [
          ['Left side', [swRow('Folds by itself', 'fold', 'It opens while the pointer is over it')]],
          ['This computer', [swRow('Start Branchy when the computer starts', 'boot'), segRow('Closing the window', isOn('keepWorking') ? 'Keeps Branchy running' : 'Quits Branchy', ['Keeps Branchy running', 'Quits Branchy'], (o) => actions.settings({ keepWorking: o === 'Keeps Branchy running' })), swRow('Keep the computer awake while agents work', 'awake')]],
          ['Files', [later('Where downloads go, and which program opens a file')]],
        ],
        looks: [['Text', [segRow('Size of the text', set.size || 'Normal', ['Small', 'Normal', 'Large'], (o) => actions.settings({ size: o }))]]],
        agents: [
          ['A new conversation with one key', [
            keyRow('The key', 'k_new', 'Opens a new conversation at once, with the model and mode below'),
            row('Model', { isPick: true, hasFace: !!quick.model, value: quick.model || 'No model yet', value2: quick.model ? quick.effort : '', openS: modelOpen ? 'true' : 'false', modelsOpen: modelOpen, z: modelOpen ? '8' : 'auto', flip: () => this.setState({ pop: modelOpen ? '' : 'model', cap: '' }) }),
            pickRow('Mode', 'mode', quick.mode, modes, (o) => actions.settings({ quick: { ...(set.quick || {}), mode: o } })),
          ]],
          ['While they work', [swRow('Resume by themselves when the tokens are back', 'resume'), segRow('A lead adds agents', n.settings.leadAsks === false ? 'Without asking' : 'Ask me each time', ['Ask me each time', 'Without asking'], (o) => actions.settings({ leadAsks: o === 'Ask me each time' })), swRow('Ask before connecting or disconnecting a conversation', 'readAsk')]],
          ['Side by side view', [waysRow('Another agent opens', set.sideWay === 'down' ? 'down' : 'right', (w) => actions.settings({ sideWay: w }))]],
        ],
        keys: [
          ['Everywhere', [keyRow('New conversation', 'k_new'), keyRow('Switch conversation', 'k_switch', 'To the next one in the list'), keyRow('Fold the left side', 'k_fold'), keyRow('Go to a place', 'k_places', 'Home, Groups, Terminal, Studio, Market'), keyRow('Stop the agent', 'k_stop'), keyRow('A new line in the box', 'k_line')]],
          ['In the Studio', [later('Select, hand, text and pen', 'Changing the keys of the Studio is not built yet')]],
        ],
        notes: [['Tell me when', [twoRow('An agent needs you', 'need'), twoRow('An agent replied', 'reply'), twoRow('A person writes to you', 'person'), twoRow('Someone calls', 'call')]]],
        calls: [['Devices', [
          { ...devRow('Microphone', 'mic', 'mic', md.mics, () => meterActions.listen(), () => meterActions.listen()), hasMeter: md.listening, meter: Array.from({ length: 12 }, (_, i) => ({ bg: i < md.bars ? '$t2' : '$frame' })) },
          devRow('Headset', 'out', 'out', md.outs, () => meterActions.outs()),
          devRow('Camera', 'cam', 'cam', md.cams, () => meterActions.cams()),
          row('Noise reduction', { isSw: true, ...swOf(md.devices.noise, () => keepCallDevices({ noise: !md.devices.noise })) }),
        ]]],
        account: signedIn
          ? [
              ['You', [btnRow(h.me.name, h.me.tag, 'Edit', () => this.setState({ asked: s.asked + 1, railOpen: 'me:x:' + (s.asked + 1) }), { hasPic: true, pic: circleOf(h.me.id, h.me.name, true).mark, picBg: circleOf(h.me.id, h.me.name, true).bg, subCls: 'mono' })]],
              ['Sign-in', [
                btnRow('E-mail', h.email, 'Change…', () => ask('Change your e-mail', '', [{ id: 'email', label: 'New e-mail', type: 'email' }, { id: 'password', label: 'Your password', type: 'password' }], 'Change', (v) => hubActions.changeEmail(v.email, v.password)), { subCls: 'mono' }),
                btnRow('Password', '', 'Change…', () => ask('Change your password', 'At least 10 characters.', [{ id: 'current', label: 'Your password now', type: 'password' }, { id: 'next', label: 'New password', type: 'password' }], 'Change', (v) => hubActions.changePassword(v.current, v.next))),
                h.twoStep
                  ? btnRow('Two-step sign-in', 'On, with an authenticator app', 'Turn off', () => ask('Turn off two-step sign-in', 'Signing in will ask for your password only.', [{ id: 'password', label: 'Your password', type: 'password' }], 'Turn off', (v) => hubActions.twoStepOff(v.password)))
                  : btnRow('Two-step sign-in', s.twoBad || 'Off', 'Set up…', startTwo),
                // Kept with his account on the hub and told to nobody else.
                btnRow('Phone number', h.phone || 'None', 'Change…', () => ask('Your phone number', '', [{ id: 'phone', label: 'Phone number', type: 'text' }], 'Save', (v) => hubActions.me({ phone: v.phone })), h.phone ? { subCls: 'mono', hasBtn2: true, btn2: 'Remove', btn2Cls: 'b line', flip2: () => { hubActions.me({ phone: '' }).catch(failed) } } : {}),
              ]],
              ['Signed in on', h.sessions.map((d) => btnRow(d.device, d.current ? 'This one' : 'Last used ' + new Date(d.lastAt).toLocaleDateString(), d.current ? '' : 'Sign out', () => hubActions.signOutSession(d.id)))],
              ['Other people', [segRow('Who may write to you and invite you', h.reach || 'Everyone on Branchy', ['Everyone on Branchy', 'People in my groups'], (o) => hubActions.reach(o))]],
              ['Leaving', [
                btnRow('Sign out on this computer', '', 'Sign out', () => hubActions.signOut()),
                btnRow('Delete your account', 'Your conversations with people and your files on the hub go', 'Delete…', () => ask('Delete your account?', 'This cannot be undone. Your agents and their conversations on this computer stay.', [{ id: 'password', label: 'Your password', type: 'password' }], 'Delete', (v) => hubActions.deleteAccount(v.password), true), { btnCls: 'b bad' }),
              ]],
            ]
          : [['You', [btnRow('Not signed in', h.state === 'lost' ? 'The hub cannot be reached' : '', '')]]],
        about: [
          ['Branchy', [
            // Always to be changed, signed in or not: a hub elsewhere that is switched off must not lock him out.
            btnRow('The hub runs on', own ? 'This computer' : hubWord(h.url), 'Change…', () => ask('Where the hub runs', 'The address of the machine that runs the hub, or an invitation from its owner. You sign in again there.', [{ id: 'url', label: 'Address or invitation', type: 'text' }], 'Change', (v) => hubActions.moveTo(v.url)), { subCls: own ? '' : 'mono', hasBtn2: !own, btn2: 'This computer', btn2Cls: 'b line', flip2: () => { hubActions.moveTo('').catch((e) => say(e instanceof Error ? e.message : 'It did not work')) } }),
            // Only where the hub is this computer's own: then this computer can be the one others sign in on.
            ...(own ? [row('Other computers may use it', { isSw: true, ...sw('shareHub'), hasSub: !!shareSub, sub: shareSub, subCls: share.on ? 'mono' : '' })] : []),
            // Where the window stands with a new version (update.ts). In a browser there is no window, and the row only names the program.
            btnRow('Version ' + (n.version || ''), lineOf(up) || flavor.name, upBtn, upBtn === 'Restart now' ? restart : updateActions.check),
            later('Log of actions'),
          ]],
          ...hubParts,
        ],
      }
      const secDefs = [
        ['general', 'General', 'M4 6h16M4 12h16M4 18h16M8 4v4M15 10v4M10 16v4'],
        ['looks', 'Appearance', 'M12 3a9 9 0 100 18c1.5 0 2-1 2-2s-.5-2 1-2h2a4 4 0 004-4c0-5-4-8-9-8zM7.5 12v.1M9.5 8v.1M14 7v.1'],
        ['agents', 'Agents', 'M8 4h8v5H8zM6 13h12v7H6zM12 9v4M10 6.5v.1M14 6.5v.1'],
        ['keys', 'Keys', 'M3 7h18v10H3zM7 11v.1M11 11v.1M15 11v.1M8 14h8'],
        ['notes', 'Notifications', 'M6 16V11a6 6 0 0112 0v5l2 2H4zM10 20h4'],
        ['calls', 'Calls', 'M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z'],
        ['account', 'Account', 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0'],
        ['about', 'About', 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 7.6v.4'],
      ]
      const look = String(set.look || 'ink')
      const pickLook = (id) => { applyLook(id); try { localStorage.setItem('branchy.look', id) } catch {} actions.settings({ look: id }) }

      // the code to scan: the real one, as many squares as it needs
      let qr = []
      let qrN = 21
      if (s.two && s.two.uri) {
        const code = qrcode(0, 'M')
        code.addData(s.two.uri)
        code.make()
        qrN = code.getModuleCount()
        for (let y = 0; y < qrN; y += 1) for (let x = 0; x < qrN; x += 1) qr.push({ bg: code.isDark(y, x) ? '#08090a' : 'transparent' })
      }
      const qrPx = Math.max(2, Math.floor(132 / qrN)) + 'px'
      const codeOk = /^\d{6}$/.test(s.code)
      return {
        railOpen: s.railOpen, railSmall: isOn('fold') ? 'true' : 'false',
        secs: secDefs.map((d) => ({ name: d[1], d: d[2], on: s.sec === d[0] ? 'true' : 'false', go: () => this.setState({ sec: d[0], pop: '', cap: '' }) })),
        isLooks: s.sec === 'looks', lookId: look,
        looks: LOOKS.map((l) => ({ id: l.id, name: l.name, isOn: look === l.id, on: look === l.id ? 'true' : 'false', fg: look === l.id ? '$t1' : '$t2', pick: () => pickLook(l.id) })),
        groups: (parts[s.sec] || []).map((g, i) => ({ name: g[0], top: i === 0 && s.sec !== 'looks' ? '0' : '26px', rows: g[1] })),
        pickModel: (m, a) => { this.setState({ pop: '' }); actions.settings({ quick: { ...(set.quick || {}), model: String(m || quick.model), account: String(a || ''), effort: quick.effort, mode: quick.mode } }) },
        pickEffort: (e) => actions.settings({ quick: { ...(set.quick || {}), model: quick.model, account: quick.account, mode: quick.mode, effort: String(e || quick.effort) } }),
        anyPop: !!s.pop && s.pop !== 'two', closePop: () => this.setState({ pop: '' }),
        twoOpen: s.pop === 'two' && !!s.two, closeTwo: () => this.setState({ pop: '', code: '', two: null, twoBad: '' }), qr, qrN: String(qrN), qrPx,
        twoKey: s.two ? String(s.two.secret).replace(/(.{4})/g, '$1 ').trim() : '', twoBad: s.pop === 'two' ? s.twoBad || '' : '',
        code: s.code, typeCode: (e) => this.setState({ code: String((e && e.target && e.target.value) || '').replace(/\D/g, '').slice(0, 6), twoBad: '' }),
        twoDeadS: codeOk ? 'false' : 'true', twoOp: codeOk ? '1' : '.45',
        turnOn: async () => { if (!codeOk) return; try { await hubActions.twoStepOn(s.code); this.setState({ pop: '', code: '', two: null, twoBad: '' }) } catch (e) { this.setState({ twoBad: e.message }) } },
        fdOpen: !!form, fdTitle: form ? form.title : '', fdText: form ? form.text : '', fdBad: form ? form.problem : '', fdCls: form && form.bad ? 'b bad' : 'b main', fdVerb: form ? form.verb : '',
        fdFields: form ? form.fields.map((f, i) => ({ label: f.label, type: f.type, value: f.value, type_: (e) => this.setState({ form: { ...form, problem: '', fields: form.fields.map((x, k) => (k === i ? { ...x, value: e.target.value } : x)) } }) })) : [],
        fdClose: () => this.setState({ form: null }), fdRun: runForm, fdKey: (e) => { if (e.key === 'Enter') runForm() },
      }
    }
  }
