// Checks the hub through its own addresses: accounts, sign-in with the second step, people, circles,
// groups and their tasks, messages and files. Once as it runs inside Branchy's service, and once alone as on another machine,
// reached through the node's relay. Made-up people only. Started by scripts/test-hub.ps1.
//   node test-hub.mjs <folder with the built service> <empty data folder>
// The service is started inside dotnet.exe (dotnet Branchy.Server.dll), not as its own freshly built
// program: an antivirus can run a program it has never seen in a sandbox of its own, where nothing it
// writes is kept. The code that runs is the same.
import { spawn } from 'node:child_process'
import { createHash, createHmac, randomBytes } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [program, data] = process.argv.slice(2)
let passed = 0
let failed = 0
const check = (name, ok, detail = '') => {
  if (ok) passed += 1
  else failed += 1
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '  ->  ' + detail))
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const nodeToken = 'test-' + Math.random().toString(36).slice(2)
const children = []

async function start(args, announce, env = {}) {
  if (existsSync(announce)) rmSync(announce)
  const child = spawn('dotnet', [join(program, 'Branchy.Server.dll'), ...args, '--announce', announce], { env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'ignore'] })
  children.push(child)
  // What it writes where it was started: a hub alone shows the code that makes its owner there.
  let said = ''
  child.stdout.on('data', (part) => { said += part })
  for (let i = 0; i < 100 && !existsSync(announce); i += 1) await sleep(100)
  return { child, url: JSON.parse(readFileSync(announce, 'utf8')).url, said: () => said }
}

/** The six digits of an authenticator app (RFC 6238), worked out here on its own. */
function digits(secret, at = Date.now()) {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
  let bits = ''
  for (const c of secret) bits += letters.indexOf(c).toString(2).padStart(5, '0')
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)))
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30000)))
  const h = createHmac('sha1', key).update(counter).digest()
  const o = h[h.length - 1] & 15
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0')
}

/** A way to talk to a hub: straight, or through the node's relay. */
function way(base, relayTo = '') {
  const root = relayTo ? base + '/api/hub-relay' : base + '/hub'
  const extra = relayTo ? { 'x-branchy-hub': relayTo, 'x-branchy-token': nodeToken } : {}
  const call = async (token, method, path, body, raw) => {
    const response = await fetch(root + path, {
      method,
      headers: { ...(raw ? {} : { 'content-type': 'application/json' }), ...(token ? { authorization: 'Bearer ' + token } : {}), ...extra },
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
    })
    const text = await response.text()
    let parsed = null
    try { parsed = text ? JSON.parse(text) : null } catch { parsed = text }
    return { status: response.status, body: parsed }
  }
  const fileUrl = (token, id) => (relayTo ? `${root}/files/${id}?token=${nodeToken}&hub=${encodeURIComponent(relayTo)}&as=${token}` : `${root}/files/${id}?token=${token}`)
  const pictureUrl = (token, id) => (relayTo ? `${root}/people/${id}/picture?token=${nodeToken}&hub=${encodeURIComponent(relayTo)}&as=${token}` : `${root}/people/${id}/picture?token=${token}`)
  const groupPictureUrl = (token, id) => (relayTo ? `${root}/groups/${id}/picture?token=${nodeToken}&hub=${encodeURIComponent(relayTo)}&as=${token}` : `${root}/groups/${id}/picture?token=${token}`)
  // `screen` is the name a screen gives itself; a call is with one screen of a person.
  const listen = (token, screen = '') => {
    const address = (relayTo ? `${root}/events?token=${nodeToken}&hub=${encodeURIComponent(relayTo)}&as=${token}` : `${root}/events?token=${token}`) + (screen ? '&screen=' + screen : '')
    const socket = new WebSocket(address.replace(/^http/, 'ws'))
    const seen = []
    const waiting = []
    let closed = false
    socket.onmessage = (event) => {
      const message = JSON.parse(event.data)
      seen.push(message)
      for (const w of [...waiting]) if (w.test(message)) { waiting.splice(waiting.indexOf(w), 1); w.done(message) }
    }
    socket.onclose = () => { closed = true }
    const until = (test, ms = 8000) =>
      new Promise((done, fail) => {
        const found = seen.find(test)
        if (found) return done(found)
        const w = { test, done }
        waiting.push(w)
        setTimeout(() => { if (waiting.includes(w)) { waiting.splice(waiting.indexOf(w), 1); fail(new Error('waited too long for an event')) } }, ms)
      })
    return { socket, seen, until, clear: () => (seen.length = 0), isClosed: () => closed, ready: new Promise((r, f) => { socket.onopen = r; socket.onerror = () => f(new Error('the stream did not open')) }) }
  }
  return { call, listen, fileUrl, pictureUrl, groupPictureUrl }
}

/** Everything two people (and a third, and a fourth) do, on one hub. */
async function people(label, hub) {
  const { call, listen, fileUrl, pictureUrl, groupPictureUrl } = hub
  const mail = (n) => `${n}.${label.replace(/\W/g, '')}@example.test`

  check(label + ': the hub answers', (await call('', 'GET', '/health')).body?.name === 'Branchy hub')
  check(label + ': nothing is told without a sign-in', (await call('', 'GET', '/state')).status === 401)
  check(label + ': a short password is refused', (await call('', 'POST', '/accounts', { name: 'Erich', email: mail('erich'), password: 'short' })).status === 400)
  const nine = await call('', 'POST', '/accounts', { name: 'Erich', email: mail('erich'), password: '123456789' })
  check(label + ': a password of nine characters is refused, and it says how many it needs', nine.status === 400 && nine.body?.error === 'The password needs at least 10 characters', JSON.stringify(nine.body))

  const e = await call('', 'POST', '/accounts', { name: 'Erich', email: mail('erich'), password: 'correct horse', device: 'Windows' })
  const l = await call('', 'POST', '/accounts', { name: 'Lena', email: mail('lena'), password: 'battery staple', device: 'Windows' })
  const t = await call('', 'POST', '/accounts', { name: 'Tim', email: mail('tim'), password: 'another one 1', device: 'Linux' })
  check(label + ': three people make their accounts', e.status === 200 && l.status === 200 && t.status === 200 && e.body.token.length > 30)
  const [erich, lena, tim] = [e.body.token, l.body.token, t.body.token]
  check(label + ': an e-mail has one account only', (await call('', 'POST', '/accounts', { name: 'Erich', email: mail('erich').toUpperCase(), password: 'correct horse' })).status === 409)

  const es = (await call(erich, 'GET', '/state')).body
  const ls = (await call(lena, 'GET', '/state')).body
  const ts = (await call(tim, 'GET', '/state')).body
  check(label + ': he gets a tag of his name and four digits', /^erich#\d{4}$/.test(es.me.tag), es.me.tag)
  check(label + ': a new account knows nobody', es.people.length === 0 && es.chats.length === 0 && es.sessions.length === 1 && es.sessions[0].current)

  const wrong = await call('', 'POST', '/sessions', { email: mail('erich'), password: 'not this one' })
  check(label + ': a wrong password is refused', wrong.status === 401 && wrong.body.needsCode === false)

  // ---- two people ----
  check(label + ': a tag nobody has', (await call(lena, 'POST', '/people', { tag: 'erich#0000' })).status === 404)
  check(label + ': his own tag', (await call(erich, 'POST', '/people', { tag: es.me.tag })).status === 400)
  const el = listen(erich)
  const ll = listen(lena)
  await Promise.all([el.ready, ll.ready])
  await sleep(200)

  const added = await call(lena, 'POST', '/people', { tag: '  ' + es.me.tag.toUpperCase() + ' ' })
  check(label + ': Lena adds Erich by his tag', added.status === 200 && added.body.kind === 'direct' && added.body.members.length === 2, JSON.stringify(added.body))
  const chat = added.body.id
  await el.until((m) => m.type === 'state')
  const es2 = (await call(erich, 'GET', '/state')).body
  check(label + ': Erich has the conversation and sees Lena online', es2.chats.some((c) => c.id === chat) && es2.people.some((p) => p.name === 'Lena' && p.online === true), JSON.stringify(es2.people))
  check(label + ': adding again finds the same conversation', (await call(erich, 'POST', '/people', { tag: ls.me.tag })).body.id === chat)
  check(label + ': a stranger cannot read it', (await call(tim, 'GET', `/chats/${chat}/messages`)).status === 404)
  check(label + ': nor write into it', (await call(tim, 'POST', `/chats/${chat}/messages`, { text: 'hello' })).status === 404)

  el.clear()
  const first = await call(lena, 'POST', `/chats/${chat}/messages`, { text: 'Hi Erich, are you there?' })
  check(label + ': Lena writes', first.status === 200 && first.body.from === ls.me.id && first.body.text === 'Hi Erich, are you there?')
  const got = await el.until((m) => m.type === 'message' && m.message.id === first.body.id)
  check(label + ': Erich gets it at once', got.message.text === 'Hi Erich, are you there?')
  const counted = await el.until((m) => m.type === 'chat' && m.chat.id === chat && m.chat.unread === 1)
  check(label + ': and one unread message', counted.chat.last === 'Hi Erich, are you there?')

  ll.clear()
  await call(erich, 'POST', `/chats/${chat}/typing`)
  const typing = await ll.until((m) => m.type === 'chat' && m.chat.typing[es.me.id] > 0)
  check(label + ': Lena sees him typing', typing.chat.typing[es.me.id] > Date.now() - 60000)
  await call(erich, 'POST', `/chats/${chat}/read`)
  const read = await ll.until((m) => m.type === 'chat' && m.chat.readAt[es.me.id] === first.body.at)
  check(label + ': and that he read it', Boolean(read))
  check(label + ': his unread count is gone', (await call(erich, 'GET', '/state')).body.chats[0].unread === 0)

  const answer = await call(erich, 'POST', `/chats/${chat}/messages`, { text: 'Yes. From my own computer.', replyTo: first.body.id })
  const back = await ll.until((m) => m.type === 'message' && m.message.id === answer.body.id)
  check(label + ': Erich answers her message, and she gets it', back.message.replyTo === first.body.id && back.message.from === es.me.id)

  await call(lena, 'POST', `/chats/${chat}/messages/${answer.body.id}/react`, { emoji: '👍' })
  const liked = await el.until((m) => m.type === 'message' && m.message.id === answer.body.id && m.message.reactions['👍'])
  check(label + ': a reaction shows for both', liked.message.reactions['👍'][0] === ls.me.id)
  el.clear()
  await call(lena, 'POST', `/chats/${chat}/messages/${answer.body.id}/react`, { emoji: '👍' })
  const unliked = await el.until((m) => m.type === 'message' && m.message.id === answer.body.id)
  check(label + ': and goes when taken back', !unliked.message.reactions['👍'])

  check(label + ': only the writer can change a message', (await call(lena, 'PATCH', `/chats/${chat}/messages/${answer.body.id}`, { text: 'hacked' })).status === 403)
  await call(erich, 'PATCH', `/chats/${chat}/messages/${answer.body.id}`, { text: 'Yes. From my own computer!' })
  const edited = await ll.until((m) => m.type === 'message' && m.message.editedAt > 0)
  check(label + ': a changed message arrives changed', edited.message.text === 'Yes. From my own computer!')
  await call(lena, 'POST', `/chats/${chat}/messages/${first.body.id}/pin`, { pinned: true })
  check(label + ': a message can be pinned', (await el.until((m) => m.type === 'message' && m.message.pinned)).message.id === first.body.id)

  // ---- a file ----
  const bytes = Buffer.from('a small file, sent from one computer to another\n'.repeat(400))
  const kept = await call(lena, 'POST', '/files?name=' + encodeURIComponent('notes for erich.txt'), undefined, bytes)
  check(label + ': a file is taken', kept.status === 200 && kept.body.size === bytes.length && kept.body.name === 'notes for erich.txt', JSON.stringify(kept.body))
  check(label + ': before it is sent, the other cannot open it', (await fetch(fileUrl(erich, kept.body.id))).status === 404)
  check(label + ': nobody can send a file of someone else', (await call(erich, 'POST', `/chats/${chat}/messages`, { text: '', files: [kept.body.id] })).status === 400)
  const withFile = await call(lena, 'POST', `/chats/${chat}/messages`, { text: '', files: [kept.body.id] })
  check(label + ': it goes with a message', withFile.status === 200 && withFile.body.files[0].name === 'notes for erich.txt')
  const fetched = await fetch(fileUrl(erich, kept.body.id))
  const same = Buffer.from(await fetched.arrayBuffer()).equals(bytes)
  check(label + ': Erich opens it, byte for byte', fetched.status === 200 && same && (fetched.headers.get('content-security-policy') ?? '').includes('sandbox'))
  check(label + ': a stranger cannot', (await fetch(fileUrl(tim, kept.body.id))).status === 404)

  // ---- a picture of oneself ----
  // The smallest PNG there is: one point.
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')
  check(label + ': nobody has a picture before choosing one', !ls.me.picture && (await fetch(pictureUrl(erich, ls.me.id))).status === 404)
  check(label + ': what is not a picture is not taken', (await call(lena, 'POST', '/me/picture', undefined, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).status === 400)
  const big = await call(lena, 'POST', '/me/picture', undefined, Buffer.concat([png, Buffer.alloc(600 * 1024)]))
  check(label + ': nor a picture that is too big', big.status === 413, 'answered ' + big.status)
  ll.clear()
  el.clear()
  check(label + ': Lena chooses a picture', (await call(lena, 'POST', '/me/picture', undefined, png)).status === 204)
  const pictured = await el.until((m) => m.type === 'person' && m.person.id === ls.me.id && m.person.picture > 0)
  check(label + ': Erich is told she has one', pictured.person.picture > 0 && (await call(lena, 'GET', '/state')).body.me.picture === pictured.person.picture)
  const shown = await fetch(pictureUrl(erich, ls.me.id))
  check(label + ': he sees it, byte for byte, as a picture that runs nothing',
    shown.status === 200 && Buffer.from(await shown.arrayBuffer()).equals(png) && shown.headers.get('content-type') === 'image/png' && (shown.headers.get('content-security-policy') ?? '').includes('sandbox'))
  check(label + ': she sees it herself', (await fetch(pictureUrl(lena, ls.me.id))).status === 200)
  check(label + ': a stranger does not', (await fetch(pictureUrl(tim, ls.me.id))).status === 404)

  await call(erich, 'DELETE', `/chats/${chat}/messages/${answer.body.id}`)
  check(label + ': a deleted message goes for both', (await ll.until((m) => m.type === 'removed')).message === answer.body.id)
  const all = (await call(lena, 'GET', `/chats/${chat}/messages`)).body
  check(label + ': the conversation holds what was said, in order', all.length === 2 && all[0].id === first.body.id && all[1].files.length === 1)

  // ---- who is there ----
  ll.clear()
  el.socket.close()
  const away = await ll.until((m) => m.type === 'person' && m.person.id === es.me.id && m.person.online === false)
  check(label + ': when his window closes she sees him offline', Boolean(away))
  const el2 = listen(erich)
  await el2.ready
  check(label + ': and online again when it is back', Boolean(await ll.until((m) => m.type === 'person' && m.person.id === es.me.id && m.person.online === true)))
  await call(erich, 'PATCH', '/me', { name: 'Erik', status: 'Busy' })
  const renamed = await ll.until((m) => m.type === 'person' && m.person.name === 'Erik')
  check(label + ': a new name and status reach her', renamed.person.status === 'Busy' && /^erik#\d{4}$/.test(renamed.person.tag))
  await call(erich, 'PATCH', '/me', { name: 'Erich', status: 'Online' })
  // ---- a bio the people who see him read, and a phone number only he is told ----
  const twoLines = 'Draws frames.' + String.fromCharCode(10) + 'Builds Branchy.'
  const withBio = await call(erich, 'PATCH', '/me', { bio: '  ' + twoLines + '  ', phone: '+00 100 0000000' })
  const bioSeen = await ll.until((m) => m.type === 'person' && m.person.id === es.me.id && m.person.bio === twoLines)
  const hisOwn = (await call(erich, 'GET', '/state')).body
  const herOwn = (await call(lena, 'GET', '/state')).body
  check(label + ': a bio reaches the people who see him', withBio.status < 300 && Boolean(bioSeen) && hisOwn.me.bio === twoLines)
  check(label + ': his phone number is told to him and to nobody else', hisOwn.phone === '+00 100 0000000' && herOwn.phone === '' && !JSON.stringify(herOwn).includes('100 0000000') && !JSON.stringify(bioSeen).includes('100 0000000'))
  check(label + ': a bio of more than 190 characters and a number that is none are refused, and nothing of them is kept', (await call(erich, 'PATCH', '/me', { bio: 'x'.repeat(191) })).status === 400
    && (await call(erich, 'PATCH', '/me', { phone: 'call me' })).status === 400 && (await call(erich, 'PATCH', '/me', { bio: 'kept?', phone: '12' })).status === 400
    && (await call(erich, 'GET', '/state')).body.me.bio === twoLines)
  check(label + ': both can be taken away again', (await call(erich, 'PATCH', '/me', { bio: '', phone: '' })).status < 300 && (await call(erich, 'GET', '/state')).body.phone === '' && (await call(erich, 'GET', '/state')).body.me.bio === '')

  // ---- a circle ----
  check(label + ': a circle only of people he knows', (await call(erich, 'POST', '/circles', { members: [ls.me.id, ts.me.id] })).status === 403)
  await call(tim, 'POST', '/people', { tag: es.me.tag })
  const tl = listen(tim)
  await tl.ready
  const circle = await call(erich, 'POST', '/circles', { members: [ls.me.id, ts.me.id] })
  check(label + ': Erich starts a circle of three', circle.status === 200 && circle.body.kind === 'circle' && circle.body.members.length === 3, JSON.stringify(circle.body))
  await tl.until((m) => m.type === 'state')
  const ts2 = (await call(tim, 'GET', '/state')).body
  check(label + ': Tim is in it and now knows Lena', ts2.chats.some((c) => c.id === circle.body.id) && ts2.people.some((p) => p.name === 'Lena'))
  tl.clear(); ll.clear()
  const round = await call(erich, 'POST', `/chats/${circle.body.id}/messages`, { text: 'Welcome, both.' })
  await Promise.all([tl.until((m) => m.type === 'message' && m.message.id === round.body.id), ll.until((m) => m.type === 'message' && m.message.id === round.body.id)])
  check(label + ': what he writes there reaches both', true)
  ll.clear(); tl.clear()
  await call(lena, 'POST', `/chats/${circle.body.id}/leave`)
  const left = await tl.until((m) => m.type === 'message' && m.message.note === true)
  check(label + ': Lena leaves; the others are told', left.message.text === 'Lena left' && Boolean(await ll.until((m) => m.type === 'gone' && m.chat === circle.body.id)))
  check(label + ': she no longer reads it', (await call(lena, 'GET', `/chats/${circle.body.id}/messages`)).status === 404)
  await call(erich, 'POST', `/chats/${circle.body.id}/members`, { person: ls.me.id })
  check(label + ': he adds her again', (await call(lena, 'GET', '/state')).body.chats.some((c) => c.id === circle.body.id))

  // ---- a conversation taken off the list comes back with the next message ----
  await call(erich, 'POST', `/chats/${chat}/leave`)
  check(label + ': removed, it is off his list', !(await call(erich, 'GET', '/state')).body.chats.some((c) => c.id === chat))
  await call(lena, 'POST', `/chats/${chat}/messages`, { text: 'Still there?' })
  // Two unread: the file she sent earlier, which he never opened, and this one.
  check(label + ': and back when she writes', (await call(erich, 'GET', '/state')).body.chats.some((c) => c.id === chat && c.unread === 2))

  // ---- who may write to her ----
  const n = await call('', 'POST', '/accounts', { name: 'Nora', email: mail('nora'), password: 'something long', device: 'Mac' })
  await call(lena, 'PATCH', '/me', { reach: 'People in my groups' })
  check(label + ': Lena takes messages only from people in her groups', (await call(n.body.token, 'POST', '/people', { tag: ls.me.tag })).status === 403)
  check(label + ': Tim, who is in a circle with her, may', (await call(tim, 'POST', '/people', { tag: ls.me.tag })).status === 200)

  // ---- a group ----
  const groupsOf = async (token) => (await call(token, 'GET', '/state')).body.groups
  const noraId = (await call(n.body.token, 'GET', '/state')).body.me.id
  check(label + ': a group wants a name', (await call(erich, 'POST', '/groups', { name: 'x' })).status === 400)
  check(label + ': a group invites only people he knows', (await call(erich, 'POST', '/groups', { name: 'Film crew', people: [noraId] })).status === 403)
  check(label + ': nobody is invited as owner as a group is made', (await call(erich, 'POST', '/groups', { name: 'Film crew', people: [ls.me.id], role: 'Owner' })).status === 400)
  const viewers = await call(erich, 'POST', '/groups', { name: 'Viewers first', people: [ls.me.id], role: 'Viewer' })
  check(label + ': those invited as a group is made get the role he gave', viewers.status === 200 && viewers.body.invited.length === 1 && viewers.body.invited[0].role === 'Viewer', JSON.stringify(viewers.body.invited))
  await call(erich, 'POST', '/groups/' + viewers.body.id + '/delete', { name: 'Viewers first' })
  const made = await call(erich, 'POST', '/groups', { name: 'Film crew', sign: 'pen', about: 'The short film', people: [ls.me.id] })
  check(label + ': Erich makes a group and is its owner', made.status === 200 && made.body.kind === 'group' && made.body.role === 'Owner' && made.body.members.length === 1
    && made.body.invited.length === 1 && made.body.invited[0].id === ls.me.id && made.body.allow.anthropic === true && made.body.allow.xai === false, JSON.stringify(made.body))
  const group = made.body.id
  const card = await ll.until((m) => m.type === 'message' && m.message.card?.group === group)
  check(label + ': who was asked gets a card where the two talk', card.message.chat === chat && card.message.card.state === 'open' && card.message.card.name === 'Film crew' && card.message.from === es.me.id)
  const erichNow = (await call(erich, 'GET', '/state')).body
  check(label + ': a group is in the list of groups, not of conversations', erichNow.groups.some((g) => g.id === group) && !erichNow.chats.some((c) => c.id === group))
  check(label + ': who was asked is not in it yet', (await call(lena, 'GET', `/chats/${group}/messages`)).status === 404 && (await groupsOf(lena)).length === 0)
  const preview = await call(lena, 'GET', `/groups/${group}/invitation`)
  check(label + ': but sees what it is before joining', preview.status === 200 && preview.body.name === 'Film crew' && preview.body.about === 'The short film' && preview.body.from === 'Erich' && preview.body.people.length === 1, JSON.stringify(preview.body))
  check(label + ': who was not asked sees nothing of it and cannot join', (await call(tim, 'GET', `/groups/${group}/invitation`)).status === 404 && (await call(tim, 'POST', `/groups/${group}/join`)).status === 404)
  check(label + ': an invitation cannot be changed, pinned or reacted to', (await call(erich, 'PATCH', `/chats/${chat}/messages/${card.message.id}`, { text: 'changed' })).status === 400
    && (await call(lena, 'POST', `/chats/${chat}/messages/${card.message.id}/pin`, { pinned: true })).status === 400 && (await call(lena, 'POST', `/chats/${chat}/messages/${card.message.id}/react`, { emoji: '👍' })).status === 400)
  const joined = await call(lena, 'POST', `/groups/${group}/join`)
  check(label + ': she joins as a contributor', joined.status === 200 && joined.body.role === 'Contributor' && joined.body.members.length === 2 && joined.body.invited.length === 0, JSON.stringify(joined.body))
  check(label + ': the card says she joined', Boolean(await el2.until((m) => m.type === 'message' && m.message.id === card.message.id && m.message.card.state === 'joined')))
  check(label + ': and the group is told', Boolean(await el2.until((m) => m.type === 'message' && m.message.chat === group && m.message.note && m.message.text === 'Lena joined')))
  check(label + ': joining twice is not possible', (await call(lena, 'POST', `/groups/${group}/join`)).status === 404)
  const hello = await call(lena, 'POST', `/chats/${group}/messages`, { text: 'Hello group' })
  const heard = await el2.until((m) => m.type === 'group' && m.group.id === group && m.group.unread === 1)
  check(label + ': what is written in a group reaches the others', hello.status === 200 && heard.group.last === 'Hello group' && heard.group.role === 'Owner')
  check(label + ': a contributor does not run the group', (await call(lena, 'PATCH', `/groups/${group}`, { name: 'Mine now' })).status === 403
    && (await call(lena, 'POST', `/groups/${group}/invitations`, { tag: ts.me.tag })).status === 403 && (await call(lena, 'PATCH', `/groups/${group}/members/${es.me.id}`, { role: 'Viewer' })).status === 403
    && (await call(lena, 'DELETE', `/groups/${group}/members/${es.me.id}`)).status === 403)
  check(label + ': the owner invites by tag', (await call(erich, 'POST', `/groups/${group}/invitations`, { tag: ts.me.tag })).status === 204)
  const timCard = await tl.until((m) => m.type === 'message' && m.message.card?.group === group && m.message.card.state === 'open')
  check(label + ': nobody is asked twice', (await call(erich, 'POST', `/groups/${group}/invitations`, { person: ts.me.id })).status === 400)
  check(label + ': the owner takes an invitation back', (await call(erich, 'DELETE', `/groups/${group}/invitations/${ts.me.id}`)).status === 204
    && Boolean(await tl.until((m) => m.type === 'message' && m.message.id === timCard.message.id && m.message.card.state === 'back')) && (await call(tim, 'POST', `/groups/${group}/join`)).status === 404)
  check(label + ': he asks again, this time somebody he knows', (await call(erich, 'POST', `/groups/${group}/invitations`, { person: ts.me.id })).status === 204)
  const timCard2 = await tl.until((m) => m.type === 'message' && m.message.card?.group === group && m.message.card.state === 'open' && m.message.id !== timCard.message.id)
  check(label + ': removing the card takes the invitation back too', (await call(erich, 'DELETE', `/chats/${timCard2.message.chat}/messages/${timCard2.message.id}`)).status === 204
    && (await groupsOf(erich)).find((g) => g.id === group).invited.length === 0 && (await call(tim, 'POST', `/groups/${group}/join`)).status === 404)
  await call(erich, 'POST', `/groups/${group}/invitations`, { person: ts.me.id })
  check(label + ': Tim joins', (await call(tim, 'POST', `/groups/${group}/join`)).status === 200 && (await groupsOf(tim)).length === 1)

  // ---- the tasks of a group ----
  const tasksOf = async (token) => (await call(token, 'GET', `/groups/${group}/tasks`)).body
  const move = (token, id, to) => call(token, 'POST', `/groups/${group}/tasks/${id}/move`, { to })
  check(label + ': a contributor makes no task', (await call(lena, 'POST', `/groups/${group}/tasks`, { title: 'Mine' })).status === 403)
  check(label + ': who is not in the group sees no task of it and makes none', (await call(n.body.token, 'GET', `/groups/${group}/tasks`)).status === 404
    && (await call(n.body.token, 'POST', `/groups/${group}/tasks`, { title: 'Hers' })).status === 404)
  const task = await call(erich, 'POST', `/groups/${group}/tasks`, { title: ' Storyboard ', about: 'Twelve frames.\nOne per scene.', tag: 'Design', people: [ls.me.id, es.me.id] })
  check(label + ': the owner makes a task with Lena on it', task.status === 200 && task.body.title === 'Storyboard' && task.body.about === 'Twelve frames.\nOne per scene.' && task.body.tag === 'Design'
    && task.body.state === 'todo' && task.body.maker === es.me.id && task.body.people.length === 1 && task.body.people[0] === ls.me.id, JSON.stringify(task.body))
  check(label + ': the people of the group are told of it, and the group counts it', Boolean(await ll.until((m) => m.type === 'task' && m.task.id === task.body.id))
    && Boolean(await tl.until((m) => m.type === 'task' && m.task.id === task.body.id)) && (await groupsOf(lena))[0].tasks === 1 && (await tasksOf(tim)).length === 1)
  const plain = await call(erich, 'POST', `/groups/${group}/tasks`, {})
  check(label + ': a task without a title or a tag gets both', plain.status === 200 && plain.body.title === 'Untitled task' && plain.body.tag === 'Build' && plain.body.people.length === 0, JSON.stringify(plain.body))
  check(label + ': a title that is too long, or somebody from outside on it, is refused', (await call(erich, 'POST', `/groups/${group}/tasks`, { title: 'x'.repeat(81) })).status === 400
    && (await call(erich, 'POST', `/groups/${group}/tasks`, { title: 'With Nora', people: [noraId] })).status === 400 && (await tasksOf(erich)).length === 2)
  check(label + ': who is not on a task does not move it', (await move(tim, task.body.id, 'done')).status === 403)
  check(label + ': who is on it pauses it', (await move(lena, task.body.id, 'pause')).status === 204
    && (await el2.until((m) => m.type === 'task' && m.task.id === task.body.id && m.task.state === 'pause')).task.movedBy === ls.me.id)
  check(label + ': a task is moved to paused, done or archived, nowhere else', (await move(lena, task.body.id, 'todo')).status === 400 && (await move(lena, task.body.id, 'flying')).status === 400
    && (await move(lena, task.body.id, 'back')).status === 400)
  check(label + ': and to work only by who has an agent on it', (await move(lena, task.body.id, 'work')).status === 403 && (await move(erich, task.body.id, 'work')).status === 403)
  const paused = (await tasksOf(erich)).find((x) => x.id === task.body.id)
  check(label + ': archived, the group no longer counts it', (await move(lena, task.body.id, 'arch')).status === 204 && (await groupsOf(erich)).find((g) => g.id === group).tasks === 1)
  const cameBack = (await move(erich, task.body.id, 'back')).status === 204 && (await tasksOf(erich)).find((x) => x.id === task.body.id)
  check(label + ': brought back, it stands where it stood', cameBack && cameBack.state === 'pause')
  check(label + ': and says who paused it and when, not who brought it back', cameBack && cameBack.movedBy === ls.me.id && cameBack.movedAt === paused.movedAt, JSON.stringify(cameBack))
  check(label + ': only its maker or who runs the group deletes a task, with its name', (await call(lena, 'POST', `/groups/${group}/tasks/${plain.body.id}/delete`, { name: 'Untitled task' })).status === 403
    && (await call(erich, 'POST', `/groups/${group}/tasks/${plain.body.id}/delete`, { name: 'Untitled' })).status === 400)
  check(label + ': deleted, it is gone for everyone', (await call(erich, 'POST', `/groups/${group}/tasks/${plain.body.id}/delete`, { name: 'Untitled task' })).status === 204
    && Boolean(await ll.until((m) => m.type === 'taskGone' && m.task === plain.body.id)) && (await tasksOf(lena)).length === 1 && (await move(erich, plain.body.id, 'done')).status === 404)
  await call(erich, 'PATCH', `/groups/${group}/members/${ts.me.id}`, { role: 'Manager' })
  const tims = await call(tim, 'POST', `/groups/${group}/tasks`, { title: 'Sound', tag: 'Foley' })
  check(label + ': a manager makes a task, with a tag of his own', tims.status === 200 && tims.body.tag === 'Foley' && tims.body.maker === ts.me.id, JSON.stringify(tims.body))

  // ---- agents on a task: only the outside of each, and only one's own ----
  const agentsAt = (id) => `/groups/${group}/tasks/${id}/agents`
  const put = (token, agent, id = task.body.id) => call(token, 'POST', agentsAt(id), agent)
  const agentsOf = async (token, id = task.body.id) => (await tasksOf(token)).find((x) => x.id === id).agents
  const hers = { id: 'conv-1', model: 'Fable 5.2', maker: 'anthropic', state: 'idle' }
  el2.clear()
  check(label + ': who is on a task puts an agent of her own on it, and the group is told', (await put(lena, hers)).status === 204
    && (await el2.until((m) => m.type === 'task' && m.task.id === task.body.id && m.task.agents.length === 1)).task.agents[0].owner === ls.me.id)
  check(label + ': who is not on it puts none, and neither does somebody from outside', (await put(tim, hers)).status === 403 && (await put(n.body.token, hers)).status === 404 && (await agentsOf(erich)).length === 1)
  check(label + ': an agent has an id, a model, a maker and a state that are some', (await put(lena, { ...hers, id: 'a b' })).status === 400 && (await put(lena, { ...hers, id: 'two', model: ' ' })).status === 400
    && (await put(lena, { ...hers, id: 'two', model: 'x'.repeat(41) })).status === 400 && (await put(lena, { ...hers, id: 'two', maker: 'nobody' })).status === 400
    && (await put(lena, { ...hers, id: 'two', state: 'flying' })).status === 400 && (await put(lena, {})).status === 400)
  check(label + ': a maker the group does not allow has no agent here', (await put(lena, { ...hers, id: 'two', model: 'Grok', maker: 'xai' })).status === 403 && (await agentsOf(erich)).length === 1)
  check(label + ': a model on her own computer needs no allowing', (await put(lena, { id: 'two', model: 'Llama', maker: 'local', state: 'idle' })).status === 204 && (await agentsOf(erich)).length === 2)
  await put(lena, { ...hers, state: 'working', word: 'Reading…', face: 'read', tokens: 1200, seconds: 30 })
  let seen = (await agentsOf(erich)).find((a) => a.id === 'conv-1')
  check(label + ': the group sees where it stands: one word, tokens and time', seen.state === 'working' && seen.word === 'Reading…' && seen.face === 'read' && seen.tokens === 1200 && seen.seconds === 30 && seen.model === 'Fable 5.2' && seen.maker === 'anthropic', JSON.stringify(seen))
  await put(lena, { ...hers, state: 'working', word: 'rm -rf src/app.ts', face: '../x', tokens: -5, seconds: 31 })
  seen = (await agentsOf(erich)).find((a) => a.id === 'conv-1')
  check(label + ': a word that is more than a word is not kept, and nothing counts below nothing', seen.word === '' && seen.face === '' && seen.tokens === 0 && seen.seconds === 31, JSON.stringify(seen))
  await put(lena, { ...hers, state: 'done', word: 'Reading…', face: 'read', tokens: 5000, seconds: 90 })
  seen = (await agentsOf(tim)).find((a) => a.id === 'conv-1')
  check(label + ': an agent that is not working has no word', seen.state === 'done' && seen.word === '' && seen.tokens === 5000)
  check(label + ': who has an agent on a task starts it, and nobody else', (await move(erich, task.body.id, 'work')).status === 403 && (await move(lena, task.body.id, 'work')).status === 204
    && (await tasksOf(erich)).find((x) => x.id === task.body.id).state === 'work')
  check(label + ': the same id on somebody else\'s computer is their own agent', (await put(erich, { ...hers, model: 'Opus 5.5' })).status === 204
    && (await agentsOf(lena)).filter((a) => a.id === 'conv-1').length === 2 && (await agentsOf(lena)).find((a) => a.owner === ls.me.id && a.id === 'conv-1').model === 'Fable 5.2')
  const upToNine = ['a4', 'a5', 'a6', 'a7', 'a8', 'a9']
  let nineTaken = (await put(lena, { ...hers, id: 'three', maker: 'openai', model: 'Sol 6.1' })).status === 204
  for (const one of upToNine) nineTaken = (await put(lena, { ...hers, id: one })).status === 204 && nineTaken
  check(label + ': one person has at most nine agents on a task', nineTaken && (await put(lena, { ...hers, id: 'ten' })).status === 400 && (await agentsOf(erich)).filter((a) => a.owner === ls.me.id).length === 9)
  for (const one of upToNine) await call(lena, 'POST', agentsAt(task.body.id) + '/' + one + '/remove')
  check(label + ': nobody takes off somebody else\'s agent, she takes off her own', (await call(erich, 'POST', agentsAt(task.body.id) + '/three/remove')).status === 404
    && (await call(lena, 'POST', agentsAt(task.body.id) + '/three/remove')).status === 204 && (await agentsOf(erich)).length === 3)
  await move(lena, task.body.id, 'arch')
  check(label + ': an archived task takes no new agent and is not started', (await put(lena, { ...hers, id: 'late' })).status === 400 && (await move(lena, task.body.id, 'work')).status === 400
    && (await put(lena, { ...hers, state: 'stopped' })).status === 204)
  check(label + ': brought back, it is at work again', (await move(lena, task.body.id, 'back')).status === 204 && (await tasksOf(erich)).find((x) => x.id === task.body.id).state === 'work')
  check(label + ': a manager has an agent on the task he made', (await put(tim, { id: 'tims', model: 'Sol 6.1', maker: 'openai', state: 'working', word: 'Thinking…', face: 'think' }, tims.body.id)).status === 204
    && (await agentsOf(erich, tims.body.id)).length === 1)

  // ---- an answer of an agent reaches the group only when its owner shares it ----
  const shareIn = (token, shared, where = group) => call(token, 'POST', `/chats/${where}/messages`, { text: '', files: [], shared })
  const report = { task: task.body.id, model: 'Fable 5.2', text: 'Twelve frames are drawn.\n\nThe last one is open.', key: 'turn-1' }
  const sharedIn = await shareIn(lena, report)
  check(label + ': who is on a task shares an answer of her agent into the group\'s chat', sharedIn.status === 200 && sharedIn.body.text === '' && sharedIn.body.shared.model === 'Fable 5.2' && sharedIn.body.shared.from === 'Storyboard'
    && sharedIn.body.shared.text === report.text && (await el2.until((m) => m.type === 'message' && m.message.id === sharedIn.body.id)).message.shared.task === task.body.id, JSON.stringify(sharedIn.body))
  check(label + ': the chat\'s line says that an answer was shared', (await groupsOf(erich)).find((g) => g.id === group).last === 'A shared answer')
  check(label + ': the same answer goes there once, another one too', (await shareIn(lena, report)).status === 409 && (await shareIn(lena, { ...report, key: 'turn-2' })).status === 200)
  check(label + ': who is not on the task shares nothing from it, and nothing comes from a task that is not there', (await shareIn(tim, report)).status === 403 && (await shareIn(lena, { ...report, task: 'nope' })).status === 404)
  check(label + ': an empty answer, one too long and one without a model are refused', (await shareIn(lena, { ...report, key: 'a', text: '  ' })).status === 400
    && (await shareIn(lena, { ...report, key: 'b', text: 'x'.repeat(20001) })).status === 400 && (await shareIn(lena, { ...report, key: 'c', model: '' })).status === 400)
  check(label + ': an answer is shared in a group, not between two', (await shareIn(lena, report, chat)).status === 400)
  check(label + ': she takes a shared answer out again, and may share it anew', (await call(lena, 'DELETE', `/chats/${group}/messages/${sharedIn.body.id}`)).status === 204 && (await shareIn(lena, report)).status === 200)
  // ---- the chat of a task: for who is on it, and gone with the task ----
  const talk = task.body.id
  check(label + ': before anybody opened it, the chat of a task is not there', (await call(lena, 'GET', `/chats/${talk}/messages`)).status === 404)
  const talkOpened = await call(lena, 'POST', `/groups/${group}/tasks/${talk}/chat`)
  check(label + ': who is on a task opens its chat, who is not does not', talkOpened.status === 200 && talkOpened.body.id === talk && (await call(tim, 'POST', `/groups/${group}/tasks/${talk}/chat`)).status === 403)
  const talkSaid = await call(lena, 'POST', `/chats/${talk}/messages`, { text: 'Frame four is open.', files: [] })
  check(label + ': what is said there reaches the others on the task', talkSaid.status === 200 && (await el2.until((m) => m.type === 'message' && m.message.id === talkSaid.body.id)).message.chat === talk
    && (await call(erich, 'GET', `/chats/${talk}/messages`)).body.some((m) => m.id === talkSaid.body.id), JSON.stringify(talkSaid.body))
  check(label + ': who is not on the task neither reads nor writes there', (await call(tim, 'GET', `/chats/${talk}/messages`)).status === 404
    && (await call(tim, 'POST', `/chats/${talk}/messages`, { text: 'Hello', files: [] })).status === 404)
  check(label + ': it stands in no list of conversations, and is not left like one', !(await call(lena, 'GET', '/state')).body.chats.some((c) => c.id === talk)
    && (await call(lena, 'POST', `/chats/${talk}/leave`)).status === 400)
  check(label + ': an answer is shared into the chat of its own task, not of another one', (await shareIn(lena, { ...report, key: 'turn-9' }, talk)).status === 200
    && (await shareIn(lena, { ...report, key: 'turn-9' }, talk)).status === 409 && (await shareIn(lena, { ...report, task: tims.body.id, key: 'turn-10' }, talk)).status === 400)
  const brief = await call(erich, 'POST', `/groups/${group}/tasks`, { title: 'Short lived', about: '', tag: '', people: [] })
  await call(erich, 'POST', `/groups/${group}/tasks/${brief.body.id}/chat`)
  const briefSaid = await call(erich, 'POST', `/chats/${brief.body.id}/messages`, { text: 'Only here.', files: [] })
  check(label + ': a deleted task takes its chat with it', briefSaid.status === 200 && (await call(erich, 'POST', `/groups/${group}/tasks/${brief.body.id}/delete`, { name: 'Short lived' })).status === 204
    && (await call(erich, 'GET', `/chats/${brief.body.id}/messages`)).status === 404)
  await call(erich, 'PATCH', `/groups/${group}/members/${ts.me.id}`, { role: 'Contributor' })
  check(label + ': the owner makes Lena an admin', (await call(erich, 'PATCH', `/groups/${group}/members/${ls.me.id}`, { role: 'Admin' })).status === 204 && (await groupsOf(lena))[0].role === 'Admin')
  check(label + ': nobody is made an owner, and the owner stays one', (await call(erich, 'PATCH', `/groups/${group}/members/${ls.me.id}`, { role: 'Owner' })).status === 400
    && (await call(lena, 'PATCH', `/groups/${group}/members/${es.me.id}`, { role: 'Admin' })).status === 403 && (await call(lena, 'DELETE', `/groups/${group}/members/${es.me.id}`)).status === 403)
  const setUpBefore = (await groupsOf(erich)).find((g) => g.id === group)
  check(label + ': an admin sets the group up', (await call(lena, 'PATCH', `/groups/${group}`, { name: 'Film crew two', sign: 'chart', about: 'Now with a cut', allow: { xai: true, anthropic: false }, skills: true })).status === 204)
  check(label + ': skills are used in a group’s tasks until who runs it says no', setUpBefore.skillsUse === true && (await call(lena, 'PATCH', `/groups/${group}`, { skillsUse: false })).status === 204 && (await groupsOf(erich)).find((g) => g.id === group).skillsUse === false && (await groupsOf(erich)).find((g) => g.id === group).skills === true
    && (await call(lena, 'PATCH', `/groups/${group}`, { skillsUse: true })).status === 204 && (await groupsOf(erich)).find((g) => g.id === group).skillsUse === true)
  const setUp = (await groupsOf(erich)).find((g) => g.id === group)
  check(label + ': and everyone sees it', setUp.name === 'Film crew two' && setUp.sign === 'chart' && setUp.about === 'Now with a cut' && setUp.allow.xai === true && setUp.allow.anthropic === false && setUp.allow.openai === true && setUp.skills === true, JSON.stringify(setUp))
  const stillOn = await agentsOf(erich)
  check(label + ': a maker that is no longer allowed has no agent on a task any more', stillOn.length === 1 && stillOn[0].maker === 'local' && (await put(lena, hers)).status === 403, JSON.stringify(stillOn))
  check(label + ': a sign that is none is refused, and nothing of it is kept', (await call(lena, 'PATCH', `/groups/${group}`, { name: 'Other name', sign: 'zzz' })).status === 400 && (await groupsOf(erich)).find((g) => g.id === group).name === 'Film crew two')

  // ---- a group's own picture ----
  const groupPicture = (token, id = group) => fetch(groupPictureUrl(token, id))
  check(label + ': a group has no picture before one is chosen, and is not shown by one', !setUp.picture && (await groupPicture(erich)).status === 404
    && (await call(lena, 'PATCH', `/groups/${group}`, { sign: 'pic' })).status === 400 && (await groupsOf(erich)).find((g) => g.id === group).sign === 'chart')
  check(label + ': who does not run the group gives it no picture', (await call(tim, 'POST', `/groups/${group}/picture`, undefined, png)).status === 403
    && (await call(n.body.token, 'POST', `/groups/${group}/picture`, undefined, png)).status === 404)
  check(label + ': what is not a picture is not taken for a group either', (await call(lena, 'POST', `/groups/${group}/picture`, undefined, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))).status === 400
    && (await call(lena, 'POST', `/groups/${group}/picture`, undefined, Buffer.concat([png, Buffer.alloc(600 * 1024)]))).status === 413)
  el2.clear()
  check(label + ': an admin gives the group a picture', (await call(lena, 'POST', `/groups/${group}/picture`, undefined, png)).status === 204)
  const toldOfIt = Boolean(await el2.until((m) => m.type === 'state'))
  const pictured2 = (await groupsOf(erich)).find((g) => g.id === group)
  check(label + ': and everyone is told, and sees the group by it', toldOfIt && pictured2.sign === 'pic' && pictured2.picture > 0 && (await groupsOf(tim)).find((g) => g.id === group).picture === pictured2.picture)
  const groupShown = await groupPicture(tim)
  check(label + ': a member sees it, byte for byte, as a picture that runs nothing',
    groupShown.status === 200 && Buffer.from(await groupShown.arrayBuffer()).equals(png) && groupShown.headers.get('content-type') === 'image/png' && (groupShown.headers.get('content-security-policy') ?? '').includes('sandbox'))
  check(label + ': who is not in the group does not', (await groupPicture(n.body.token)).status === 404 && (await fetch(groupPictureUrl('', group))).status === 401)
  check(label + ': a sign can be chosen again, and the picture after it', (await call(lena, 'PATCH', `/groups/${group}`, { sign: 'chart' })).status === 204 && (await groupsOf(erich)).find((g) => g.id === group).sign === 'chart'
    && (await call(lena, 'PATCH', `/groups/${group}`, { sign: 'pic' })).status === 204 && (await groupsOf(erich)).find((g) => g.id === group).sign === 'pic')
  await call(lena, 'PATCH', `/groups/${group}`, { sign: 'chart' })

  await call(erich, 'PATCH', `/groups/${group}/members/${ts.me.id}`, { role: 'Viewer' })
  check(label + ': a viewer reads but does not write', (await call(tim, 'GET', `/chats/${group}/messages`)).status === 200 && (await call(tim, 'POST', `/chats/${group}/messages`, { text: 'may I?' })).status === 403
    && (await call(tim, 'POST', `/chats/${group}/messages/${hello.body.id}/react`, { emoji: '👍' })).status === 403 && (await call(tim, 'POST', `/chats/${group}/messages/${hello.body.id}/pin`, { pinned: true })).status === 403)
  check(label + ': a viewer sees the tasks and moves or deletes none, not even his own', (await tasksOf(tim)).length === 2 && (await move(tim, tims.body.id, 'done')).status === 403
    && (await call(tim, 'POST', `/groups/${group}/tasks/${tims.body.id}/delete`, { name: 'Sound' })).status === 403)
  check(label + ': and a viewer is put on no task', (await call(erich, 'POST', `/groups/${group}/tasks`, { title: 'With Tim', people: [ts.me.id] })).status === 400)
  check(label + ': a viewer has no agent on a task, not even on his own', (await agentsOf(erich, tims.body.id)).length === 0
    && (await put(tim, { id: 'tims', model: 'Sol 6.1', maker: 'openai', state: 'idle' }, tims.body.id)).status === 403)
  check(label + ': an admin moves a task she is not on', (await move(lena, tims.body.id, 'done')).status === 204 && (await tasksOf(tim)).find((x) => x.id === tims.body.id).state === 'done')
  check(label + ': he keeps a group at the top of his own list', (await call(erich, 'POST', `/groups/${group}/pin`, { pinned: true })).status === 204
    && (await groupsOf(erich)).find((g) => g.id === group).pinned === true && (await groupsOf(lena))[0].pinned === false)
  check(label + ': the owner does not leave a group', (await call(erich, 'POST', `/chats/${group}/leave`)).status === 400)
  tl.clear(); el2.clear()
  check(label + ': an admin takes somebody out', (await call(lena, 'DELETE', `/groups/${group}/members/${ts.me.id}`)).status === 204
    && Boolean(await el2.until((m) => m.type === 'message' && m.message.chat === group && m.message.text === 'Tim was taken out'))
    && (await groupsOf(tim)).length === 0 && (await call(tim, 'GET', `/chats/${group}/messages`)).status === 404)
  check(label + ': what he made stays, and he reads it no more', (await tasksOf(erich)).some((x) => x.id === tims.body.id && x.maker === ts.me.id) && (await call(tim, 'GET', `/groups/${group}/tasks`)).status === 404)
  check(label + ': only the owner deletes a group, with its name', (await call(lena, 'POST', `/groups/${group}/delete`, { name: 'Film crew two' })).status === 403
    && (await call(erich, 'POST', `/groups/${group}/delete`, { name: 'Film crew' })).status === 400)
  const short = await call(erich, 'POST', '/groups', { name: 'Short lived', people: [ts.me.id] })
  const shortCard = await tl.until((m) => m.type === 'message' && m.message.card?.group === short.body.id)
  await call(erich, 'POST', `/groups/${short.body.id}/tasks`, { title: 'Goes with it' })
  await call(erich, 'POST', `/groups/${short.body.id}/picture`, undefined, png)
  const askedIn = await call(tim, 'GET', `/groups/${short.body.id}/invitation`)
  check(label + ': who was asked in sees the picture of the group before joining', askedIn.body.sign === 'pic' && askedIn.body.picture > 0 && (await groupPicture(tim, short.body.id)).status === 200
    && (await groupPicture(lena, short.body.id)).status === 404)
  // Where the hub runs on this computer its folder can be looked into: the picture is a file named after the group.
  const pictureKept = () => readdirSync(data, { recursive: true }).some((f) => String(f).endsWith('group-' + short.body.id))
  const wasKept = pictureKept()
  check(label + ': a deleted group is gone, and an open invitation says so', (await call(erich, 'POST', `/groups/${short.body.id}/delete`, { name: 'Short lived' })).status === 204
    && Boolean(await tl.until((m) => m.type === 'message' && m.message.id === shortCard.message.id && m.message.card.state === 'gone'))
    && !(await groupsOf(erich)).some((g) => g.id === short.body.id) && (await call(tim, 'POST', `/groups/${short.body.id}/join`)).status === 404)
  check(label + ': and its tasks are read no more', (await call(erich, 'GET', `/groups/${short.body.id}/tasks`)).status === 404)
  check(label + ': and its picture is gone with it', (label === 'elsewhere' || wasKept) && !pictureKept() && (await groupPicture(erich, short.body.id)).status === 404)
  check(label + ': Lena leaves the group', (await call(lena, 'POST', `/chats/${group}/leave`)).status === 204 && (await groupsOf(lena)).length === 0
    && (await groupsOf(erich)).find((g) => g.id === group).members.length === 1)
  check(label + ': who left is on no task any more, and neither are her agents', (await tasksOf(erich)).find((x) => x.id === task.body.id).people.length === 0 && (await agentsOf(erich)).length === 0)
  // Nora's own group, with Tim in it: it is looked at again when her account is deleted.
  const noras = await call(n.body.token, 'POST', '/groups', { name: 'Nora and Tim' })
  await call(n.body.token, 'POST', `/groups/${noras.body.id}/invitations`, { tag: ts.me.tag })
  check(label + ': somebody new makes a group and asks a stranger by tag', noras.status === 200 && (await call(tim, 'POST', `/groups/${noras.body.id}/join`)).status === 200)

  // ---- a role on an invitation, and a group's code to join ----
  const isCode = (c) => /^[A-HJKMNP-Z2-9]{8}$/.test(c || '')
  const coded = await call(erich, 'POST', '/groups', { name: 'With a code' })
  const itsCode = coded.body.code
  check(label + ': who runs a group is told its code', isCode(itsCode), String(itsCode))
  check(label + ': an invitation takes a role, but not that of the owner and not a made-up one', (await call(erich, 'POST', `/groups/${coded.body.id}/invitations`, { person: ls.me.id, role: 'Owner' })).status === 400
    && (await call(erich, 'POST', `/groups/${coded.body.id}/invitations`, { person: ls.me.id, role: 'King' })).status === 400
    && (await call(erich, 'POST', `/groups/${coded.body.id}/invitations`, { person: ls.me.id, role: 'Manager' })).status === 204)
  const asInvited = (await groupsOf(erich)).find((g) => g.id === coded.body.id).invited
  check(label + ': the invitation says the role, to both', asInvited.length === 1 && asInvited[0].role === 'Manager' && (await call(lena, 'GET', `/groups/${coded.body.id}/invitation`)).body.role === 'Manager', JSON.stringify(asInvited))
  const asManager = await call(lena, 'POST', `/groups/${coded.body.id}/join`)
  check(label + ': who joins has the role of the invitation, and is not told the code', asManager.status === 200 && asManager.body.role === 'Manager' && asManager.body.code === '', JSON.stringify([asManager.body.role, asManager.body.code]))
  check(label + ': a wrong code opens nothing, and neither does none', (await call(tim, 'POST', '/groups/join', { code: 'AAAA-AAAA' })).status === 404 && (await call(tim, 'POST', '/groups/join', {})).status === 404)
  const byCode = await call(tim, 'POST', '/groups/join', { code: itsCode.slice(0, 4).toLowerCase() + '-' + itsCode.slice(4) })
  check(label + ': the code lets somebody in as a viewer, typed small and with a stroke too', byCode.status === 200 && byCode.body.id === coded.body.id && byCode.body.role === 'Viewer' && byCode.body.code === '', JSON.stringify([byCode.status, byCode.body.role]))
  check(label + ': who came by the code only looks', (await call(tim, 'POST', `/chats/${coded.body.id}/messages`, { text: 'hello' })).status === 403)
  check(label + ': nobody joins twice by the code', (await call(tim, 'POST', '/groups/join', { code: itsCode })).status === 400)
  await call(erich, 'DELETE', `/groups/${coded.body.id}/members/${ts.me.id}`)
  const newCode = (await groupsOf(erich)).find((g) => g.id === coded.body.id).code
  check(label + ': after somebody was taken out the group has a new code, and the old one lets nobody in', isCode(newCode) && newCode !== itsCode && (await call(tim, 'POST', '/groups/join', { code: itsCode })).status === 404, String(newCode !== itsCode))
  await call(erich, 'POST', `/groups/${coded.body.id}/delete`, { name: 'With a code' })

  // ---- the second step ----
  check(label + ': setting the second step up wants the password', (await call(erich, 'POST', '/me/two-step/start', { password: 'nope nope' })).status === 403 && (await call(erich, 'POST', '/me/two-step/start', {})).status === 403)
  const two = await call(erich, 'POST', '/me/two-step/start', { password: 'correct horse' })
  check(label + ': the second step gives a secret for the app', /^[A-Z2-7]{32}$/.test(two.body.secret) && two.body.uri.startsWith('otpauth://totp/Branchy:'), JSON.stringify(two.body))
  check(label + ': wrong digits do not turn it on', (await call(erich, 'POST', '/me/two-step/on', { code: '000000' })).status === 400)
  check(label + ': the right digits do', (await call(erich, 'POST', '/me/two-step/on', { code: digits(two.body.secret) })).status === 204 && (await call(erich, 'GET', '/state')).body.twoStep === true)
  const noCode = await call('', 'POST', '/sessions', { email: mail('erich'), password: 'correct horse', code: '' })
  check(label + ': now the password alone is not enough', noCode.status === 401 && noCode.body.needsCode === true)
  const badCode = await call('', 'POST', '/sessions', { email: mail('erich'), password: 'correct horse', code: '123456' })
  check(label + ': nor with wrong digits', badCode.status === 401 && badCode.body.needsCode === true)
  const code = digits(two.body.secret)
  const second = await call('', 'POST', '/sessions', { email: mail('erich'), password: 'correct horse', code, device: 'Linux' })
  check(label + ': with the digits he is in, on a second computer', second.status === 200 && (await call(erich, 'GET', '/state')).body.sessions.length === 2)
  const replay = await call('', 'POST', '/sessions', { email: mail('erich'), password: 'correct horse', code, device: 'Linux' })
  check(label + ': the same digits are not taken a second time', replay.status === 401 && replay.body.needsCode === true && /used already/.test(replay.body.error), JSON.stringify(replay.body))

  // ---- signing a computer out from another ----
  const other = listen(second.body.token)
  await other.ready
  const sessions = (await call(erich, 'GET', '/state')).body.sessions
  await call(erich, 'DELETE', '/sessions/' + sessions.find((s) => !s.current).id)
  check(label + ': he signs the other computer out; it is told', Boolean(await other.until((m) => m.type === 'signedOut')))
  check(label + ': and its secret is worth nothing', (await call(second.body.token, 'GET', '/state')).status === 401)
  check(label + ': turning the second step off wants the password', (await call(erich, 'POST', '/me/two-step/off', { password: 'nope nope' })).status === 403 && (await call(erich, 'POST', '/me/two-step/off', { password: 'correct horse' })).status === 204)

  const third = await call('', 'POST', '/sessions', { email: mail('erich'), password: 'correct horse' })
  await call(erich, 'POST', '/me/password', { current: 'correct horse', next: 'a new long one' })
  check(label + ': a new password ends his other sign-ins', (await call(third.body.token, 'GET', '/state')).status === 401 && (await call(erich, 'GET', '/state')).status === 200)
  check(label + ': and is the one that works', (await call('', 'POST', '/sessions', { email: mail('erich'), password: 'a new long one' })).status === 200)

  // ---- trying passwords ----
  // Sent in one moment, wrong tries are counted like tries one after another: eight are looked at, the rest wait.
  const atOnce = await Promise.all(Array.from({ length: 12 }, (_, i) => call('', 'POST', '/sessions', { email: mail('tim'), password: 'all at once ' + i })))
  check(label + ': wrong tries sent in one moment do not get past the limit', atOnce.filter((r) => r.status === 401).length <= 8 && atOnce.filter((r) => r.status === 429).length >= 4, atOnce.map((r) => r.status).join(' '))
  let last = 0
  for (let i = 0; i < 9; i += 1) last = (await call('', 'POST', '/sessions', { email: mail('tim'), password: 'guess number ' + i })).status
  check(label + ': after many wrong tries the hub makes them wait', last === 429)
  check(label + ': even with the right password', (await call('', 'POST', '/sessions', { email: mail('tim'), password: 'another one 1' })).status === 429)

  // ---- what keeps a stranger from wearing the hub down, or from finding things out ----
  check(label + ': an e-mail no account can have is refused at once', (await call('', 'POST', '/sessions', { email: 'x'.repeat(300) + '@example.test', password: 'whatever 12' })).status === 401)
  check(label + ': making an account does not tell whether an e-mail has one', (await call('', 'POST', '/accounts', { name: 'Erich', email: mail('erich'), password: 'short' })).status === 400)
  check(label + ': a name with a letter nobody can see is refused', (await call('', 'POST', '/accounts', { name: 'Eri​ch', email: mail('unseen'), password: 'long enough 1' })).status === 400)
  check(label + ': the secret in an address opens a file or the stream, nothing else', (await fetch(fileUrl(lena, kept.body.id).replace(/\/files\/[^?]+/, '/state'))).status === 401 && (await fetch(fileUrl(lena, kept.body.id))).status === 200)

  const large = Buffer.alloc(1_000_000, 'x')
  const going = await call(lena, 'POST', '/files?name=' + encodeURIComponent('to be removed.bin'), undefined, large)
  const carrying = await call(lena, 'POST', `/chats/${chat}/messages`, { text: 'one more', files: [going.body.id] })
  const there = (await fetch(fileUrl(erich, going.body.id))).status
  await call(lena, 'DELETE', `/chats/${chat}/messages/${carrying.body.id}`)
  check(label + ': a file larger than a message is taken', going.status === 200 && going.body.size === large.length && there === 200, JSON.stringify(going.body))
  check(label + ': a removed message takes its file along', (await fetch(fileUrl(erich, going.body.id))).status === 404 && (await fetch(fileUrl(lena, going.body.id))).status === 404)
  check(label + ': the file of a message that stays, stays', (await fetch(fileUrl(erich, kept.body.id))).status === 200)

  let reacted = 0
  for (let i = 0; i < 20; i += 1) reacted = (await call(lena, 'POST', `/chats/${chat}/messages/${first.body.id}/react`, { emoji: 'r' + i })).status
  const tooMany = await call(lena, 'POST', `/chats/${chat}/messages/${first.body.id}/react`, { emoji: 'r20' })
  check(label + ': a message takes twenty different reactions, not more', reacted < 300 && tooMany.status === 400, reacted + ' ' + tooMany.status)

  let asked = 0
  for (let i = 0; i < 8; i += 1) asked = (await call(tim, 'POST', '/me/password', { current: 'guess ' + i, next: 'something new 1' })).status
  const ninth = await call(tim, 'POST', '/me/password', { current: 'another one 1', next: 'something new 1' })
  check(label + ': a sign-in in other hands cannot guess the password without end', asked === 403 && ninth.status === 429, asked + ' ' + ninth.status)

  // ---- an account deleted ----
  check(label + ': deleting wants the password', (await call(n.body.token, 'POST', '/me/delete', { password: 'wrong wrong' })).status === 403)
  await call(n.body.token, 'POST', '/me/delete', { password: 'something long' })
  check(label + ': a deleted account is gone', (await call(n.body.token, 'GET', '/state')).status === 401 && (await call('', 'POST', '/sessions', { email: mail('nora'), password: 'something long' })).status === 401)

  const inherited = (await groupsOf(tim)).find((g) => g.id === noras.body.id)
  check(label + ': a group whose owner deleted their account passes to who is left', Boolean(inherited) && inherited.role === 'Owner' && inherited.members.length === 1, JSON.stringify(inherited))

  for (const l2 of [ll, el2, tl, other]) l2.socket.close()
  return { erich, lena, chat, firstId: first.body.id }
}

/**
 * A call between two people, on one hub: who may call whom, the ring on every screen of the one
 * who is called, the one screen that answers, signals that reach that screen only, the ways a call
 * ends. `quick` says the hub was started with short times (RING and GRACE below), so what a clock
 * decides can be waited for; a hub that runs elsewhere keeps its 45 and 10 seconds, and those
 * cases are left out there.
 */
const RING = 2500
const GRACE = 800
const CALL_TIMES = { BRANCHY_CALL_RING_MS: String(RING), BRANCHY_CALL_GRACE_MS: String(GRACE) }
async function calling(label, hub, quick) {
  const { call, listen } = hub
  const mail = (n) => `${n}.calls.${label.replace(/\W/g, '')}@example.test`
  const made = await Promise.all([['Ana', 'a long enough one'], ['Ben', 'another long one'], ['Cy', 'a third long one']].map(([name, password]) => call('', 'POST', '/accounts', { name, email: mail(name.toLowerCase()), password, device: 'Windows' })))
  const [ana, initialBen, cy] = made.map((m) => m.body?.token)
  let ben = initialBen
  const idOf = async (token) => (await call(token, 'GET', '/state')).body.me
  const [anaMe, benMe, cyMe] = [await idOf(ana), await idOf(ben), await idOf(cy)]
  const ab = (await call(ana, 'POST', '/people', { tag: benMe.tag })).body.id
  const ac = (await call(ana, 'POST', '/people', { tag: cyMe.tag })).body.id
  await call(ben, 'POST', '/people', { tag: cyMe.tag })
  const circle = (await call(ana, 'POST', '/circles', { members: [benMe.id, cyMe.id] })).body.id
  const stateOf = async (token) => (await call(token, 'GET', '/state')).body
  const start = (token, chat, screen) => call(token, 'POST', '/calls', { chat, screen })
  const ended = (ears, id, ms) => ears.until((m) => m.type === 'callEnded' && m.call === id, ms).catch(() => null)
  const told = (ears, id, state) => ears.until((m) => m.type === 'call' && m.call.id === id && m.call.state === state).catch(() => null)
  /** Whether a screen was told something, after a moment in which it would have arrived. */
  const heard = async (ears, test) => { await sleep(350); return ears.seen.some(test) }
  const open = async (token, screen) => { const ears = listen(token, screen); await ears.ready; return ears }

  let a1 = await open(ana, 'ana-screen-0001')
  let b1 = await open(ben, 'ben-screen-0001')
  const b2 = await open(ben, 'ben-screen-0002')
  await sleep(200)

  // ---- who may call whom ----
  check(label + ': a call wants a sign-in', (await start('', ab, 'ana-screen-0001')).status === 401)
  check(label + ': nobody calls into a conversation that is not theirs', (await start(cy, ab, 'cy-screen-00001')).status === 404)
  const inCircle = await start(ana, circle, 'ana-screen-0001')
  check(label + ': a circle cannot be called', inCircle.status === 400 && inCircle.body.error === 'A call is between two people', JSON.stringify(inCircle.body))
  check(label + ': a window without a name cannot call', (await start(ana, ab, '')).status === 400 && (await start(ana, ab, 'a b')).status === 400)
  check(label + ': nor one that is not connected', (await start(ana, ab, 'ana-screen-9999')).status === 409)
  const toNobody = await start(ana, ac, 'ana-screen-0001')
  check(label + ': somebody with no screen connected is offline, and it says so', toNobody.status === 409 && toNobody.body.error === 'Cy is offline.', JSON.stringify(toNobody.body))
  const c1 = await open(cy, 'cy-screen-00001')
  await call(cy, 'PATCH', '/me', { status: 'Offline' })
  const toHidden = await start(ana, ac, 'ana-screen-0001')
  check(label + ': somebody who shows as offline is not rung', toHidden.status === 409 && toHidden.body.error === 'Cy is offline.' && !(await heard(c1, (m) => m.type === 'call')), JSON.stringify(toHidden.body))
  await call(cy, 'PATCH', '/me', { status: 'Online' })

  // ---- it rings, on every screen of the one who is called ----
  const rung = await start(ana, ab, 'ana-screen-0001')
  const id = rung.body?.id
  check(label + ': Ana calls Ben', rung.status === 200 && rung.body.state === 'ringing' && rung.body.from === anaMe.id && rung.body.to === benMe.id && rung.body.chat === ab && rung.body.screen === 'ana-screen-0001' && rung.body.since === 0, JSON.stringify(rung.body))
  const [ring1, ring2] = await Promise.all([told(b1, id, 'ringing'), told(b2, id, 'ringing')])
  check(label + ': it rings on both of his screens', Boolean(ring1) && Boolean(ring2) && ring1.call.from === anaMe.id && ring1.call.screen === '', JSON.stringify(ring1))
  check(label + ': a screen that comes later learns that it rings', (await stateOf(ben)).call?.id === id && (await stateOf(ben)).call.state === 'ringing')
  check(label + ': while it rings nobody is "in a call" yet', (await stateOf(cy)).people.every((p) => p.inCall === false))
  check(label + ': somebody who is being called is busy', (await start(cy, (await call(cy, 'POST', '/people', { tag: benMe.tag })).body.id, 'cy-screen-00001')).body?.error === 'Ben is in a call.')
  check(label + ': so is somebody who calls', (await start(cy, ac, 'cy-screen-00001')).body?.error === 'Ana is in a call.')
  check(label + ': whoever is in a call cannot start another', (await start(ana, ac, 'ana-screen-0001')).body?.error === 'You are in a call.')
  const early = await call(ana, 'POST', `/calls/${id}/signal`, { screen: 'ana-screen-0001', data: { description: { type: 'offer', sdp: 'too early' } } })
  check(label + ': no signal passes before it was answered', early.status === 409)

  // ---- one screen answers ----
  check(label + ': the one who calls cannot answer it', (await call(ana, 'POST', `/calls/${id}/answer`, { screen: 'ana-screen-0001' })).status === 404)
  check(label + ': nor can a third person', (await call(cy, 'POST', `/calls/${id}/answer`, { screen: 'cy-screen-00001' })).status === 404)
  c1.clear()
  const taken = await call(ben, 'POST', `/calls/${id}/answer`, { screen: 'ben-screen-0001' })
  check(label + ': Ben answers on one screen', taken.status === 200 && taken.body.state === 'on' && taken.body.screen === 'ben-screen-0001' && taken.body.since > 0, JSON.stringify(taken.body))
  const [on2, onA] = await Promise.all([told(b2, id, 'on'), told(a1, id, 'on')])
  check(label + ': his other screen learns which one took it, and stops ringing', Boolean(on2) && on2.call.screen === 'ben-screen-0001')
  check(label + ': Ana learns that it is on, with her own screen in it and not his', Boolean(onA) && onA.call.screen === 'ana-screen-0001')
  check(label + ': it cannot be answered twice', (await call(ben, 'POST', `/calls/${id}/answer`, { screen: 'ben-screen-0002' })).status === 409)
  const seenBusy = await c1.until((m) => m.type === 'person' && m.person.id === benMe.id && m.person.inCall === true).catch(() => null)
  check(label + ': everyone who sees them learns "in a call"', Boolean(seenBusy) && (await stateOf(cy)).people.filter((p) => p.inCall).length === 2, JSON.stringify((await stateOf(cy)).people))

  // ---- signals: to the one screen of the other, and nowhere else ----
  const marker = 'sdp-marker-' + label.replace(/\W/g, '') + '-7f3a91'
  const signal = (token, screen, data) => call(token, 'POST', `/calls/${id}/signal`, { screen, data })
  for (const ears of [a1, b1, b2, c1]) ears.clear()
  const offered = await signal(ana, 'ana-screen-0001', { description: { type: 'offer', sdp: marker } })
  const got = await b1.until((m) => m.type === 'callSignal' && m.call === id).catch(() => null)
  check(label + ': a signal of Ana reaches the screen of Ben that answered', offered.status === 204 && Boolean(got) && got.screen === 'ben-screen-0001' && got.data.description.sdp === marker, JSON.stringify(got))
  const isSignal = (m) => m.type === 'callSignal'
  check(label + ': and not his other screen, not her own, not a third person', !(await heard(b2, isSignal)) && !a1.seen.some(isSignal) && !c1.seen.some(isSignal))
  await signal(ben, 'ben-screen-0001', { candidate: { candidate: 'candidate:1 1 udp 1 192.0.2.1 9 typ host', sdpMid: '0' } })
  check(label + ': a signal of Ben reaches Ana', Boolean(await a1.until((m) => m.type === 'callSignal' && m.data.candidate?.sdpMid === '0').catch(() => null)))
  check(label + ': a screen that is not in the call cannot signal', (await signal(ben, 'ben-screen-0002', { description: { type: 'answer', sdp: 'x' } })).status === 403)
  check(label + ': nor can somebody who is not in it', (await signal(cy, 'cy-screen-00001', { description: { type: 'answer', sdp: 'x' } })).status === 404)
  check(label + ': a signal is an object', (await signal(ana, 'ana-screen-0001', 'words')).status === 400)
  check(label + ': and has up to 64 KB', (await signal(ana, 'ana-screen-0001', { description: { type: 'offer', sdp: 'x'.repeat(66 * 1024) } })).status === 413 && (await signal(ana, 'ana-screen-0001', { description: { type: 'offer', sdp: 'x'.repeat(60 * 1024) } })).status === 204)
  let slowed = 0
  for (let batch = 0; batch < 5; batch += 1) {
    const answers = await Promise.all(Array.from({ length: 34 }, (_, i) => signal(ana, 'ana-screen-0001', { candidate: { candidate: 'c' + batch + '-' + i } })))
    slowed += answers.filter((answer) => answer.status === 429).length
  }
  check(label + ': signals are counted: a flood is refused', slowed > 0 && slowed < 40, String(slowed))

  // ---- either ends it ----
  for (const ears of [a1, b1, b2, c1]) ears.clear()
  check(label + ': a third person cannot end it', (await call(cy, 'POST', `/calls/${id}/end`)).status === 404)
  const over = await call(ben, 'POST', `/calls/${id}/end`)
  const [endA, endB2] = await Promise.all([ended(a1, id), ended(b2, id)])
  check(label + ': Ben ends it and both are told', over.status === 204 && Boolean(endA) && Boolean(endB2) && endA.why === 'ended' && endA.by === benMe.id && endA.chat === ab, JSON.stringify(endA))
  check(label + ': they are free again for who sees them', Boolean(await c1.until((m) => m.type === 'person' && m.person.id === anaMe.id && m.person.inCall === false).catch(() => null)) && (await stateOf(cy)).people.every((p) => !p.inCall))
  check(label + ': a call that is over is gone', (await stateOf(ana)).call === null && (await call(ana, 'POST', `/calls/${id}/end`)).status === 404 && (await signal(ana, 'ana-screen-0001', { candidate: {} })).status === 404)

  // ---- saying no, and giving up ----
  const second = (await start(ana, ab, 'ana-screen-0001')).body.id
  await told(b2, second, 'ringing')
  check(label + ': the one who calls cannot decline it', (await call(ana, 'POST', `/calls/${second}/decline`)).status === 404)
  const no = await call(ben, 'POST', `/calls/${second}/decline`)
  const [noA, noB1, noB2] = await Promise.all([ended(a1, second), ended(b1, second), ended(b2, second)])
  check(label + ': Ben declines: Ana is told, and it stops on both of his screens', no.status === 204 && noA?.why === 'declined' && noA.by === benMe.id && Boolean(noB1) && Boolean(noB2), JSON.stringify(noA))
  const third = (await start(ana, ab, 'ana-screen-0001')).body.id
  await told(b1, third, 'ringing')
  await call(ana, 'POST', `/calls/${third}/end`)
  const gaveUp = await ended(b1, third)
  check(label + ': Ana gives up while it rings: it stops ringing', gaveUp?.why === 'ended' && gaveUp.by === anaMe.id, JSON.stringify(gaveUp))
  const fourth = (await start(ana, ab, 'ana-screen-0001')).body.id
  await told(b1, fourth, 'ringing')
  await call(ben, 'POST', `/calls/${fourth}/end`)
  check(label + ': ending a call that rings for him is declining it', (await ended(a1, fourth))?.why === 'declined')
  const fifth = (await start(ben, ab, 'ben-screen-0002')).body.id
  await call(ana, 'POST', `/calls/${fifth}/answer`, { screen: 'ana-screen-0001' })
  await call(ana, 'POST', `/calls/${fifth}/end`, { why: 'failed' })
  check(label + ': a call whose two computers did not find each other ends saying so', (await ended(b2, fifth))?.why === 'failed')
  const sixth = (await start(ben, ab, 'ben-screen-0002')).body.id
  await call(ana, 'POST', `/calls/${sixth}/answer`, { screen: 'ana-screen-0001' })
  await call(ana, 'POST', `/calls/${sixth}/end`, { why: 'because I say so' })
  check(label + ': any other reason is an ordinary end', (await ended(b2, sixth))?.why === 'ended')

  if (quick) {
    // ---- nobody answers ----
    const began = Date.now()
    const lonely = (await start(ben, ab, 'ben-screen-0001')).body.id
    const unanswered = await ended(b1, lonely, RING + 4000)
    const took = Date.now() - began
    check(label + ': a call nobody answers ends by itself when it rang long enough', unanswered?.why === 'unanswered' && unanswered.by === '' && took >= RING - 100 && took < RING + 3000 && Boolean(await ended(a1, lonely)), JSON.stringify([unanswered, took]))

    // ---- a screen that leaves ----
    const live = (await start(ana, ab, 'ana-screen-0001')).body.id
    await call(ben, 'POST', `/calls/${live}/answer`, { screen: 'ben-screen-0001' })
    await told(a1, live, 'on')
    b1.socket.close()
    await sleep(GRACE / 2)
    check(label + ': the screen in the call goes away: the call waits a moment for it', (await stateOf(ana)).call?.id === live && !a1.seen.some((m) => m.type === 'callEnded' && m.call === live))
    b1 = await open(ben, 'ben-screen-0001')
    await sleep(GRACE + 600)
    check(label + ': it came back in time, and the call goes on', (await stateOf(ana)).call?.id === live && (await stateOf(ana)).call.state === 'on')
    const left = Date.now()
    b1.socket.close()
    const cut = await ended(a1, live, GRACE + 4000)
    check(label + ': it stays away: the call ends, though another screen of his is still there', cut?.why === 'left' && cut.by === benMe.id && Date.now() - left >= GRACE - 100 && Boolean(await ended(b2, live)), JSON.stringify([cut, Date.now() - left]))
    b1 = await open(ben, 'ben-screen-0001')

    const fromGone = (await start(ana, ab, 'ana-screen-0001')).body.id
    await told(b1, fromGone, 'ringing')
    a1.socket.close()
    check(label + ': the screen that calls goes away while it rings: it stops ringing', (await ended(b1, fromGone, GRACE + 4000))?.why === 'left')
    a1 = await open(ana, 'ana-screen-0001')

    const toGone = (await start(ana, ab, 'ana-screen-0001')).body.id
    await told(b2, toGone, 'ringing')
    const went = Date.now()
    b1.socket.close()
    await sleep(GRACE / 2)
    check(label + ': one of his screens goes while it rings: the other still rings', (await stateOf(ana)).call?.id === toGone)
    b2.socket.close()
    const nobody = await ended(a1, toGone, GRACE + 4000)
    check(label + ': his last screen goes while it rings: nobody is there to answer', nobody?.why === 'unanswered' && nobody.by === benMe.id && Date.now() - went < RING, JSON.stringify([nobody, Date.now() - went]))
    b1 = await open(ben, 'ben-screen-0001')
  } else {
    console.log('     ' + label + ': the cases a clock decides (nobody answers, a screen that leaves) are left out: this hub keeps its own times')
  }

  // ---- taking the person off the list, and signing out ----
  const removed = (await start(ana, ab, 'ana-screen-0001')).body.id
  await call(ben, 'POST', `/calls/${removed}/answer`, { screen: 'ben-screen-0001' })
  await call(ana, 'POST', `/chats/${ab}/leave`)
  check(label + ': taking the person off his list ends the call with them', (await ended(b1, removed))?.why === 'ended' && (await stateOf(ana)).chats.every((c) => c.id !== ab))
  a1.clear()
  const back = await start(ben, ab, 'ben-screen-0001')
  await told(a1, back.body?.id, 'ringing')
  check(label + ': a call brings the conversation back on the list, as a message does', back.status === 200 && (await stateOf(ana)).chats.some((c) => c.id === ab))
  await call(ana, 'POST', `/calls/${back.body.id}/answer`, { screen: 'ana-screen-0001' })
  await told(b1, back.body.id, 'on')
  const out = Date.now()
  await call(ben, 'DELETE', '/sessions/current')
  const signedOut = await ended(a1, back.body.id, 5000)
  check(label + ': signing out ends his call at once', signedOut?.why === 'ended' && signedOut.by === benMe.id && (!quick || Date.now() - out < GRACE), JSON.stringify([signedOut, Date.now() - out]))
  ben = (await call('', 'POST', '/sessions', { email: mail('ben'), password: 'another long one', device: 'Windows' })).body.token
  b1 = await open(ben, 'ben-screen-0001')

  // ---- calls are counted ----
  let refused = 0
  for (let i = 0; i < 12; i += 1) {
    const one = await start(cy, ac, 'cy-screen-00001')
    if (one.status === 429) refused += 1
    else await call(cy, 'POST', `/calls/${one.body.id}/end`)
  }
  check(label + ': somebody who calls again and again is told to wait', refused === 2, String(refused))

  // A call that is on when the hub stops: it is held in memory only, so a hub that starts again knows nothing of it.
  const standing = (await start(ben, ab, 'ben-screen-0001')).body.id
  await call(ana, 'POST', `/calls/${standing}/answer`, { screen: 'ana-screen-0001' })
  await call(ana, 'POST', `/calls/${standing}/signal`, { screen: 'ana-screen-0001', data: { description: { type: 'offer', sdp: marker } } })
  check(label + ': a call stands as the check leaves', (await stateOf(ben)).call?.state === 'on')
  for (const ears of [a1, b1, b2, c1]) ears.socket.close()
  return { ana, ben, marker }
}

/**
 * Reading another person's agents on a task: somebody on the task asks, the hub asks the screens
 * of the agents' owner, one of them answers, and the hub hands that to the one screen that asked.
 * The hub keeps nothing of it. `quick`: the hub was started with a short wait (BRANCHY_READ_WAIT_MS),
 * so the case a clock decides is tried too.
 */
const READ_WAIT = 1500
const READ_TIMES = { BRANCHY_READ_WAIT_MS: String(READ_WAIT) }
// The hub's log has no line for a read. ("group-asked" is a deed it has always had: somebody was asked into a group.)
const noRead = (log) => !/read|passed|asked/i.test(log.replace(/group-asked/g, ''))
async function reading(label, hub, quick) {
  const { call, listen } = hub
  const mail = (n) => `${n}.reads.${label.replace(/\W/g, '')}@example.test`
  const made = await Promise.all(['Ana', 'Ben', 'Cy', 'Dee', 'Eve'].map((name) => call('', 'POST', '/accounts', { name, email: mail(name.toLowerCase()), password: 'a long enough one', device: 'Windows' })))
  const [ana, ben, cy, dee, eve] = made.map((m) => m.body?.token)
  const meOf = async (token) => (await call(token, 'GET', '/state')).body.me
  const [benMe, cyMe, deeMe] = [await meOf(ben), await meOf(cy), await meOf(dee)]
  for (const other of [benMe, cyMe, deeMe]) await call(ana, 'POST', '/people', { tag: other.tag })
  const group = (await call(ana, 'POST', '/groups', { name: 'Readers', people: [benMe.id, cyMe.id, deeMe.id] })).body.id
  for (const token of [ben, cy, dee]) await call(token, 'POST', `/groups/${group}/join`)
  // Ana made it, Ben and Cy are on it, Dee is in the group and not on it, Eve is nowhere.
  const task = (await call(ana, 'POST', `/groups/${group}/tasks`, { title: 'Read me', people: [benMe.id, cyMe.id] })).body.id
  const put = await call(ben, 'POST', `/groups/${group}/tasks/${task}/agents`, { id: 'conv-ben-1', model: 'Example agent', maker: 'local', state: 'done' })
  const ask = (token, person, screen, where = task) => call(token, 'POST', `/groups/${group}/tasks/${where}/reads`, { person, screen })
  const answer = (token, id, data) => call(token, 'POST', `/reads/${id}`, { data })
  const open = async (token, screen) => { const ears = listen(token, screen); await ears.ready; return ears }
  const heard = async (ears, test) => { await sleep(350); return ears.seen.some(test) }
  const isAsked = (m) => m.type === 'agentsAsked'
  const isRead = (m) => m.type === 'agentsRead'
  const marker = 'passed-marker-' + label.replace(/\W/g, '') + '-41c9e7'
  const passed = (text) => ({ agents: [{ id: 'conv-ben-1', model: 'Example agent', turns: [{ id: 't1', said: 'What is in the folder?', msgs: [{ text, steps: [{ word: 'Running…', text: 'ls' }] }] }] }] })

  const a1 = await open(ana, 'ana-reads-00001')
  let a2 = await open(ana, 'ana-reads-00002')
  const c1 = await open(cy, 'cy-reads-000001')
  await sleep(200)
  check(label + ': Ben has an agent on a task Ana made', put.status === 204)

  // ---- who may read whom ----
  check(label + ': reading wants a sign-in', (await ask('', benMe.id, 'ana-reads-00001')).status === 401)
  check(label + ': nobody from outside the group reads', (await ask(eve, benMe.id, 'eve-reads-00001')).status === 404)
  const notOn = await ask(dee, benMe.id, 'dee-reads-00001')
  check(label + ': nor somebody of the group who is not on the task', notOn.status === 403 && notOn.body.error === 'Only who is on a task reads its agents', JSON.stringify(notOn.body))
  check(label + ': nobody asks the hub for their own agents', (await ask(ben, benMe.id, 'ben-reads-00001')).status === 400)
  check(label + ': only somebody who has an agent on the task is read', (await ask(ana, cyMe.id, 'ana-reads-00001')).status === 404 && (await ask(ana, 'nobody', 'ana-reads-00001')).status === 404 && (await ask(ana, undefined, 'ana-reads-00001')).status === 404)
  check(label + ': a task that is not there has nobody to read', (await ask(ana, benMe.id, 'ana-reads-00001', 'no-such-task')).status === 404)
  check(label + ': a window without a name cannot read', (await ask(ana, benMe.id, '')).status === 400 && (await ask(ana, benMe.id, 'a b')).status === 400)
  check(label + ': nor one that is not connected', (await ask(ana, benMe.id, 'ana-reads-99999')).status === 409)

  // ---- no screen of the owner is connected ----
  const nobody = await ask(ana, benMe.id, 'ana-reads-00001')
  check(label + ': when no screen of the owner is connected it says so at once, and nothing waits', nobody.status === 200 && nobody.body.state === 'away' && nobody.body.id === '' && !(await heard(a1, isRead)), JSON.stringify(nobody.body))

  // ---- the owner's screens are asked, one answers, the screen that asked gets it ----
  const b1 = await open(ben, 'ben-reads-00001')
  const b2 = await open(ben, 'ben-reads-00002')
  await sleep(200)
  const first = await ask(ana, benMe.id, 'ana-reads-00001')
  const id = first.body?.id
  check(label + ': Ana asks to read Ben’s agents', first.status === 200 && first.body.state === 'asked' && typeof id === 'string' && id.length >= 12, JSON.stringify(first.body))
  const [asked1, asked2] = await Promise.all([b1, b2].map((ears) => ears.until((m) => isAsked(m) && m.ask === id).catch(() => null)))
  check(label + ': every screen of Ben is asked, for which task and not by whom', Boolean(asked1) && Boolean(asked2) && asked1.group === group && asked1.task === task && Object.keys(asked1).sort().join() === 'ask,group,task,type', JSON.stringify(asked1))
  check(label + ': nobody else is asked', !(await heard(c1, isAsked)) && !a1.seen.some(isAsked) && !a2.seen.some(isAsked))
  check(label + ': a third person cannot answer for him', (await answer(cy, id, passed('not his'))).status === 404)
  check(label + ': nor can the one who asked', (await answer(ana, id, passed('not hers'))).status === 404)
  check(label + ': an ask nobody made has no answer', (await answer(ben, 'made-up-ask', passed('x'))).status === 404)
  check(label + ': what is passed on is an object', (await answer(ben, id, 'words')).status === 400)
  const tooLarge = await answer(ben, id, passed('x'.repeat(600 * 1024)))
  check(label + ': and has up to 512 KB: a larger one is refused, not cut', tooLarge.status === 413 && !(await heard(a1, isRead)), JSON.stringify(tooLarge))
  const given = await answer(ben, id, passed(marker))
  const got = await a1.until((m) => isRead(m) && m.ask === id).catch(() => null)
  check(label + ': Ben’s screen answers, and the screen of Ana that asked gets it', given.status === 204 && Boolean(got) && got.state === 'here' && got.data.agents[0].turns[0].msgs[0].text === marker, JSON.stringify(got))
  check(label + ': and not her other screen, not his own, not a third person', !(await heard(a2, isRead)) && !b1.seen.some(isRead) && !b2.seen.some(isRead) && !c1.seen.some(isRead))
  check(label + ': the first answer is the answer', (await answer(ben, id, passed('again'))).status === 404)
  a1.clear()
  const large = (await ask(ana, benMe.id, 'ana-reads-00001')).body.id
  const whole = await answer(ben, large, passed('y'.repeat(480 * 1024)))
  const gotLarge = await a1.until((m) => isRead(m) && m.ask === large).catch(() => null)
  check(label + ': one just under the size passes whole', whole.status === 204 && gotLarge?.data.agents[0].turns[0].msgs[0].text.length === 480 * 1024, JSON.stringify([whole.status, gotLarge?.state]))

  if (quick) {
    // ---- nobody answers ----
    a1.clear()
    const began = Date.now()
    const lonely = (await ask(ana, benMe.id, 'ana-reads-00001')).body.id
    const away = await a1.until((m) => isRead(m) && m.ask === lonely, READ_WAIT + 4000).catch(() => null)
    const took = Date.now() - began
    check(label + ': when no screen answers in time the one who asked is told so', away?.state === 'away' && away.data === undefined && took >= READ_WAIT - 100 && took < READ_WAIT + 3000, JSON.stringify([away, took]))
    check(label + ': and an answer that comes later is for nobody', (await answer(ben, lonely, passed('late'))).status === 404 && !(await heard(a1, (m) => isRead(m) && m.state === 'here' && m.ask === lonely)))
  } else {
    console.log('     ' + label + ': the case a clock decides (no screen answers in time) is left out: this hub keeps its own time')
  }

  // ---- who asked is gone before the answer is there ----
  const fromGone = (await ask(ana, benMe.id, 'ana-reads-00002')).body.id
  a2.socket.close()
  await sleep(400)
  check(label + ': the screen that asked went away: its ask is forgotten', (await answer(ben, fromGone, passed('for nobody'))).status === 404)
  a2 = await open(ana, 'ana-reads-00002')
  c1.clear()
  const fromCy = (await ask(cy, benMe.id, 'cy-reads-000001')).body.id
  await call(cy, 'POST', `/chats/${group}/leave`)
  const afterLeft = await answer(ben, fromCy, passed('for somebody who left'))
  check(label + ': who left the group before the answer came gets nothing', typeof fromCy === 'string' && fromCy.length >= 12 && afterLeft.status === 404 && !(await heard(c1, isRead)), JSON.stringify(afterLeft))
  check(label + ': and reads no more', (await ask(cy, benMe.id, 'cy-reads-000001')).status === 404)

  // ---- an agent taken off the task is read no more ----
  const second = await call(ben, 'POST', `/groups/${group}/tasks/${task}/agents`, { id: 'conv-ben-2', model: 'Example helper', maker: 'local', state: 'idle' })
  const stillThere = (await ask(ana, benMe.id, 'ana-reads-00001')).body.id
  await call(ben, 'POST', `/groups/${group}/tasks/${task}/agents/conv-ben-1/remove`)
  await call(ben, 'POST', `/groups/${group}/tasks/${task}/agents/conv-ben-2/remove`)
  check(label + ': he takes his agents off the task before he answered: nothing passes', second.status === 204 && (await answer(ben, stillThere, passed('taken off'))).status === 404 && (await ask(ana, benMe.id, 'ana-reads-00001')).status === 404)
  await call(ben, 'POST', `/groups/${group}/tasks/${task}/agents`, { id: 'conv-ben-1', model: 'Example agent', maker: 'local', state: 'done' })

  // ---- asks are counted ----
  let refused = 0
  let through = 0
  for (let i = 0; i < 70; i += 1) {
    const one = await ask(ana, benMe.id, 'ana-reads-00001')
    if (one.status === 429) refused += 1
    else if ((await answer(ben, one.body.id, passed('n' + i))).status === 204) through += 1
  }
  check(label + ': somebody who asks again and again is told to wait', refused > 0 && refused < 30 && through >= 40, JSON.stringify([refused, through]))
  for (const ears of [a1, a2, b1, b2, c1]) ears.socket.close()
  return { ana, marker }
}

/**
 * A new version of Branchy that a hub passes on (Releases.cs): the note for who is signed in, the package for a
 * ticket. The hub checks no signature (the Branchy that takes a version does, desktop/Branchy.Desktop/Release.cs),
 * so the note here carries a made-up one. `direct` is the hub's own address: the window fetches the package there.
 */
async function releasing(label, hub, direct, folder, note, bytes) {
  const { call } = hub
  const rel = (await call('', 'POST', '/accounts', { name: 'Rel', email: `rel.release.${label.replace(/\W/g, '')}@example.test`, password: 'a long enough one', device: 'Windows' })).body?.token
  const pack = async (headers) => {
    const response = await fetch(direct + '/hub/release/payload', { headers })
    return { status: response.status, body: Buffer.from(await response.arrayBuffer()) }
  }
  check(label + ': the note of a new version wants a sign-in, and so does a ticket', (await call('', 'GET', '/release')).status === 401 && (await call('', 'POST', '/release/ticket')).status === 401)
  const got = await call(rel, 'GET', '/release')
  check(label + ': who is signed in gets the note as it lies there', got.status === 200 && JSON.stringify(got.body) === JSON.stringify(note), JSON.stringify(got.body))
  const ticket = (await call(rel, 'POST', '/release/ticket')).body?.ticket
  check(label + ': and a ticket for the package', typeof ticket === 'string' && /^[a-z0-9]{40,60}$/.test(ticket), String(ticket))
  check(label + ': the package opens to a ticket only: not to nothing, a made-up ticket or the sign-in itself',
    (await pack({})).status === 403 && (await pack({ 'x-branchy-ticket': '0'.repeat(48) })).status === 403 && (await pack({ 'x-branchy-ticket': rel })).status === 403 && (await pack({ authorization: 'Bearer ' + rel })).status === 403)
  const whole = await pack({ 'x-branchy-ticket': ticket })
  check(label + ': with the ticket the package comes whole, byte for byte', whole.status === 200 && whole.body.equals(bytes), whole.status + ' ' + whole.body.length)
  check(label + ': a ticket is good for another try, for a line that broke', (await pack({ 'x-branchy-ticket': ticket })).body.equals(bytes))
  let refused = 0
  for (let i = 0; i < 8; i += 1) if ((await call(rel, 'POST', '/release/ticket')).status === 429) refused += 1
  check(label + ': tickets are counted: six in an hour for one person', refused === 3, String(refused))
  writeFileSync(join(folder, 'payload.zip'), Buffer.concat([bytes, Buffer.from('x')]))
  check(label + ': a package that is not the size its note says is not given, and its note is not either', (await call(rel, 'GET', '/release')).status === 404 && (await pack({ 'x-branchy-ticket': ticket })).status === 404)
  writeFileSync(join(folder, 'payload.zip'), bytes)
  writeFileSync(join(folder, 'release.json'), JSON.stringify({ ...note, version: '../x' }))
  check(label + ': a note whose version is no plain name is not given', (await call(rel, 'GET', '/release')).status === 404)
  writeFileSync(join(folder, 'release.json'), JSON.stringify({ ...note, extra: 'y'.repeat(5000) }))
  check(label + ': nor one that is larger than a note is', (await call(rel, 'GET', '/release')).status === 404)
  const next = { ...note, version: 'check0000002', made: note.made + 1 }
  writeFileSync(join(folder, 'release.json'), JSON.stringify(next))
  const after = await call(rel, 'GET', '/release')
  check(label + ': a newer note is given without a restart', after.status === 200 && after.body.version === 'check0000002' && after.body.made === note.made + 1, JSON.stringify(after.body))
  return { marker: note.signature }
}

try {
  // The digits worked out here are the standard's own (RFC 6238, its test secret at 59 seconds), so the hub is checked against the standard.
  check('the digits of this check are the standard ones', digits('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ', 59000) === '287082')

  // ---- inside Branchy's own service ----
  const nodeData = join(data, 'node')
  const args = ['--url', 'http://127.0.0.1:0', '--origin', 'https://app.branchy.example', '--data', nodeData, '--dev']
  let node = await start(args, join(data, 'node.json'), { BRANCHY_TOKEN: nodeToken, ...CALL_TIMES, ...READ_TIMES })
  const inside = await people('inside', way(node.url))
  const insideCalls = await calling('inside', way(node.url), true)
  const insideReads = await reading('inside', way(node.url), true)

  check('the node itself still wants its own secret', (await fetch(node.url + '/api/health')).status === 401)
  check('a hub whose computer holds no version of Branchy says so', (await way(node.url).call(inside.lena, 'GET', '/release')).status === 404 && (await way(node.url).call(inside.lena, 'POST', '/release/ticket')).status === 404)
  check('a sign-in on the hub opens nothing of the node', (await fetch(node.url + '/api/state', { headers: { authorization: 'Bearer ' + inside.erich } })).status === 401)

  await fetch(node.url + '/api/shutdown', { method: 'POST', headers: { 'x-branchy-token': nodeToken } })
  await sleep(1500)
  node = await start(args, join(data, 'node.json'), { BRANCHY_TOKEN: nodeToken })
  const again = way(node.url)
  const kept = (await again.call(inside.lena, 'GET', `/chats/${inside.chat}/messages`)).body
  check('after a restart the sign-in still holds and the messages are there', Array.isArray(kept) && kept[0].id === inside.firstId, JSON.stringify(kept).slice(0, 200))
  const afterCall = (await again.call(insideCalls.ana, 'GET', '/state')).body
  check('a call that was on is gone after a restart: the hub holds calls in memory only', afterCall?.me?.name === 'Ana' && afterCall.call === null && afterCall.people.every((p) => !p.inCall), JSON.stringify(afterCall?.call))
  const hubFiles = readdirSync(join(nodeData, 'hub')).filter((f) => /^hub\.(db|db-wal|log)$/.test(f))
  check('and nothing of a call is in what the hub keeps: no signal, no word of it in its log', hubFiles.includes('hub.db') && hubFiles.every((f) => !readFileSync(join(nodeData, 'hub', f)).includes(insideCalls.marker)) && !/call|signal/i.test(readFileSync(join(nodeData, 'hub', 'hub.log'), 'utf8')), hubFiles.join(' '))
  check('the people who read each other are still there after a restart', (await again.call(insideReads.ana, 'GET', '/state')).body?.me?.name === 'Ana')
  check('and nothing of what an agent said is in what the hub keeps: not a word that was passed on, no line of a read in its log', hubFiles.every((f) => !readFileSync(join(nodeData, 'hub', f)).includes(insideReads.marker) && !readFileSync(join(nodeData, 'hub', f)).includes('What is in the folder?')) && noRead(readFileSync(join(nodeData, 'hub', 'hub.log'), 'utf8')), hubFiles.join(' '))

  // ---- this computer as the host: its own hub, opened to other computers ----
  // The way in is given on this computer only here (--share), so Windows asks nothing about the network.
  const nodeCall = async (method, path, body) => {
    const response = await fetch(node.url + path, { method, headers: { 'content-type': 'application/json', 'x-branchy-token': nodeToken }, body: body === undefined ? undefined : JSON.stringify(body) })
    return { status: response.status, body: await response.json().catch(() => null) }
  }
  const sharingNow = async () => (await nodeCall('GET', '/api/state')).body.sharing
  check('the hub of a computer is closed to others until it is opened', (await sharingNow()).on === false && (await sharingNow()).addresses.length === 0)
  await fetch(node.url + '/api/shutdown', { method: 'POST', headers: { 'x-branchy-token': nodeToken } })
  await sleep(1500)
  const hostArgs = [...args, '--share', 'http://127.0.0.1:0']
  node = await start(hostArgs, join(data, 'node.json'), { BRANCHY_TOKEN: nodeToken })
  check('opening it wants the node\'s secret', (await fetch(node.url + '/api/settings', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: '{"shareHub":true}' })).status === 401)
  await nodeCall('PATCH', '/api/settings', { shareHub: true })
  let sharing = await sharingNow()
  check('opened, it says where others find it', sharing.on === true && sharing.addresses.length === 1 && sharing.problem === '', JSON.stringify(sharing))
  const doorUrl = sharing.addresses[0]
  check('the way in is not the node\'s own address', doorUrl !== node.url)
  const door = way(doorUrl)
  check('the hub answers there', (await door.call('', 'GET', '/health')).body?.name === 'Branchy hub')
  check('nothing of the node is behind it', (await fetch(doorUrl + '/api/health')).status === 404 && (await fetch(doorUrl + '/api/state', { headers: { 'x-branchy-token': nodeToken } })).status === 404)
  check('it is the same hub: his sign-in holds there', (await door.call(inside.erich, 'GET', '/state')).body?.me?.name === 'Erich')
  // Somebody on another computer makes an account through the way in and writes to him; he sits at this computer.
  const guest = await door.call('', 'POST', '/accounts', { name: 'Guest', email: 'guest.host@example.test', password: 'a long enough one', device: 'Windows' })
  const hisTag = (await way(node.url).call(inside.erich, 'GET', '/state')).body.me.tag
  const hisEars = way(node.url).listen(inside.erich)
  await hisEars.ready
  const withHim = await door.call(guest.body.token, 'POST', '/people', { tag: hisTag })
  const said = await door.call(guest.body.token, 'POST', `/chats/${withHim.body.id}/messages`, { text: 'from another computer' })
  check('somebody from another computer writes to him', guest.status === 200 && withHim.status === 200 && said.status === 200, JSON.stringify([guest.status, withHim.status, said.status]))
  const heard = await hisEars.until((m) => JSON.stringify(m).includes('from another computer')).catch(() => null)
  check('and he hears it at once on this computer', Boolean(heard))
  const guestEars = door.listen(guest.body.token)
  await guestEars.ready
  await way(node.url).call(inside.erich, 'POST', `/chats/${withHim.body.id}/messages`, { text: 'answer from the host' })
  check('and his answer is heard on the other computer', Boolean(await guestEars.until((m) => JSON.stringify(m).includes('answer from the host')).catch(() => null)))
  hisEars.socket.close()

  // A second Branchy on this computer wants the same way in: it says so instead of pretending.
  const second = await start(['--url', 'http://127.0.0.1:0', '--origin', 'https://app.branchy.example', '--data', join(data, 'second'), '--dev', '--share', doorUrl], join(data, 'second.json'), { BRANCHY_TOKEN: nodeToken, BRANCHY_SHARE_AGAIN_MS: '300' })
  await fetch(second.url + '/api/settings', { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-branchy-token': nodeToken }, body: '{"shareHub":true}' })
  const taken = (await (await fetch(second.url + '/api/state', { headers: { 'x-branchy-token': nodeToken } })).json()).sharing
  check('a way in that is taken is said so', taken.on === false && /used by another program/.test(taken.problem), JSON.stringify(taken))
  // The program that holds it goes: the one that wanted it opens it by itself (it was two Branchys started in one moment).
  await fetch(node.url + '/api/shutdown', { method: 'POST', headers: { 'x-branchy-token': nodeToken } })
  let later = taken
  for (let i = 0; i < 40 && !later.on; i++) {
    await sleep(250)
    later = (await (await fetch(second.url + '/api/state', { headers: { 'x-branchy-token': nodeToken } })).json()).sharing
  }
  check('and opens by itself once the other program is gone', later.on === true && later.problem === '', JSON.stringify(later))
  await fetch(second.url + '/api/shutdown', { method: 'POST', headers: { 'x-branchy-token': nodeToken } })

  // After a restart it is open again by itself (the port is given anew here, so the address differs).
  await sleep(1500)
  node = await start(hostArgs, join(data, 'node.json'), { BRANCHY_TOKEN: nodeToken })
  sharing = await sharingNow()
  check('after a restart it is open again by itself', sharing.on === true && sharing.addresses.length === 1, JSON.stringify(sharing))
  const againUrl = sharing.addresses[0]
  const doorAgain = way(againUrl)
  check('and the guest\'s sign-in still holds', (await doorAgain.call(guest.body.token, 'GET', '/state')).body?.me?.name === 'Guest')
  // ---- whose hub it is: the owner is made at the hub's own computer, then decides who gets an account ----
  const home = way(node.url)
  const guestPass = 'a long enough one'
  const before = (await home.call('', 'GET', '/health')).body
  check('a hub has no owner until somebody takes it', before.owned === false && before.invite === false && (await home.call(inside.erich, 'GET', '/state')).body.hubOwner === '', JSON.stringify(before))
  check('nobody is told what only an owner is told', (await home.call(inside.erich, 'GET', '/owner')).status === 403 && (await home.call('', 'GET', '/owner')).status === 401)
  const fromOutside = await doorAgain.call(guest.body.token, 'POST', '/owner/claim', { password: guestPass })
  check('from another computer nobody becomes the owner', fromOutside.status === 403 && /at the computer/.test(fromOutside.body.error), JSON.stringify(fromOutside))
  check('becoming the owner wants the password', (await home.call(inside.erich, 'POST', '/owner/claim', { password: 'not this one' })).status === 403)
  const guestEars2 = doorAgain.listen(guest.body.token)
  await guestEars2.ready
  check('at the hub\'s own computer he becomes the owner', (await home.call(inside.erich, 'POST', '/owner/claim', { password: 'a new long one' })).status === 204)
  check('and the others hear whose hub it is', Boolean(await guestEars2.until((m) => m.type === 'state').catch(() => null)) && (await doorAgain.call(guest.body.token, 'GET', '/state')).body.hubOwner === 'Erich')
  guestEars2.socket.close()
  const erichState = (await home.call(inside.erich, 'GET', '/state')).body
  check('the hub says it is his, and not the guest\'s', erichState.owner === true && (await doorAgain.call(guest.body.token, 'GET', '/state')).body.owner === false)
  check('a hub that has an owner is not taken again', (await home.call(inside.lena, 'POST', '/owner/claim', { password: 'battery staple' })).status === 409)
  const after = (await doorAgain.call('', 'GET', '/health')).body
  check('from then on a new account needs an invitation', after.owned === true && after.invite === true)
  const uninvited = await doorAgain.call('', 'POST', '/accounts', { name: 'Stranger', email: 'stranger.host@example.test', password: 'a long enough one' })
  check('without one no account is made', uninvited.status === 403 && /invitation/.test(uninvited.body.error), JSON.stringify(uninvited))
  check('nor with one that was made up', (await doorAgain.call('', 'POST', '/accounts', { name: 'Stranger', email: 'stranger.host@example.test', password: 'a long enough one', invitation: 'ABCD-EFGH-JKMN' })).status === 403)
  check('only the owner invites', (await doorAgain.call(guest.body.token, 'POST', '/owner/invitations')).status === 403)
  const invitation = await home.call(inside.erich, 'POST', '/owner/invitations')
  check('the owner makes an invitation', invitation.status === 200 && /^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(invitation.body.code) && invitation.body.until > Date.now() + 6 * 86400000, JSON.stringify(invitation.body))
  let owned = (await home.call(inside.erich, 'GET', '/owner')).body
  check('it is listed without its code', owned.invitations.length === 1 && owned.invitations[0].id === invitation.body.id && !JSON.stringify(owned).includes(invitation.body.code))
  // Typed as people type: small letters, a space where the line was.
  const invited = await doorAgain.call('', 'POST', '/accounts', { name: 'Friend', email: 'friend.host@example.test', password: 'a long enough one', invitation: invitation.body.code.toLowerCase().replace('-', ' ') })
  check('with it a friend makes an account from another computer', invited.status === 200, JSON.stringify(invited.body))
  check('an invitation is for one account', (await doorAgain.call('', 'POST', '/accounts', { name: 'Second', email: 'second.host@example.test', password: 'a long enough one', invitation: invitation.body.code })).status === 403)
  owned = (await home.call(inside.erich, 'GET', '/owner')).body
  check('the owner sees everyone on the hub', owned.invitations.length === 0 && owned.accounts.some((a) => a.name === 'Friend' && a.email === 'friend.host@example.test') && owned.accounts.filter((a) => a.me).length === 1, JSON.stringify(owned.accounts.map((a) => a.name)))
  const dropped = await home.call(inside.erich, 'POST', '/owner/invitations')
  check('an invitation that was removed opens nothing', (await home.call(inside.erich, 'DELETE', '/owner/invitations/' + dropped.body.id)).status === 204
    && (await doorAgain.call('', 'POST', '/accounts', { name: 'Late', email: 'late.host@example.test', password: 'a long enough one', invitation: dropped.body.code })).status === 403)
  const friendId = owned.accounts.find((a) => a.name === 'Friend').id
  check('only the owner removes an account', (await doorAgain.call(guest.body.token, 'POST', `/owner/accounts/${friendId}/remove`, { password: guestPass })).status === 403)
  check('removing one wants the owner\'s password', (await home.call(inside.erich, 'POST', `/owner/accounts/${friendId}/remove`, { password: 'not this one' })).status === 403)
  check('the owner removes an account', (await home.call(inside.erich, 'POST', `/owner/accounts/${friendId}/remove`, { password: 'a new long one' })).status === 204
    && (await doorAgain.call(invited.body.token, 'GET', '/state')).status === 401
    && (await doorAgain.call('', 'POST', '/sessions', { email: 'friend.host@example.test', password: 'a long enough one' })).status === 401)
  check('the owner\'s own account is not removed that way', (await home.call(inside.erich, 'POST', `/owner/accounts/${owned.accounts.find((a) => a.me).id}/remove`, { password: 'a new long one' })).status === 400)
  check('the owner opens the hub to everyone again', (await home.call(inside.erich, 'PATCH', '/owner', { inviteOnly: false })).status === 204 && (await doorAgain.call('', 'GET', '/health')).body.invite === false
    && (await doorAgain.call('', 'POST', '/accounts', { name: 'Open', email: 'open.host@example.test', password: 'a long enough one' })).status === 200)
  await home.call(inside.erich, 'PATCH', '/owner', { inviteOnly: true })

  const waiting = doorAgain.listen(guest.body.token)
  await waiting.ready
  const closedAt = Date.now()
  await nodeCall('PATCH', '/api/settings', { shareHub: false })
  sharing = await sharingNow()
  check('closed again, it says so', sharing.on === false && sharing.addresses.length === 0)
  check('closing does not wait for those who listen', Date.now() - closedAt < 6000, Date.now() - closedAt + ' ms')
  check('nobody gets in through it any more', await fetch(againUrl + '/hub/health').then(() => false, () => true))
  check('the hub itself goes on for this computer', (await way(node.url).call(inside.erich, 'GET', '/state')).body?.me?.name === 'Erich')

  // ---- alone, as on another machine, reached through the node ----
  // It holds a packed version of Branchy (made up here: bytes of chance and a note in its plain form).
  const farRelease = join(data, 'far-release')
  mkdirSync(farRelease, { recursive: true })
  const packed = randomBytes(300 * 1024)
  const packedNote = { version: 'check0000001', made: 1765560000, size: packed.length, sha256: createHash('sha256').update(packed).digest('hex'), signature: 'made-up-' + randomBytes(12).toString('hex') }
  writeFileSync(join(farRelease, 'payload.zip'), packed)
  writeFileSync(join(farRelease, 'release.json'), JSON.stringify(packedNote))
  const far = await start(['--hub', '--url', 'http://127.0.0.1:0', '--data', join(data, 'far'), '--release', farRelease], join(data, 'far.json'), { ...CALL_TIMES, ...READ_TIMES })
  check('the hub runs alone', (await (await fetch(far.url + '/hub/health')).json()).name === 'Branchy hub')
  check('alone, it has no node', (await fetch(far.url + '/api/health')).status === 404)
  check('alone, it takes nothing large that is not a file', (await fetch(far.url + '/hub/sessions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: 'a@example.test', password: 'x'.repeat(400000) }) })).status === 413)
  check('the relay wants the node\'s secret', (await fetch(node.url + '/api/hub-relay/health', { headers: { 'x-branchy-hub': far.url } })).status === 401)
  check('the relay refuses what is not an address of a hub', (await fetch(node.url + '/api/hub-relay/health', { headers: { 'x-branchy-hub': 'file:///etc/passwd', 'x-branchy-token': nodeToken } })).status === 400)
  check('a hub that is not there is said so', (await fetch(node.url + '/api/hub-relay/health', { headers: { 'x-branchy-hub': 'http://127.0.0.1:9', 'x-branchy-token': nodeToken } })).status === 502)
  const relayed = await people('far', way(node.url, far.url))
  await calling('far', way(node.url, far.url), true)
  const farReads = await reading('far', way(node.url, far.url), true)
  await releasing('far', way(node.url, far.url), far.url, farRelease, packedNote, packed)
  check('the two hubs know nothing of each other', (await way(node.url).call(relayed.erich, 'GET', '/state')).status === 401)

  // A hub alone shows a code where it was started; only with it does somebody become its owner.
  const farWay = way(node.url, far.url)
  const shown = (/^\s+([A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4})\s*$/m.exec(far.said()) || [])[1] || ''
  check('a hub alone shows the code that makes its owner where it was started', shown.length === 14, far.said().slice(0, 300))
  check('without the code nobody owns it', (await farWay.call(relayed.erich, 'POST', '/owner/claim', { password: 'a new long one' })).status === 403
    && (await farWay.call(relayed.erich, 'POST', '/owner/claim', { password: 'a new long one', code: 'ABCD-EFGH-JKMN' })).status === 403)
  check('with the code he owns it', (await farWay.call(relayed.erich, 'POST', '/owner/claim', { password: 'a new long one', code: shown })).status === 204 && (await farWay.call(relayed.erich, 'GET', '/state')).body.owner === true)
  check('the code is good once', (await farWay.call(relayed.lena, 'POST', '/owner/claim', { password: 'battery staple', code: shown })).status === 409)
  // The owner deletes their own account: the hub has no owner again, and stays closed to strangers.
  await farWay.call(relayed.erich, 'POST', '/me/delete', { password: 'a new long one' })
  const left = (await farWay.call('', 'GET', '/health')).body
  check('when its owner leaves, a hub has none and stays closed to strangers', left.owned === false && left.invite === true
    && (await farWay.call('', 'POST', '/accounts', { name: 'Stranger', email: 'stranger.far@example.test', password: 'a long enough one' })).status === 403
    && (await farWay.call(relayed.lena, 'GET', '/state')).body.hubOwner === '', JSON.stringify(left))
  check('none of that touched the hub of this computer: it is still his',(await way(node.url).call(inside.erich, 'GET', '/state')).body.owner === true)

  // ---- the copies of the database, and the log of what was done ----
  const farFolder = join(data, 'far')
  const copiesIn = join(farFolder, 'backups')
  const copies = () => (existsSync(copiesIn) ? readdirSync(copiesIn).filter((f) => /^hub-\d{8}-\d{6}\.db$/.test(f)).sort() : [])
  check('a hub makes a copy of its database when it starts and has none', copies().length === 1, JSON.stringify(existsSync(copiesIn) ? readdirSync(copiesIn) : 'no folder'))
  const logged = existsSync(join(farFolder, 'hub.log')) ? readFileSync(join(farFolder, 'hub.log'), 'utf8') : ''
  check('what was done on the hub is written down', ['hub-started', 'copy-made', 'account-made', 'owner-refused', 'owner-made', 'account-deleted', 'owner-left', 'two-step-on', 'password-changed', 'slowed kind=', 'task-made', 'task-moved', 'task-deleted', 'agent-put', 'agent-off'].every((deed) => logged.includes(deed)), logged.slice(0, 600))
  // Every line is a moment, a deed, and ids: nothing else fits in.
  const aLine = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ [a-z-]+( (by|to|kind|version)=[\w.-]+| state=(todo|work|pause|done|arch)| invited| here| code)*$/
  const lines = logged.trim().split(/\r?\n/)
  check('nothing of a read is in the log of a hub alone either, nor a word that was passed on', noRead(logged) && !logged.includes(farReads.marker))
  check('without a name, an e-mail or an address in it', !/@|Erich|Lena|Tim|Nora|127\.0\.0\.1|example\.test/i.test(logged) && lines.every((line) => aLine.test(line)), lines.find((line) => !aLine.test(line)) || '')
  const stop = async (one) => {
    const over = new Promise((done) => one.child.once('exit', done))
    one.child.kill()
    await over
  }
  // As after a day: no copy is there, so the hub makes one of what it holds now. Then that copy alone
  // is put where a hub's database belongs, and a hub started on it must know the people again.
  await stop(far)
  check('no copy is made twice in a day', copies().length === 1)
  rmSync(copiesIn, { recursive: true, force: true })
  const farAgain = await start(['--hub', '--url', 'http://127.0.0.1:0', '--data', farFolder], join(data, 'far-again.json'))
  for (let i = 0; i < 50 && copies().length === 0; i += 1) await sleep(100)
  check('a copy is made while the hub runs', copies().length === 1 && readdirSync(copiesIn).length === 1, JSON.stringify(existsSync(copiesIn) ? readdirSync(copiesIn) : []))
  await stop(farAgain)
  const restored = join(data, 'restored')
  mkdirSync(restored, { recursive: true })
  copyFileSync(join(copiesIn, copies()[0]), join(restored, 'hub.db'))
  const back = await start(['--hub', '--url', 'http://127.0.0.1:0', '--data', restored], join(data, 'restored.json'))
  const backWay = way(back.url)
  const lenaBack = await backWay.call('', 'POST', '/sessions', { email: 'lena.far@example.test', password: 'battery staple' })
  const lenaState = lenaBack.status === 200 ? (await backWay.call(lenaBack.body.token, 'GET', '/state')).body : null
  check('a hub started on a copy knows its people and their conversations again', lenaBack.status === 200 && lenaState.me.name === 'Lena' && lenaState.chats.length > 0, JSON.stringify(lenaBack.body))
  // One of her conversations in which something was said (not every one has a message).
  const spoken = lenaState?.chats.find((c) => c.last)
  check('and what was said in them', Boolean(spoken) && (await backWay.call(lenaBack.body.token, 'GET', '/chats/' + spoken.id + '/messages')).body.some((m) => !m.note && m.text.length > 0), JSON.stringify(lenaState?.chats.map((c) => c.last)))
  await stop(back)

  // ---- a hub that already runs somewhere else (say, the Linux build on another machine): BRANCHY_TEST_HUB=http://address:port ----
  // It must be a fresh one: the same made-up people are made on it.
  const elsewhere = process.env.BRANCHY_TEST_HUB
  if (elsewhere) {
    await people('elsewhere', way(node.url, elsewhere.replace(/\/+$/, '')))
    await calling('elsewhere', way(node.url, elsewhere.replace(/\/+$/, '')), false)
    await reading('elsewhere', way(node.url, elsewhere.replace(/\/+$/, '')), false)
  }
} catch (e) {
  check('the check ran to its end', false, e.stack)
} finally {
  await sleep(200)
  for (const child of children) child.kill()
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
