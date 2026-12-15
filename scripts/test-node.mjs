// Checks the node (the service program) through its own addresses, with the example agent of Branchy Dev,
// so no real agent is asked and nothing costs anything. Started by scripts/test-node.ps1.
//   node test-node.mjs <folder with the built service> <empty data folder>
// The service is started inside dotnet.exe (dotnet Branchy.Server.dll), not as its own freshly built
// program: an antivirus can run a program it has never seen in a sandbox of its own, where nothing it
// writes is kept. The code that runs is the same.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { join } from 'node:path'

const [program, data] = process.argv.slice(2)
const announce = join(data, 'service.json')
// What the node "downloads" in this check lands here, not among his own downloads.
const downloads = join(data, 'downloads')
let passed = 0
let failed = 0
const check = (name, ok, detail = '') => {
  if (ok) passed += 1
  else failed += 1
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '  ->  ' + detail))
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

let child
let base = ''
const token = 'test-' + Math.random().toString(36).slice(2)
const headers = { 'content-type': 'application/json', 'x-branchy-token': token }

async function start() {
  if (existsSync(announce)) rmSync(announce)
  child = spawn('dotnet', [join(program, 'Branchy.Server.dll'), '--url', 'http://127.0.0.1:0', '--origin', 'https://app.branchy.example', '--data', data, '--dev', '--announce', announce], {
    env: { ...process.env, BRANCHY_TOKEN: token, BRANCHY_DOWNLOADS: downloads },
    stdio: 'ignore',
  })
  for (let i = 0; i < 100 && !existsSync(announce); i += 1) await sleep(100)
  base = JSON.parse(readFileSync(announce, 'utf8')).url
}
const call = async (method, path, body) => {
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}

/** Everything the node says, kept, with a way to wait for something. */
function listen() {
  const socket = new WebSocket(base.replace('http', 'ws') + '/api/events?token=' + token)
  const seen = []
  const waiting = []
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data)
    seen.push(message)
    for (const w of [...waiting]) if (w.test(message)) { waiting.splice(waiting.indexOf(w), 1); w.done(message) }
  }
  const until = (test, ms = 20000) =>
    new Promise((done, fail) => {
      const found = seen.find(test)
      if (found) return done(found)
      const w = { test, done }
      waiting.push(w)
      setTimeout(() => { if (waiting.includes(w)) { waiting.splice(waiting.indexOf(w), 1); fail(new Error('waited too long')) } }, ms)
    })
  return { socket, seen, until, clear: () => (seen.length = 0), ready: new Promise((r) => (socket.onopen = r)) }
}

try {
  await start()
  check('the service starts and says where it listens', base.startsWith('http://127.0.0.1:'))

  const refused = await fetch(base + '/api/health')
  check('without the secret it answers nobody', refused.status === 401, 'status ' + refused.status)
  const stranger = await fetch(base + '/api/health', { headers: { ...headers, origin: 'https://elsewhere.example' } })
  check('another page is turned away', stranger.status === 403, 'status ' + stranger.status)

  const health = await call('GET', '/api/health')
  check('health', health.status === 200 && health.body.ok === true && health.body.dev === true)

  const state = await call('GET', '/api/state')
  const example = state.body.subscriptions.find((s) => s.kind === 'example')
  check('Branchy Dev has the made-up maker of models', Boolean(example) && example.models.length === 2)
  check('a new node has no conversations', state.body.conversations.length === 0)

  const settings = await call('PATCH', '/api/settings', { look: 'paper', fold: true })
  check('a setting is kept', settings.body.look === 'paper' && (await call('GET', '/api/state')).body.settings.fold === true)

  const events = listen()
  await events.ready

  // ---- a turn that asks for a go-ahead ----
  const made = await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Manual' })
  const id = made.body.id
  check('a conversation is made', made.status === 200 && made.body.tool === 'example' && made.body.state === 'rest')
  const sent = await call('POST', `/api/conversations/${id}/messages`, { text: 'Make step two work on a narrow screen' })
  check('a message is taken', sent.status === 204)
  await events.until((m) => m.type === 'conversation' && m.conversation.id === id && m.conversation.state === 'working')
  check('the conversation says it works', true)
  const titled = (await call('GET', `/api/conversations/${id}`)).body.conversation
  check('it is named after the first message', titled.title === 'Make step two work on a narrow screen', titled.title)
  const ask = await events.until((m) => m.type === 'item' && m.item.kind === 'ask' && m.item.answer === 'waiting')
  check('it wants a go-ahead for a command', ask.item.tool === 'Bash' && ask.item.command === 'npm test -- delivery', JSON.stringify(ask.item))
  const asking = await events.until((m) => m.type === 'conversation' && m.conversation.state === 'approve')
  check('the conversation says Approve and what it wants', asking.conversation.last === 'wants to run npm test -- delivery', asking.conversation.last)
  const answered = await call('POST', `/api/conversations/${id}/answer`, { ask: ask.item.id, allow: true })
  check('the go-ahead is taken', answered.status === 204)
  const done = await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'done')
  const edit = done.item.steps.find((s) => s.word === 'Editing…')
  check('the turn has its steps', done.item.steps.length >= 4 && done.item.steps.every((s) => s.done), done.item.steps.map((s) => s.word).join(' '))
  check('a command for tests says Testing…', done.item.steps.some((s) => s.word === 'Testing…' && s.output.includes('9 passed')))
  check('an edit has its file and its lines', edit && edit.file === 'src/checkout/Delivery.tsx' && edit.added === 2 && edit.removed === 1 && edit.lines.some((l) => l.startsWith('+')), JSON.stringify(edit))
  check('the answer has text', done.item.text.includes('example agent'))
  const [reads, tests] = [done.item.steps.find((s) => s.word === 'Reading…'), done.item.steps.find((s) => s.word === 'Testing…')]
  const cuts = done.item.cuts || []
  check('every step knows which of its messages it came before, and when it began', done.item.steps[0].said === 0 && reads.said > 0 && tests.said > reads.said && done.item.steps.every((s) => s.time >= done.item.at)
    && done.item.text.slice(0, reads.said).trim() === 'I read the notes first and look where the delivery step is handled.', JSON.stringify(done.item.steps.map((s) => [s.word, s.said])))
  check('the turn knows where each message begins', cuts.length === 2 && cuts[0] === reads.said && cuts[1] === tests.said && done.item.text.slice(cuts[1]).startsWith('This is the example agent'), JSON.stringify(cuts))
  const says = done.item.says || []
  check('the turn knows when each of its messages began', says.length === 3 && says[0].from === 0 && says[1].from === cuts[0] && says[2].from === cuts[1] && says.every((x, i) => x.at >= done.item.at && (!i || x.at >= says[i - 1].at)), JSON.stringify(says))
  check('the turn keeps the agent\'s own list of what it is going to do', Array.isArray(done.item.plan) && done.item.plan.length === 3 && done.item.plan[0].text === 'Read the notes' && done.item.plan.every((p) => p.state === 'done'), JSON.stringify(done.item.plan))
  check('that list is no step among the others', !done.item.steps.some((s) => s.word === 'Planning…'))
  const replied = await events.until((m) => m.type === 'conversation' && m.conversation.state === 'replied')
  check('afterwards it says Replied, with the beginning of its answer and not of what it said along the way', replied.conversation.last.startsWith('This is the example agent'), replied.conversation.last)
  const named = await events.until((m) => m.type === 'conversation' && m.conversation.id === id && !['New conversation', 'Make step two work on a narrow screen'].includes(m.conversation.title))
  check('once it has answered, the agent names the conversation', named.conversation.title === 'Make step two work', named.conversation.title)
  await call('PATCH', `/api/conversations/${id}`, { title: 'Step two, narrow' })
  await call('POST', `/api/conversations/${id}/seen`)
  check('opened, it is at rest', (await call('GET', `/api/conversations/${id}`)).body.conversation.state === 'rest')

  // ---- a go-ahead refused ----
  events.clear()
  await call('POST', `/api/conversations/${id}/messages`, { text: 'Again' })
  const ask2 = await events.until((m) => m.type === 'item' && m.item.kind === 'ask' && m.item.answer === 'waiting')
  await call('POST', `/api/conversations/${id}/answer`, { ask: ask2.item.id, allow: false })
  const refusedTurn = await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'done')
  check('refused, it does not run the command', refusedTurn.item.text.includes('did not run') && !refusedTurn.item.steps.some((s) => s.word === 'Testing…'))
  await sleep(900)
  check('a name he gave himself stays', (await call('GET', `/api/conversations/${id}`)).body.conversation.title === 'Step two, narrow')

  // ---- no go-ahead needed in Auto; a queued message; a message while it works ----
  events.clear()
  await call('PATCH', `/api/conversations/${id}`, { mode: 'Auto', pinned: true })
  await call('POST', `/api/conversations/${id}/messages`, { text: 'Third' })
  await events.until((m) => m.type === 'conversation' && m.conversation.state === 'working')
  await call('POST', `/api/conversations/${id}/messages`, { text: 'Use the cart breakpoint', queue: true })
  const queued = await events.until((m) => m.type === 'conversation' && m.conversation.queue.length === 1)
  check('a message is kept for when it finishes', queued.conversation.queue[0].text === 'Use the cart breakpoint')
  await call('POST', `/api/conversations/${id}/messages`, { text: 'And keep the order summary' })
  // The agent hears him while it works: the message waits until the agent says it has read it, after the step it is at.
  const given = await events.until((m) => m.type === 'conversation' && m.conversation.queue.some((q) => q.text === 'And keep the order summary' && q.given))
  const isMine = (m) => m.type === 'item' && m.item.kind === 'me' && m.item.text === 'And keep the order summary'
  check('a message sent while it works waits until the agent has read it', given.conversation.state === 'working' && !events.seen.some(isMine))
  const until1 = await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'done')
  const read = await events.until(isMine)
  check('read after a step: what the agent did until then is a turn of its own, and the message stands after it', read.item.seq > until1.item.seq && until1.item.steps.length >= 1 && !until1.item.text.includes('And keep the order summary'), JSON.stringify([until1.item.seq, read.item.seq, until1.item.steps.length]))
  const third = await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'done' && m.item.id !== until1.item.id, 30000)
  check('and what the agent does from there stands after the message', third.item.seq > read.item.seq && third.item.text.includes('And keep the order summary') && third.item.steps.length >= 1, third.item.text)
  check('its list of steps goes along into the turn after the message', third.item.plan.length === 3 && third.item.plan.every((p) => p.state === 'done'), JSON.stringify(third.item.plan))
  check('in Auto it asks nothing', !events.seen.some((m) => m.type === 'item' && m.item.kind === 'ask'))
  await events.until((m) => m.type === 'item' && m.item.kind === 'me' && m.item.text === 'Use the cart breakpoint')
  check('the kept message goes out by itself afterwards', true)
  await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'done' && m.item.id !== third.item.id && m.item.id !== until1.item.id, 30000)

  // ---- stop and continue ----
  events.clear()
  await call('POST', `/api/conversations/${id}/messages`, { text: 'Fifth' })
  await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.steps.length >= 2)
  const pressedAt = Date.now()
  const stopping = await call('POST', `/api/conversations/${id}/stop`)
  const heard = await events.until((m) => m.type === 'conversation' && m.conversation.id === id && m.conversation.word === 'Stopping…', 2000).catch(() => null)
  check('Stop is told at once, before the agent has let go', !!heard && heard.conversation.state === 'working' && Date.now() - pressedAt < 1500)
  const stopped = await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'stopped')
  check('Stop stops it and keeps what it did', stopping.status === 204 && stopped.item.steps.length >= 2)
  check('it has stopped within two seconds', Date.now() - pressedAt < 2000, Date.now() - pressedAt + ' ms')
  check('the conversation says Stopped', (await call('GET', `/api/conversations/${id}`)).body.conversation.state === 'stopped')
  events.clear()
  await call('POST', `/api/conversations/${id}/continue`)
  await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'done', 30000)
  check('Continue goes on', true)

  // ---- how full a subscription is: Claude Code says it with every turn, for each of its windows ----
  const metering = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto' })).body.id
  events.clear()
  await call('POST', `/api/conversations/${metering}/messages`, { text: 'Show the meter' })
  const meter = await events.until((m) => m.type === 'subscriptions' && m.subscriptions.find((s) => s.id === 'example').used === 31, 30000)
  const metered = meter.subscriptions.find((s) => s.id === 'example')
  check('and keeps each window with its length: five hours at 24, seven days at 31', JSON.stringify((metered.windows ?? []).map((w) => [w.minutes, w.used, w.resetsAt > Date.now()])) === '[[300,24,true],[10080,31,true]]', JSON.stringify(metered.windows))
  check('a turn that says how full each window is shows the fuller one, with when that one is back', metered.used === 31 && metered.resetsAt > Date.now() + 3 * 86400000 && metered.resetsAt < Date.now() + 5 * 86400000, JSON.stringify(metered))
  await events.until((m) => m.type === 'conversation' && m.conversation.id === metering && m.conversation.state === 'replied', 40000)
  await call('DELETE', '/api/conversations/' + metering)

  // ---- a used-up subscription ----
  events.clear()
  await call('POST', `/api/conversations/${id}/messages`, { text: 'Now reach the limit' })
  const limit = await events.until((m) => m.type === 'conversation' && m.conversation.state === 'limit')
  check('a used-up subscription is told, with when it is back', limit.conversation.limitUntil > Date.now())
  const subs = await events.until((m) => m.type === 'subscriptions')
  check('the subscription shows as used up', subs.subscriptions.find((s) => s.id === 'example').used === 100)

  // He chose to wait, and says for this conversation alone that it does not go on by itself.
  const chose = await call('PATCH', `/api/conversations/${id}`, { waits: true })
  check('choosing to wait is kept with the conversation', chose.body.waits === true && chose.body.state === 'limit')
  const alone = await call('PATCH', `/api/conversations/${id}`, { resume: false })
  check('resuming by itself can be switched off for one conversation', alone.body.resume === false && alone.body.waits === true)

  // Choosing another model while it is used up is the switch: it goes on with that one.
  events.clear()
  await call('PATCH', `/api/conversations/${id}`, { model: 'Example helper', account: 'example' })
  const went = await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'working' && m.item.model === 'Example helper', 10000)
  check('choosing another model while it is used up goes on with that one', !!went)
  check('with that the waiting is over', (await call('GET', `/api/conversations/${id}`)).body.conversation.waits === false)
  await events.until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'done', 30000)

  // ---- another conversation, a plain shell, deleting ----
  const shell = await call('POST', '/api/conversations', { tool: 'shell' })
  check('a plain shell is a conversation too', shell.body.tool === 'shell' && shell.body.title === 'bash')
  const refusedShell = await call('POST', `/api/conversations/${shell.body.id}/messages`, { text: 'hello' })
  check('a plain shell takes no message', refusedShell.status === 400)
  const gone = await call('DELETE', `/api/conversations/${shell.body.id}`)
  check('a conversation can be deleted', gone.status === 204 && (await call('GET', `/api/conversations/${shell.body.id}`)).status === 404)

  // ---- a file he opened with Branchy from Windows ----
  const outside = await fetch(base + '/api/file?path=' + encodeURIComponent(announce), { headers })
  check('a file anywhere on this computer can be read for the viewer', outside.status === 200 && (await outside.text()).includes('127.0.0.1'))
  check('a path that is not whole is not read', (await fetch(base + '/api/file?path=' + encodeURIComponent('service.json'), { headers })).status === 404)
  check('not without the secret', (await fetch(base + '/api/file?path=' + encodeURIComponent(announce))).status === 401)
  check('a file is answered as something to show, never to run', (outside.headers.get('content-security-policy') ?? '').includes('sandbox') && outside.headers.get('x-content-type-options') === 'nosniff')
  check('a path on another machine is not read', (await fetch(base + '/api/file?path=' + encodeURIComponent('\\\\some-other-machine.invalid\\share\\notes.txt'), { headers })).status === 404)
  // "Open" is for looking: a file Windows would run is refused (it is only asked here, nothing is started).
  const runs = join(data, 'made-by-an-agent.cmd')
  writeFileSync(runs, 'echo this must never run\r\n')
  const opened = await call('POST', '/api/open', { path: runs, how: 'open' })
  check('a file Windows would run is not opened', opened.status === 400 && /would run/.test(opened.body.error), JSON.stringify(opened.body))
  // The hub on this listener answers the computer's own name only.
  const asked = (host) => new Promise((done) => { const u = new URL(base); request({ host: u.hostname, port: u.port, path: '/hub/health', headers: { host } }, (r) => { r.resume(); done(r.statusCode) }).on('error', () => done(0)).end() })
  check('the hub here answers this computer by its own name', (await asked('127.0.0.1:' + new URL(base).port)) === 200 && (await asked('elsewhere.example')) === 403)

  // ---- a conversation that is the work on a task of a group ----
  const work = await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Storyboard', group: 'abc123', groupTask: 'def456', groupAs: 'aa11', brief: 'Storyboard\n\nTwelve frames.\nOne per scene.' })
  check('a conversation on a task keeps the task and what it is about', work.body.group === 'abc123' && work.body.groupTask === 'def456' && work.body.groupAs === 'aa11' && work.body.brief === 'Storyboard\n\nTwelve frames.\nOne per scene.'
    && work.body.tokens === 0 && work.body.workedMs === 0, JSON.stringify(work.body))
  const turnsOf = async (conversation) => (await call('GET', `/api/conversations/${conversation}`)).body.items
  events.clear()
  await call('POST', `/api/conversations/${work.body.id}/messages`, { text: 'Draw the first frame' })
  const worked = await events.until((m) => m.type === 'conversation' && m.conversation.id === work.body.id && m.conversation.state === 'replied')
  const first = await turnsOf(work.body.id)
  const report = first.filter((i) => i.kind === 'turn').pop()
  check('the agent is told the task before his first words', report.text.includes('the task "Storyboard"') && report.text.includes('You asked: "Draw the first frame"'), report.text)
  check('his own message stays as he wrote it', first.find((i) => i.kind === 'me').text === 'Draw the first frame')
  check('what the turn took is counted: tokens and time', worked.conversation.tokens === 2670 && worked.conversation.workedMs > 3000 && worked.conversation.workedMs < 60000, worked.conversation.tokens + ' tokens, ' + worked.conversation.workedMs + ' ms')
  check('and it keeps the name of the task', worked.conversation.title === 'Storyboard', worked.conversation.title)
  events.clear()
  await call('POST', `/api/conversations/${work.body.id}/messages`, { text: 'And the second' })
  const twice = await events.until((m) => m.type === 'conversation' && m.conversation.id === work.body.id && m.conversation.state === 'replied')
  const second = (await turnsOf(work.body.id)).filter((i) => i.kind === 'turn').pop()
  check('a second turn adds to it, and is not told the task again', twice.conversation.tokens === 5340 && twice.conversation.workedMs > worked.conversation.workedMs && !second.text.includes('the task "'), second.text)
  await call('PATCH', `/api/conversations/${work.body.id}`, { offTask: true })
  const off = (await call('GET', `/api/conversations/${work.body.id}`)).body.conversation
  check('taken off the task, it is a conversation of his own with all it did', off.group === '' && off.groupTask === '' && off.groupAs === '' && off.brief === '' && off.tokens === 5340 && (await turnsOf(work.body.id)).length === first.length + 2, JSON.stringify(off))
  // an agent taken off a task reads the task's other agents no longer; what he connected from apart stays
  const onTask = { tool: 'example', mode: 'Auto', group: 'abc123', groupTask: 'off001', groupAs: 'aa11', brief: 'Leaving' }
  const onA = (await call('POST', '/api/conversations', { ...onTask, model: 'Example agent' })).body
  const onB = (await call('POST', '/api/conversations', { ...onTask, model: 'Example helper' })).body
  const apart = (await call('POST', '/api/conversations', { tool: 'example', mode: 'Auto', model: 'Example agent', owner: 'aa11' })).body
  // on one task his agents may read each other without his connecting them
  const saidBy = async (id, text) => { events.clear(); const sent = await call('POST', `/api/conversations/${id}/messages`, { text }); if (sent.status >= 300) throw new Error('the message was not taken: ' + sent.status + ' ' + JSON.stringify(sent.body)); let began = false; const ended = await events.until((m) => { if (m.type !== 'conversation' || m.conversation.id !== id) return false; if (m.conversation.state === 'working') began = true; return began && ['replied', 'failed', 'stopped', 'limit'].includes(m.conversation.state) }); if (ended.conversation.state !== 'replied') throw new Error('the turn ended as ' + ended.conversation.state + ': ' + JSON.stringify((await turnsOf(id)).slice(-2))); const all = await turnsOf(id); return [all.filter((i) => i.kind === 'turn').pop().text, all.filter((i) => i.kind === 'me').pop()] }
  const mateFile = (id, other) => fetch(base + `/api/conversations/${id}/file?path=` + encodeURIComponent(`.branchy/reads/${other}.md`), { headers })
  await saidBy(onB.id, 'Draw the second frame')
  const [mateSaid, mateMine] = await saidBy(onA.id, 'What did the other one do?')
  check('on one task an agent is told it may read the other, unconnected', mateSaid.includes('On this task I may read Example helper.') && mateSaid.includes('You asked: "What did the other one do?"'), mateSaid)
  check('and his message carries nothing for it: he connected nothing', (mateMine.reads || []).length === 0 && (await call('GET', `/api/conversations/${onA.id}`)).body.conversation.reads.length === 0)
  const mateRead = await mateFile(onA.id, onB.id)
  check("the other's conversation lies in its folder, with what was said there", mateRead.status === 200 && (await mateRead.text()).includes('Draw the second frame'), 'status ' + mateRead.status)
  check('an agent that is on no task is told of none', !(await saidBy(apart.id, 'Hello'))[0].includes('On this task I may read'))
  await call('PATCH', `/api/conversations/${onA.id}`, { reads: [onB.id, apart.id] })
  const readBefore = (await call('GET', `/api/conversations/${onA.id}`)).body.conversation
  await call('PATCH', `/api/conversations/${onA.id}`, { offTask: true })
  const readLeft = (await call('GET', `/api/conversations/${onA.id}`)).body.conversation
  check("taken off a task, an agent reads the task's other agents no longer, and keeps what he connected from apart", readBefore.reads.length === 2 && readLeft.reads.join() === apart.id, JSON.stringify([readBefore.reads, readLeft.reads]))
  check("and the other's conversation is gone from its folder", (await mateFile(onA.id, onB.id)).status === 404)
  const [leftSaid] = await saidBy(onA.id, 'And now?')
  check('off the task it is told of the agents of the task no longer', !leftSaid.includes('On this task I may read') && leftSaid.includes('I may read'), leftSaid)
  const [stillSaid] = await saidBy(onB.id, 'Anyone else here?')
  check('and the agent that stayed is not told of the one that left', !stillSaid.includes('On this task I may read'), stillSaid)
  for (const gone of [onA.id, onB.id, apart.id]) await call('DELETE', '/api/conversations/' + gone)
  const odd = await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', group: '../x', groupTask: 'def456', groupAs: 'aa11', brief: 'Not a task' })
  check('an id that is none makes no task of it', odd.status === 200 && odd.body.group === '' && odd.body.groupTask === '' && odd.body.brief === '', JSON.stringify(odd.body))

  // ---- whose a conversation is: one Branchy can hold several accounts, and each has its own ----
  {
  const make = async (owner) => (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', owner })).body
  const ofAna = await make('aa11')
  const ofBen = await make('bb22')
  const ofNone = await make('Not An Id')
  check('a conversation keeps the account that made it, and a name that is no id is none', ofAna.owner === 'aa11' && ofBen.owner === 'bb22' && ofNone.owner === '', JSON.stringify([ofAna.owner, ofBen.owner, ofNone.owner]))
  check('an agent on a task is the conversation of the account that put it there', work.body.owner === 'aa11', work.body.owner)
  const across = await call('PATCH', `/api/conversations/${ofAna.id}`, { reads: [ofBen.id] })
  check('a conversation is not connected to one of another account', across.status === 200 && across.body.reads.length === 0, JSON.stringify(across.body.reads))
  const plan = (id, more) => ({ id, days: [0], date: '', times: ['08:00'], what: 'Look at the board', model: 'Example agent', account: '', on: false, ...more })
  await call('PUT', '/api/schedules', [plan('s1'), plan('s2', { owner: 'bb22' })])
  const oldOnes = (await call('GET', '/api/state')).body.conversations.filter((c) => !c.owner).length
  const took = await call('POST', '/api/owned/take', { owner: 'aa11' })
  const owned = (await call('GET', '/api/state')).body
  check('what was made before conversations knew their account goes to the account that takes it', took.status === 200 && oldOnes > 1 && took.body.conversations === oldOnes && took.body.schedules === 1 && owned.conversations.every((c) => c.owner) && owned.conversations.find((c) => c.id === ofNone.id).owner === 'aa11' && owned.schedules.find((x) => x.id === 's1').owner === 'aa11', JSON.stringify([oldOnes, took.body]))
  check('what has an account stays with it', owned.conversations.find((c) => c.id === ofBen.id).owner === 'bb22' && owned.schedules.find((x) => x.id === 's2').owner === 'bb22')
  const tookAgain = await call('POST', '/api/owned/take', { owner: 'bb22' })
  const noId = await call('POST', '/api/owned/take', { owner: '../x' })
  check('a second time nothing is left to take, and a name that is no id takes nothing', tookAgain.body.conversations === 0 && tookAgain.body.schedules === 0 && noId.body.conversations === 0, JSON.stringify([tookAgain.body, noId.body]))
  await call('PUT', '/api/schedules', [])
  for (const gone of [ofAna.id, ofBen.id, ofNone.id]) await call('DELETE', '/api/conversations/' + gone)
  }

  // ---- one conversation reads another ----
  // Its folder is one this check makes up in the Linux side's /tmp, and removes again.
  const nook = 'branchy-check-' + Math.random().toString(36).slice(2, 10)
  const reader = await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'The reader', folder: '/tmp/' + nook, owner: 'aa11' })
  const plain = await call('POST', '/api/conversations', { tool: 'shell' })
  const linked = await call('PATCH', `/api/conversations/${reader.body.id}`, { reads: [work.body.id, work.body.id, reader.body.id, plain.body.id, 'nothing-like-this'] })
  check('a conversation is connected to another: once, never to itself, to a plain shell or to one that is not there', linked.status === 200 && JSON.stringify(linked.body.reads) === JSON.stringify([work.body.id]), JSON.stringify(linked.body.reads))
  events.clear()
  await call('POST', `/api/conversations/${reader.body.id}/messages`, { text: 'What was decided there?' })
  await events.until((m) => m.type === 'conversation' && m.conversation.id === reader.body.id && m.conversation.state === 'replied')
  const readTurns = await turnsOf(reader.body.id)
  const readSaid = readTurns.filter((i) => i.kind === 'turn').pop().text
  check('its agent is told what it may read, after his words', readSaid.includes('I may read "Storyboard".') && readSaid.includes('You asked: "What was decided there?"'), readSaid)
  check('his own message stays as he wrote it there too', readTurns.find((i) => i.kind === 'me').text === 'What was decided there?')
  const carried = readTurns.find((i) => i.kind === 'me').reads || []
  check('his message carries the conversation he connected with it', carried.length === 1 && carried[0].id === work.body.id && carried[0].title === 'Storyboard' && carried[0].model === 'Example agent', JSON.stringify(carried))
  check('and the conversation knows that a message carries it', JSON.stringify((await call('GET', `/api/conversations/${reader.body.id}`)).body.conversation.readsTold) === JSON.stringify([work.body.id]))
  events.clear()
  await call('POST', `/api/conversations/${reader.body.id}/messages`, { text: 'And the second frame?' })
  await events.until((m) => m.type === 'conversation' && m.conversation.id === reader.body.id && m.conversation.state === 'replied')
  const nextSaid = (await turnsOf(reader.body.id)).filter((i) => i.kind === 'me').pop()
  check('his next message does not carry it again', nextSaid.text === 'And the second frame?' && (nextSaid.reads || []).length === 0, JSON.stringify(nextSaid.reads))
  const readFile = await fetch(base + `/api/conversations/${reader.body.id}/file?path=` + encodeURIComponent(`.branchy/reads/${work.body.id}.md`), { headers })
  const readText = readFile.status === 200 ? await readFile.text() : ''
  check('the other conversation lies in its folder as a file: what he wrote and what the agent answered, no commands',
    readText.startsWith('# Storyboard') && readText.includes('## The owner\n\nDraw the first frame') && readText.includes('## Example agent') && readText.includes('This is the example agent') && !readText.includes('npm test'), readFile.status + ' ' + readText.slice(0, 300))
  const ignored = await fetch(base + `/api/conversations/${reader.body.id}/file?path=` + encodeURIComponent('.branchy/reads/.gitignore'), { headers })
  check('and never goes into Git from there', ignored.status === 200 && (await ignored.text()).trim() === '*')
  const unlinked = await call('PATCH', `/api/conversations/${reader.body.id}`, { reads: [] })
  const after = await fetch(base + `/api/conversations/${reader.body.id}/file?path=` + encodeURIComponent(`.branchy/reads/${work.body.id}.md`), { headers })
  check('disconnected, the file goes from its folder', unlinked.body.reads.length === 0 && after.status === 404, 'status ' + after.status)
  check('and no message carries it any more, so connected anew it stands in the box again', unlinked.body.readsTold.length === 0, JSON.stringify(unlinked.body.readsTold))
  await call('PATCH', `/api/conversations/${reader.body.id}`, { reads: [plain.body.id] })
  await call('PATCH', `/api/conversations/${reader.body.id}`, { reads: [id] })
  await call('DELETE', `/api/conversations/${plain.body.id}`)
  const second2 = await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Short-lived' })
  await call('PATCH', `/api/conversations/${reader.body.id}`, { reads: [id, second2.body.id] })
  await call('DELETE', `/api/conversations/${second2.body.id}`)
  check('a deleted conversation is read by nobody any more', JSON.stringify((await call('GET', `/api/conversations/${reader.body.id}`)).body.conversation.reads) === JSON.stringify([id]))
  // The folder this check made, and only that one: its name was made up above.
  try { if (/^branchy-check-[a-z0-9]{1,8}$/.test(nook)) rmSync(String.raw`\\wsl.localhost\Ubuntu\tmp` + '/' + nook, { recursive: true, force: true }) } catch {}

  // ---- an agent that hears nothing while it works: a message waits; "Send now" stops its turn and it goes on with the message ----
  events.clear()
  const deaf = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example helper', mode: 'Auto', title: 'Hears nothing' })).body.id
  await call('POST', `/api/conversations/${deaf}/messages`, { text: 'Start' })
  await events.until((m) => m.type === 'item' && m.conversation === deaf && m.item.kind === 'turn' && m.item.steps.length >= 1)
  await call('POST', `/api/conversations/${deaf}/messages`, { text: 'Use the other file' })
  const waits = await events.until((m) => m.type === 'conversation' && m.conversation.id === deaf && m.conversation.queue.length === 1)
  check('a message for an agent that hears nothing while it works waits', waits.conversation.queue[0].text === 'Use the other file' && !events.seen.some((m) => m.type === 'item' && m.conversation === deaf && m.item.kind === 'me' && m.item.text === 'Use the other file'))
  const sentNow = await call('POST', `/api/conversations/${deaf}/queue/${waits.conversation.queue[0].id}?now=true`)
  const cutShort = await events.until((m) => m.type === 'item' && m.conversation === deaf && m.item.kind === 'turn' && m.item.state === 'stopped')
  const handed = await events.until((m) => m.type === 'item' && m.conversation === deaf && m.item.kind === 'me' && m.item.text === 'Use the other file')
  const wentOn = await events.until((m) => m.type === 'item' && m.conversation === deaf && m.item.kind === 'turn' && m.item.id !== cutShort.item.id && m.item.state === 'done', 30000)
  check('"Send now" stops its turn and it goes on with that message', sentNow.status === 204 && handed.item.seq > cutShort.item.seq && wentOn.item.text.includes('Use the other file'), wentOn.item.text)
  check('nothing is left waiting', (await call('GET', `/api/conversations/${deaf}`)).body.conversation.queue.length === 0)

  // ---- an agent that hears him while it works: a message written as it gives its answer, one taken back, one sent now ----
  events.clear()
  const ears = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Hears him' })).body.id
  const inEars = (m) => m.type === 'item' && m.conversation === ears
  const waiting = (text) => (m) => m.type === 'conversation' && m.conversation.id === ears && m.conversation.queue.some((q) => q.text === text)
  await call('POST', `/api/conversations/${ears}/messages`, { text: 'Begin' })
  await events.until((m) => m.type === 'conversation' && m.conversation.id === ears && m.conversation.state === 'working')
  await call('POST', `/api/conversations/${ears}/messages`, { text: 'Never mind this one' })
  const toTakeBack = await events.until(waiting('Never mind this one'))
  await call('POST', `/api/conversations/${ears}/queue/${toTakeBack.conversation.queue[0].id}`)
  await events.until((m) => inEars(m) && m.item.kind === 'turn' && m.item.text.includes('This is the example agent'), 30000)
  await call('POST', `/api/conversations/${ears}/messages`, { text: 'One more thing' })
  const answer = await events.until((m) => inEars(m) && m.item.kind === 'turn' && m.item.state === 'done', 30000)
  const lateMine = await events.until((m) => inEars(m) && m.item.kind === 'me' && m.item.text === 'One more thing', 30000)
  const lateTurn = await events.until((m) => inEars(m) && m.item.kind === 'turn' && m.item.state === 'done' && m.item.id !== answer.item.id, 30000)
  check('a message written as it gives its answer is read after the answer, in a turn of its own', lateMine.item.seq > answer.item.seq && lateTurn.item.seq > lateMine.item.seq && lateTurn.item.text.includes('One more thing') && answer.item.text.includes('This is the example agent'), JSON.stringify([answer.item.seq, lateMine.item.seq, lateTurn.item.seq, lateTurn.item.text]))
  const allEars = await turnsOf(ears)
  check('a message taken back before the agent read it never reaches it', !allEars.some((i) => (i.text || '').includes('Never mind this one')) && (await call('GET', `/api/conversations/${ears}`)).body.conversation.queue.length === 0, JSON.stringify(allEars.map((i) => [i.kind, (i.text || '').slice(0, 40)])))
  check('the conversation reads in the order things happened', JSON.stringify(allEars.filter((i) => i.kind === 'me' || i.kind === 'turn').map((i) => i.kind)) === JSON.stringify(['me', 'turn', 'me', 'turn']), JSON.stringify(allEars.map((i) => i.kind)))
  await sleep(600)
  events.clear()
  await call('POST', `/api/conversations/${ears}/messages`, { text: 'Again' })
  await events.until((m) => inEars(m) && m.item.kind === 'turn' && m.item.steps.length >= 1)
  await call('POST', `/api/conversations/${ears}/messages`, { text: 'Stop that and do this' })
  const toSendNow = await events.until(waiting('Stop that and do this'))
  const nowAsked = await call('POST', `/api/conversations/${ears}/queue/${toSendNow.conversation.queue.find((q) => q.text === 'Stop that and do this').id}?now=true`)
  const cutIn = await events.until((m) => inEars(m) && m.item.kind === 'turn' && m.item.state === 'stopped')
  const nowMine = await events.until((m) => inEars(m) && m.item.kind === 'me' && m.item.text === 'Stop that and do this')
  const nowTurn = await events.until((m) => inEars(m) && m.item.kind === 'turn' && m.item.state === 'done' && m.item.seq > nowMine.item.seq, 30000)
  check('"Send now" on a message the agent has not read stops its turn, and it goes on with that message', nowAsked.status === 204 && nowMine.item.seq > cutIn.item.seq && nowTurn.item.text.includes('Stop that and do this'), nowTurn.item.text)
  check('the message is there once', (await turnsOf(ears)).filter((i) => i.kind === 'me' && i.text === 'Stop that and do this').length === 1)

  // ---- an agent that leaves a command running in the background: its turn is over only when that is, and it goes on by itself ----
  events.clear()
  const behind = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Background' })).body.id
  await call('POST', `/api/conversations/${behind}/messages`, { text: 'Render it in the background' })
  const waitsFor = await events.until((m) => m.type === 'conversation' && m.conversation.id === behind && m.conversation.word === 'Waiting…', 20000)
  check('while a command it started runs in the background, its turn is not over', waitsFor.conversation.state === 'working' && waitsFor.conversation.step === 'Render all shots', JSON.stringify([waitsFor.conversation.state, waitsFor.conversation.step]))
  const midTurn = (await turnsOf(behind)).find((i) => i.kind === 'turn')
  check('it still counts as working there', midTurn.state === 'working' && midTurn.text.includes('The render is running.'), midTurn.state)
  check('its list is read the way the newer tools keep one', midTurn.plan.length === 2 && midTurn.plan[0].text === 'Render all shots' && midTurn.plan[0].state === 'doing' && midTurn.plan[1].state === 'todo', JSON.stringify(midTurn.plan))
  await call('POST', `/api/conversations/${behind}/messages`, { text: 'Make it loud' })
  const loud = await events.until((m) => m.type === 'item' && m.conversation === behind && m.item.kind === 'me' && m.item.text === 'Make it loud', 30000)
  const wentOnAlone = await events.until((m) => m.type === 'item' && m.conversation === behind && m.item.kind === 'turn' && m.item.state === 'done' && m.item.id !== midTurn.id, 30000)
  check('when the command is finished it goes on by itself', wentOnAlone.item.text.includes('The render is finished.'), wentOnAlone.item.text)
  check('a message sent while it waited stands where it was read, and what follows after it', loud.item.seq > midTurn.seq && wentOnAlone.item.seq > loud.item.seq && wentOnAlone.item.text.includes('Make it loud'), wentOnAlone.item.text)
  check('its list is finished, and its tools are no steps', wentOnAlone.item.plan.length === 2 && wentOnAlone.item.plan.every((p) => p.state === 'done') && wentOnAlone.item.steps.every((s) => s.word !== 'Planning…' && !/^Task/.test(s.text || '')), JSON.stringify(wentOnAlone.item.plan))

  // ---- a download: the node puts the copy into the folder of downloads and says where it lies ----
  {
    const putDown = (name, text) => fetch(base + '/api/downloads?name=' + encodeURIComponent(name), { method: 'POST', headers: { 'x-branchy-token': token }, body: text }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))
    const saved1 = await putDown('Step two (narrow).txt', 'one')
    check('a download lands in the folder of downloads under its own name', saved1.status === 200 && saved1.body.name === 'Step two (narrow).txt' && saved1.body.folder === 'downloads' && existsSync(join(downloads, 'Step two (narrow).txt')) && readFileSync(saved1.body.path, 'utf8') === 'one', JSON.stringify(saved1.body))
    const saved2 = await putDown('Step two (narrow).txt', 'two')
    check('a second one of the same name gets a number, the first stays', saved2.status === 200 && saved2.body.name === 'Step two (narrow)-2.txt' && readFileSync(join(downloads, 'Step two (narrow).txt'), 'utf8') === 'one' && readFileSync(saved2.body.path, 'utf8') === 'two', JSON.stringify(saved2.body))
    const climbing = await putDown('..\\..\\outside.txt', 'three')
    check('a name cannot lead out of the folder', climbing.status === 200 && climbing.body.name === 'outside.txt' && existsSync(join(downloads, 'outside.txt')), JSON.stringify(climbing.body))
    const odd = await putDown('con.txt', 'four')
    const bare = await putDown('a:b*c?.txt', 'five')
    check('a name Windows keeps for itself, and signs it does not take, are made harmless', odd.status === 200 && odd.body.name === 'file-con.txt' && bare.status === 200 && bare.body.name === 'abc.txt', JSON.stringify([odd.body, bare.body]))
    let zone = ''
    try { zone = readFileSync(saved1.body.path + ':Zone.Identifier', 'utf8') } catch {}
    check('it is marked as a file that came from outside', zone.includes('ZoneId=3'), zone)
    const unasked = await fetch(base + '/api/downloads?name=x.txt', { method: 'POST', body: 'no' })
    check('without the secret nothing is saved', unasked.status === 401 && !existsSync(join(downloads, 'x.txt')), String(unasked.status))
  }

  // ---- a change too large to read inside a conversation: every file is kept with what was added and taken out ----
  events.clear()
  const big = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Large' })).body.id
  await call('POST', `/api/conversations/${big}/messages`, { text: 'Make a large change' })
  const wrote = await events.until((m) => m.type === 'item' && m.conversation === big && m.item.kind === 'turn' && m.item.state === 'done', 30000)
  const edits = wrote.item.steps.filter((s) => s.lines.length > 0)
  check('a large change is kept file by file', edits.length === 3 && edits[0].added === 358 && edits[0].removed === 0 && edits[1].added === 80 && edits[2].added === 1 && edits[2].removed === 1, JSON.stringify(edits.map((s) => [s.file, s.added, s.removed])))
  check('each with its whole path, the first two under the same folder', edits.every((s) => s.file.includes('/scripts/')) && edits[0].file === edits[2].file && edits[0].file.endsWith('/scripts/make_video.py'), JSON.stringify(edits.map((s) => s.file)))

  // ---- a tool that closes something of its own before it answers: his message is answered all the same ----
  events.clear()
  const cut = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Cut off' })).body.id
  await call('POST', `/api/conversations/${cut}/messages`, { text: 'proceed, restarted' })
  const answeredAfter = await events.until((m) => m.type === 'item' && m.conversation === cut && m.item.kind === 'turn' && m.item.state !== 'working', 30000)
  check('a closing line before the model was heard does not end the turn: the answer comes', answeredAfter.item.state === 'done' && answeredAfter.item.text.includes('The session was restarted'), JSON.stringify([answeredAfter.item.state, answeredAfter.item.text, answeredAfter.item.error]))
  check('and it took as long as the answer did', answeredAfter.item.endedAt - answeredAfter.item.at > 2500, answeredAfter.item.endedAt - answeredAfter.item.at + ' ms')

  events.clear()
  const mute = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Silent' })).body.id
  await call('POST', `/api/conversations/${mute}/messages`, { text: 'stay silent' })
  const noAnswer = await events.until((m) => m.type === 'item' && m.conversation === mute && m.item.kind === 'turn' && m.item.state !== 'working', 30000)
  check('a turn that ends without a word says that it gave no answer', noAnswer.item.state === 'failed' && noAnswer.item.error.startsWith('The agent gave no answer'), JSON.stringify([noAnswer.item.state, noAnswer.item.error]))
  const muteAfter = await events.until((m) => m.type === 'conversation' && m.conversation.id === mute && ['failed', 'replied'].includes(m.conversation.state), 10000)
  check('and the conversation does not say Replied', muteAfter.conversation.state === 'failed' && muteAfter.conversation.last.startsWith('The agent gave no answer'), JSON.stringify([muteAfter.conversation.state, muteAfter.conversation.last]))

  // ---- a lead and its agents: it gives jobs in its answer, is given the reports, and asks him ----
  events.clear()
  const mayUse = [{ model: 'Example agent', account: example.id }, { model: 'Example helper', account: example.id }, { model: 'No such model', account: example.id }]
  const onLead = { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Checkout', group: 'abc123', groupTask: 'lead01', groupAs: 'aa11', brief: 'Checkout\n\nTwo steps.' }
  const leadC = (await call('POST', '/api/conversations', { ...onLead, leads: true, may: mayUse, mayAsk: true })).body
  check('a lead keeps the models it may bring in, and only ones he has', leadC.leads === true && leadC.mayAsk === true && leadC.may.length === 2, JSON.stringify(leadC.may))
  const noTask = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', leads: true, may: mayUse })).body
  check('outside a task nothing leads', noTask.leads === false && noTask.may.length === 0)
  const crewOf = async (id) => (await call('GET', '/api/state')).body.conversations.filter((c) => c.under === id)
  const stateOf = async (id) => (await call('GET', `/api/conversations/${id}`)).body.conversation
  const leadTurn = (test, ms = 60000) => events.until((m) => m.type === 'item' && m.conversation === leadC.id && m.item.kind === 'turn' && m.item.state === 'done' && test(m.item), ms)
  await call('POST', `/api/conversations/${leadC.id}/messages`, { text: 'Build the delivery step' })
  await events.until((m) => m.type === 'conversation' && m.conversation.id === leadC.id && m.conversation.state === 'asks', 30000)
  const ledItems = await turnsOf(leadC.id)
  const offers = ledItems.filter((i) => i.kind === 'offer')
  const firstLed = ledItems.find((i) => i.kind === 'turn')
  check('a lead that asks first waits for his yes for each agent it wants', offers.length === 2 && offers.every((o) => o.answer === 'waiting') && offers[0].model === 'Example agent' && offers[0].why === 'to build the first part' && offers[0].text === 'Build the first part of: Build the delivery step', JSON.stringify(offers))
  check('its jobs are not in what it said', firstLed.text.trim() === 'I split the work between Example agent and Example helper.', JSON.stringify(firstLed.text))
  check('nothing starts before his yes', (await crewOf(leadC.id)).length === 0)
  await call('POST', `/api/conversations/${leadC.id}/offer`, { item: offers[0].id, allow: true })
  const hisCrew = await crewOf(leadC.id)
  check('his yes makes the agent: on the same task, in the lead’s folder, with its job', hisCrew.length === 1 && hisCrew[0].model === 'Example agent' && hisCrew[0].groupTask === 'lead01' && hisCrew[0].folder === leadC.folder && hisCrew[0].job === offers[0].text && hisCrew[0].state === 'working', JSON.stringify(hisCrew))
  const worker = hisCrew[0].id
  check('the lead still waits for the other answer', (await stateOf(leadC.id)).state === 'asks')
  events.clear()
  await call('POST', `/api/conversations/${leadC.id}/offer`, { item: offers[1].id, allow: false })
  const toldNo = await leadTurn((t) => t.id !== firstLed.id)
  check('his no is told to the lead, which goes on by itself', toldNo.item.text.includes('I take note of that') && (await crewOf(leadC.id)).length === 1, toldNo.item.text)
  const gotOne = await leadTurn((t) => t.steps.some((s) => s.word === 'Got'))
  check('when an agent finishes, the lead is given its report and goes on by itself', gotOne.item.steps[0].text === 'Example agent’s result' && gotOne.item.text.includes('I read the report of Example agent. All parts are in.'), JSON.stringify([gotOne.item.steps.map((s) => s.text), gotOne.item.text]))
  check('what the agent answered is its lead’s to read: it does not stand as unread for him', (await stateOf(worker)).state === 'rest', (await stateOf(worker)).state)
  const agentSaid = await turnsOf(worker)
  check('the job stands in the agent’s conversation as the lead’s, and the agent knew who gave it', agentSaid[0].kind === 'me' && agentSaid[0].by === 'Example agent' && agentSaid[0].text === offers[0].text && agentSaid[1].text.includes('Example agent gave me: "Build the first part of: Build the delivery step"'), JSON.stringify(agentSaid.map((i) => [i.kind, i.by, i.text])))
  const gaveSteps = (await turnsOf(leadC.id)).find((i) => i.id === firstLed.id).steps.filter((s) => s.word === 'Gave')
  check('the lead’s turn says what it gave, once', gaveSteps.length === 1 && gaveSteps[0].text === 'Example agent: Build the first part of: Build the delivery step', JSON.stringify(gaveSteps))

  events.clear()
  await call('POST', `/api/conversations/${leadC.id}/messages`, { text: 'Use the new prices' })
  const passed2 = await leadTurn((t) => t.steps.some((s) => s.word === 'Gave'))
  check('a job for an agent it has goes to that agent without asking', passed2.item.steps.some((s) => s.text === 'Example agent: Take this into account: Use the new prices') && (await turnsOf(leadC.id)).filter((i) => i.kind === 'offer').length === 2, JSON.stringify(passed2.item.steps.map((s) => s.text)))
  await leadTurn((t) => t.steps.some((s) => s.word === 'Got'))
  check('and comes back as a report again', (await turnsOf(worker)).filter((i) => i.kind === 'me' && i.by === 'Example agent').length === 2)

  events.clear()
  await call('POST', `/api/conversations/${leadC.id}/messages`, { text: 'I have a question list for you' })
  const asksHim = await events.until((m) => m.type === 'item' && m.conversation === leadC.id && m.item.kind === 'question', 30000)
  await events.until((m) => m.type === 'conversation' && m.conversation.id === leadC.id && m.conversation.state === 'asks', 30000)
  check('a question of a lead waits for him, with the answers to tick and whom it is for', asksHim.item.text === 'Which pages get the new summary?' && asksHim.item.options.length === 4 && asksHim.item.many === true && asksHim.item.for === 'Example agent' && asksHim.item.answer === 'waiting', JSON.stringify(asksHim.item))
  events.clear()
  const saidBack = await call('POST', `/api/conversations/${leadC.id}/reply`, { item: asksHim.item.id, text: 'Cart, Order email' })
  const answeredQ = (await turnsOf(leadC.id))
  check('his answer is his next message to the lead, and the question is answered', saidBack.status === 204 && answeredQ.find((i) => i.id === asksHim.item.id).answer === 'answered' && answeredQ.filter((i) => i.kind === 'me').pop().text === 'Cart, Order email', JSON.stringify(saidBack.body))
  check('a question that is gone is not answered twice', (await call('POST', `/api/conversations/${leadC.id}/reply`, { item: asksHim.item.id, text: 'Again' })).status === 400)
  await leadTurn((t) => t.steps.some((s) => s.word === 'Got'))

  events.clear()
  await call('POST', `/api/conversations/${leadC.id}/messages`, { text: 'One more thing' })
  await leadTurn((t) => t.steps.some((s) => s.word === 'Gave'))
  await events.until((m) => m.type === 'item' && m.conversation === worker && m.item.kind === 'turn' && m.item.state === 'working' && m.item.steps.length >= 1, 30000)
  const stopLead = await call('POST', `/api/conversations/${leadC.id}/stop`)
  await events.until((m) => m.type === 'conversation' && m.conversation.id === worker && m.conversation.state === 'stopped', 30000)
  check('Stop on the lead stops its agents', stopLead.status === 204 && (await stateOf(worker)).state === 'stopped')
  await call('POST', `/api/conversations/${leadC.id}/continue`)
  check('Continue on the lead lets them go on', (await stateOf(worker)).state === 'working' && (await stateOf(leadC.id)).state !== 'working', JSON.stringify([(await stateOf(worker)).state, (await stateOf(leadC.id)).state]))
  events.clear()
  await call('POST', `/api/conversations/${leadC.id}/stop`)
  await events.until((m) => m.type === 'conversation' && m.conversation.id === worker && m.conversation.state === 'stopped', 30000)

  const takenBack = (await call('PATCH', `/api/conversations/${worker}`, { under: '' })).body
  check('he takes an agent from the lead: it stands on its own, and the lead is told with its next turn', takenBack.under === '' && (await stateOf(leadC.id)).notes.some((n) => n.kind === 'moved' && n.who === 'Example agent'), JSON.stringify((await stateOf(leadC.id)).notes))
  const back = (await call('PATCH', `/api/conversations/${worker}`, { under: leadC.id })).body
  check('and puts it under the lead again', back.under === leadC.id)
  const elsewhere = (await call('POST', '/api/conversations', { ...onLead, groupTask: 'other9' })).body
  check('an agent of another task cannot be put under it, nor a lead under itself', (await call('PATCH', `/api/conversations/${elsewhere.id}`, { under: leadC.id })).body.under === '' && (await call('PATCH', `/api/conversations/${leadC.id}`, { under: leadC.id })).body.under === '')

  events.clear()
  const unasked = (await call('POST', '/api/conversations', { ...onLead, groupTask: 'lead02', leads: true, may: [mayUse[1]], mayAsk: false })).body
  await call('POST', `/api/conversations/${unasked.id}/messages`, { text: 'Write the release note' })
  await events.until((m) => m.type === 'item' && m.conversation === unasked.id && m.item.kind === 'turn' && m.item.state === 'done', 30000)
  const freeCrew = await crewOf(unasked.id)
  check('a lead that need not ask brings its agent in at once', freeCrew.length === 1 && freeCrew[0].model === 'Example helper' && (await turnsOf(unasked.id)).every((i) => i.kind !== 'offer'), JSON.stringify(freeCrew.map((c) => c.model)))
  await call('POST', `/api/conversations/${unasked.id}/stop`)
  const freed = (await call('PATCH', `/api/conversations/${unasked.id}`, { offTask: true })).body
  check('a lead that leaves its task leads no more, and its agent stands on its own', freed.leads === false && (await crewOf(unasked.id)).length === 0 && (await stateOf(freeCrew[0].id)).under === '', JSON.stringify([freed.leads, (await stateOf(freeCrew[0].id)).under]))
  await call('DELETE', `/api/conversations/${leadC.id}`)
  check('a lead that is deleted lets its agent go', (await stateOf(worker)).under === '')

  // ---- his skills ----
  events.clear()
  const skill = await call('POST', '/api/skills', { name: 'Release Notes', text: 'Writes what changed for the people who use it.\n\n1. Read the commits since the last release.\n2. One line for each change a person notices.' })
  check('a skill is kept, its name in small letters and dashes', skill.status === 200 && skill.body.name === 'release-notes' && skill.body.id.length > 0 && skill.body.text.startsWith('Writes what changed'), JSON.stringify(skill.body))
  check('the screens are told his skills', (await events.until((m) => m.type === 'skills')).skills.filter((k) => !k.locked).length === 1 && (await call('GET', '/api/state')).body.skills.filter((k) => !k.locked)[0].name === 'release-notes')
  check('a second skill of the same name is not taken', (await call('POST', '/api/skills', { name: 'release-notes', text: 'Another' })).body.error === 'You have a skill /release-notes already.')
  check('nor one named like a command of Branchy, one without a name, one without text', (await call('POST', '/api/skills', { name: 'model', text: 'x' })).status === 400 && (await call('POST', '/api/skills', { name: '123', text: 'x' })).status === 400 && (await call('POST', '/api/skills', { name: 'empty', text: '  ' })).status === 400)
  const changed = await call('POST', '/api/skills', { id: skill.body.id, name: 'release-notes', text: 'Writes the release notes.\n\n1. Read the commits.' })
  check('a skill is changed under its id', changed.status === 200 && changed.body.id === skill.body.id && (await call('GET', '/api/state')).body.skills.filter((k) => !k.locked).length === 1 && (await call('GET', '/api/state')).body.skills.filter((k) => !k.locked)[0].text.startsWith('Writes the release notes.'))
  check('a skill that is gone is not changed', (await call('POST', '/api/skills', { id: 'nothere', name: 'gone', text: 'x' })).body.error === 'That skill is gone.')
  await call('POST', '/api/skills', { name: 'risk-plan', text: 'Says what to test, by risk.' })
  const skilled = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto' })).body.id
  const answerOf = async (conversation, text) => {
    events.clear()
    await call('POST', `/api/conversations/${conversation}/messages`, { text })
    return (await events.until((m) => m.type === 'item' && m.conversation === conversation && m.item.kind === 'turn' && m.item.state === 'done', 40000)).item.text
  }
  const withOne = await answerOf(skilled, '/release-notes for version 4')
  check('a message that begins with a skill’s name takes the skill to the agent', withOne.includes('I was given your skill /release-notes with it.') && withOne.includes('You asked: "/release-notes for version 4"'), withOne)
  check('what he wrote stands in the conversation as he wrote it, without the skill’s text', (await turnsOf(skilled)).find((i) => i.kind === 'me').text === '/release-notes for version 4')
  const withTwo = await answerOf(skilled, '/skill risk-plan /release-notes for the checkout')
  check('"/skill name" does the same, and a message can take more than one', withTwo.includes('I was given your skill /risk-plan and /release-notes with it.'), withTwo)
  const withNone = await answerOf(skilled, 'Tell me about /release-notes, and /nothing')
  check('a skill named later in the message, or one he does not have, takes nothing along', !withNone.includes('I was given your skill'), withNone)
  const drafted = await call('POST', '/api/skills/draft', { model: 'Example agent', account: example.id, name: 'Shop Pages', ask: 'Lay out the pages of a shop' })
  check('a model writes a draft of a skill from his sentence', drafted.status === 200 && drafted.body.name === 'shop-pages' && drafted.body.text.startsWith('Lay out the pages of a shop') && drafted.body.text.includes('The example agent of Branchy Dev wrote this'), JSON.stringify(drafted.body))
  const draftedFrom = await call('POST', '/api/skills/draft', { model: 'Example agent', account: example.id, from: id })
  check('and from one of his conversations, named after it', draftedFrom.status === 200 && draftedFrom.body.name === 'step-two-narrow' && draftedFrom.body.text.includes('Step two, narrow'), JSON.stringify(draftedFrom.body))
  check('a draft is not kept until he saves it', (await call('GET', '/api/state')).body.skills.filter((k) => !k.locked).length === 2)
  check('a draft needs a model, a name and a sentence, or a conversation that is there', (await call('POST', '/api/skills/draft', { model: 'Nobody', account: 'none', name: 'x', ask: 'y' })).status === 400 && (await call('POST', '/api/skills/draft', { model: 'Example agent', account: example.id, ask: 'y' })).status === 400 && (await call('POST', '/api/skills/draft', { model: 'Example agent', account: example.id, name: 'x' })).status === 400 && (await call('POST', '/api/skills/draft', { model: 'Example agent', account: example.id, from: 'nothere' })).status === 400)

  // ---- his kits ----
  const kitAgents = [{ model: 'Example agent', account: example.id, prompt: 'Plan the checkout.\nTwo steps.', effort: 'Max' }, { model: 'Example helper', account: example.id, prompt: 'Write the tests.', effort: 'Low' }]
  events.clear()
  const kit = await call('POST', '/api/kits', { name: 'Checkout crew', what: 'Builds a checkout and tests it.', agents: kitAgents, lead: 0, skills: ['release-notes', 'Risk Plan', 'not-his'], tasks: ['Lay out the two steps', '  ', 'Test the card form'] })
  check('a kit is kept: its agents, who leads, his skills and its tasks', kit.status === 200 && kit.body.id.length > 0 && kit.body.name === 'Checkout crew' && kit.body.agents.length === 2 && kit.body.agents[0].effort === 'Max' && kit.body.agents[1].prompt === 'Write the tests.' && kit.body.lead === 0 && kit.body.tasks.length === 2, JSON.stringify(kit.body))
  check('a skill that is not his is left out of a kit', kit.body.skills.join() === 'release-notes,risk-plan', JSON.stringify(kit.body.skills))
  check('the screens are told his kits', (await events.until((m) => m.type === 'kits')).kits.length === 1 && (await call('GET', '/api/state')).body.kits[0].name === 'Checkout crew')
  check('a kit needs a name', (await call('POST', '/api/kits', { name: '  ', agents: kitAgents })).body.error === 'Give the kit a name.')
  const kitTwice = await call('POST', '/api/kits', { name: 'Twice', agents: [kitAgents[0], { ...kitAgents[0], prompt: 'The second of the same.' }] })
  check('a kit takes the same model twice, each with its own prompt', kitTwice.status === 200 && kitTwice.body.agents.length === 2 && kitTwice.body.agents[0].model === kitTwice.body.agents[1].model && kitTwice.body.agents[1].prompt === 'The second of the same.')
  await call('DELETE', '/api/kits/' + kitTwice.body.id)
  check('an agent of a kit has a model', (await call('POST', '/api/kits', { name: 'No model', agents: [{ model: '', account: example.id, prompt: 'x' }] })).body.error === 'One of the agents has no model.')
  check('a kit takes nine agents', (await call('POST', '/api/kits', { name: 'Ten', agents: Array.from({ length: 10 }, (_, i) => ({ model: 'Model ' + i, account: example.id, prompt: '' })) })).body.error === 'A kit takes 9 agents.')
  await call('POST', '/api/skills', { name: 'third', text: 'A third.' })
  await call('POST', '/api/skills', { name: 'fourth', text: 'A fourth.' })
  check('a kit takes three skills', (await call('POST', '/api/kits', { name: 'Four skills', skills: ['release-notes', 'risk-plan', 'third', 'fourth'] })).body.error === 'A kit takes 3 skills.')
  await call('DELETE', '/api/skills/' + (await call('GET', '/api/state')).body.skills.find((k) => k.name === 'third').id)
  await call('DELETE', '/api/skills/' + (await call('GET', '/api/state')).body.skills.find((k) => k.name === 'fourth').id)
  const kitAlone = await call('POST', '/api/kits', { name: 'Alone', agents: [kitAgents[1]], lead: 0 })
  check('one agent alone leads nobody, and an effort that is none is High', kitAlone.status === 200 && kitAlone.body.lead === -1 && (await call('POST', '/api/kits', { id: kitAlone.body.id, name: 'Alone', agents: [{ ...kitAgents[1], effort: 'Huge' }] })).body.agents[0].effort === 'High', JSON.stringify(kitAlone.body))
  const kitNow = await call('POST', '/api/kits', { id: kit.body.id, name: 'Checkout team', what: kit.body.what, agents: kitAgents, lead: 1, skills: kit.body.skills, tasks: kit.body.tasks })
  check('a kit is changed under its id', kitNow.status === 200 && kitNow.body.id === kit.body.id && kitNow.body.name === 'Checkout team' && kitNow.body.lead === 1 && (await call('GET', '/api/state')).body.kits.length === 2)
  check('a kit that is gone is not changed', (await call('POST', '/api/kits', { id: 'nothere', name: 'Gone' })).body.error === 'That kit is gone.')
  check('a kit is deleted, and not twice', (await call('DELETE', '/api/kits/' + kitAlone.body.id)).status === 204 && (await call('DELETE', '/api/kits/' + kitAlone.body.id)).status === 404 && (await call('GET', '/api/state')).body.kits.length === 1)
  const renamed = await call('POST', '/api/skills', { id: changed.body.id, name: 'whats-new', text: changed.body.text })
  check('a kit follows a skill that got another name', renamed.status === 200 && (await call('GET', '/api/state')).body.kits[0].skills.join() === 'whats-new,risk-plan', JSON.stringify((await call('GET', '/api/state')).body.kits[0].skills))
  await call('POST', '/api/skills', { id: changed.body.id, name: 'release-notes', text: changed.body.text })
  // the agents he has on a task, as a kit would have them
  const onKit = { tool: 'example', mode: 'Auto', title: 'Checkout', group: 'abc123', groupTask: 'kit001', groupAs: 'aa11', brief: 'Checkout' }
  const kitLead = (await call('POST', '/api/conversations', { ...onKit, model: 'Example agent', effort: 'Max', leads: true, may: [], mayAsk: true })).body.id
  const kitHelper = (await call('POST', '/api/conversations', { ...onKit, model: 'Example helper', effort: 'Low' })).body.id
  await answerOf(kitLead, '/risk-plan Plan the checkout.\nTwo steps.')
  await answerOf(kitHelper, 'Write the tests.')
  await answerOf(kitHelper, 'And run them.')
  const fromTask = await call('GET', '/api/kits/from/abc123/kit001')
  check('the agents on a task as a kit: each with its model, its effort and the first thing it was told', fromTask.status === 200 && fromTask.body.agents.length === 2 && fromTask.body.agents[0].model === 'Example agent' && fromTask.body.agents[0].effort === 'Max' && fromTask.body.agents[0].prompt === 'Plan the checkout.\nTwo steps.' && fromTask.body.agents[1].model === 'Example helper' && fromTask.body.agents[1].effort === 'Low' && fromTask.body.agents[1].prompt === 'Write the tests.', JSON.stringify(fromTask.body))
  check('the one that leads there leads the kit, and a skill his message began with is the kit’s', fromTask.body.lead === 0 && fromTask.body.skills.join() === 'risk-plan', JSON.stringify(fromTask.body))

  // ---- a file beside a prompt of a kit ----
  const giveKit = async (name, text) => { const r = await fetch(base + '/api/kits/files?name=' + encodeURIComponent(name), { method: 'POST', headers, body: text }); return { status: r.status, body: await r.json() } }
  const kitFile = await giveKit('brief-notes.md', 'Read me first.')
  check('a file for a kit is kept under an id of the node', kitFile.status === 200 && /^[0-9a-f]{12}$/.test(kitFile.body.id) && kitFile.body.name === 'brief-notes.md' && kitFile.body.size === 14, JSON.stringify(kitFile.body))
  const intoKit = (file) => call('POST', '/api/conversations/' + kitLead + '/files/kit?file=' + encodeURIComponent(file))
  check('a file no kit holds is not given to a conversation', (await intoKit(kitFile.body.id)).status === 400)
  const withFile = await call('POST', '/api/kits', { name: 'With a file', agents: [{ ...kitAgents[0], files: [kitFile.body, kitFile.body] }] })
  const heldFiles = withFile.status === 200 ? withFile.body.agents[0].files : []
  check('a kit holds the file beside a prompt, once', heldFiles.length === 1 && heldFiles[0].id === kitFile.body.id && heldFiles[0].name === 'brief-notes.md' && heldFiles[0].size === 14, JSON.stringify(withFile.body))
  check('a file that is not there is not taken into a kit', (await call('POST', '/api/kits', { name: 'Gone file', agents: [{ ...kitAgents[0], files: [{ id: 'abcdefabcdef', name: 'x.txt', size: 1 }] }] })).status === 400)
  check('a path is not taken for a file of a kit', (await call('POST', '/api/kits', { name: 'A path', agents: [{ ...kitAgents[0], files: [{ id: '../node.db', name: 'x.txt', size: 1 }] }] })).status === 400 && (await intoKit('../node.db')).status === 400)
  const into = await intoKit(kitFile.body.id)
  const readBack = into.status === 200 ? await (await fetch(base + '/api/conversations/' + kitLead + '/file?path=' + encodeURIComponent(into.body.path), { headers })).text() : ''
  check('a file of a kit is put into the folder of the agent it is for', into.status === 200 && into.body.path === '.branchy/files/brief-notes.md' && into.body.size === 14 && readBack === 'Read me first.', JSON.stringify(into.body) + ' ' + readBack)
  await call('DELETE', '/api/kits/' + withFile.body.id)
  check('once its kit is gone a file is given no more', (await intoKit(kitFile.body.id)).status === 400)

  // ---- the folder of a conversation, through the node's addresses (the rules themselves: Branchy.Checks) ----
  const giveFile = async (name, text) => { const r = await fetch(base + '/api/conversations/' + kitLead + '/files?name=' + encodeURIComponent(name), { method: 'POST', headers, body: text }); return { status: r.status, body: await r.json() } }
  const fileOf = (path) => fetch(base + '/api/conversations/' + kitLead + '/file?path=' + encodeURIComponent(path), { headers })
  const hisFile = await giveFile('brief-notes.md', 'A second one.')
  check('a file he gives is kept beside the others, under a name that is free', hisFile.status === 200 && hisFile.body.path === '.branchy/files/brief-notes-2.md' && hisFile.body.size === 13 && (await (await fileOf(hisFile.body.path)).text()) === 'A second one.', JSON.stringify(hisFile.body))
  const listed = await call('GET', '/api/conversations/' + kitLead + '/folder?path=' + encodeURIComponent('.branchy/files'))
  check('the list of a folder names what lies there', listed.status === 200 && listed.body.folder.endsWith('/.branchy/files') && listed.body.entries.map((e) => e.name).join() === 'brief-notes-2.md,brief-notes.md'
    && listed.body.entries[0].size === 13 && listed.body.entries[0].folder === false && listed.body.entries[0].changedAt > 0, JSON.stringify(listed.body))
  const whole = await call('GET', '/api/conversations/' + kitLead + '/folder')
  check('without a path it is the conversation’s own folder', whole.status === 200 && whole.body.entries.some((e) => e.name === '.branchy' && e.folder === true), JSON.stringify(whole.body))
  const newName = await call('POST', '/api/conversations/' + kitLead + '/rename-file', { path: hisFile.body.path, name: 'second notes.md' })
  check('a file gets another name where it lies', newName.status === 200 && newName.body.path === '.branchy/files/second-notes.md' && newName.body.name === 'second-notes.md' && (await fileOf(newName.body.path)).status === 200 && (await fileOf(hisFile.body.path)).status === 404, JSON.stringify(newName.body))
  check('not the name of a file that is there already', (await call('POST', '/api/conversations/' + kitLead + '/rename-file', { path: '.branchy/files/second-notes.md', name: 'brief-notes.md' })).status === 400)
  check('a path that climbs out of a folder is refused', (await fileOf('../../etc/hostname')).status === 400 && (await call('GET', '/api/conversations/' + kitLead + '/folder?path=' + encodeURIComponent('..'))).status === 400)
  check('what is not there is neither read nor opened', (await fileOf('nowhere.txt')).status === 404 && (await call('POST', '/api/conversations/' + kitLead + '/open', { path: 'nowhere.txt', how: 'open' })).status === 404)
  check('nothing is kept of it, and a task without agents gives nothing', (await call('GET', '/api/state')).body.kits.length === 1 && (await call('GET', '/api/kits/from/abc123/nothere')).status === 404)
  const dropped = await call('DELETE', '/api/skills/' + changed.body.id)
  check('a skill is deleted, and a message with its name is then an ordinary one', dropped.status === 204 && (await call('GET', '/api/state')).body.skills.filter((k) => !k.locked).length === 1 && !(await answerOf(skilled, '/release-notes once more')).includes('I was hisFile your skill'))
  check('a skill that is gone is not deleted twice', (await call('DELETE', '/api/skills/' + changed.body.id)).status === 404)
  check('a kit loses a skill that was deleted', (await call('GET', '/api/state')).body.kits[0].skills.join() === 'risk-plan')

  // ---- whose a skill, a kit and a subscription is: each account has its own (his words of 13 December 2026) ----
  {
  const given = 'I was given your skill'
  const anaStyle = await call('POST', '/api/skills', { name: 'ana-style', text: 'Ana writes it short.', owner: 'aa11' })
  const anaHouse = await call('POST', '/api/skills', { name: 'house-style', text: 'Ana keeps it plain.', owner: 'aa11' })
  const benHouse = await call('POST', '/api/skills', { name: 'house-style', text: 'Ben keeps it long.', owner: 'bb22' })
  check('a skill keeps the account that made it, and two accounts can each have one of the same name', anaStyle.body.owner === 'aa11' && anaHouse.status === 200 && benHouse.status === 200 && benHouse.body.owner === 'bb22' && anaHouse.body.id !== benHouse.body.id, JSON.stringify([anaStyle.body, anaHouse.body, benHouse.body]))
  check('one account does not change the skill of the other', (await call('POST', '/api/skills', { id: anaStyle.body.id, name: 'ana-style', text: 'Taken.', owner: 'bb22' })).body.error === 'That skill is gone.')
  const talk = async (owner, more) => (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', owner, ...more })).body
  const anaTalk = await talk('aa11')
  const benTalk = await talk('bb22')
  const anaSaid = await answerOf(anaTalk.id, '/ana-style say hello')
  const benSaid = await answerOf(benTalk.id, '/ana-style say hello')
  const benOwn = await answerOf(benTalk.id, '/house-style say hello')
  const benEarly = await answerOf(benTalk.id, '/risk-plan say hello')
  check('a message takes a skill of the account whose conversation it is', anaSaid.includes(given + ' /ana-style with it.') && benOwn.includes(given + ' /house-style with it.'), anaSaid + ' | ' + benOwn)
  check('and never one of the account beside it, nor one from before that nobody took', !benSaid.includes(given) && !benEarly.includes(given), benSaid + ' | ' + benEarly)

  const crew = (owner, skills) => call('POST', '/api/kits', { name: 'Crew', agents: kitAgents, skills, owner })
  const anaKit = await crew('aa11', ['ana-style', 'house-style', 'risk-plan'])
  const benKit = await crew('bb22', ['ana-style', 'house-style'])
  check('a kit keeps its account and names the skills of that account only', anaKit.body.owner === 'aa11' && anaKit.body.skills.join() === 'ana-style,house-style' && benKit.body.owner === 'bb22' && benKit.body.skills.join() === 'house-style', JSON.stringify([anaKit.body, benKit.body]))
  check('one account does not change the kit of the other', (await call('POST', '/api/kits', { id: anaKit.body.id, name: 'Taken', owner: 'bb22' })).body.error === 'That kit is gone.')
  await call('POST', '/api/skills', { id: benHouse.body.id, name: 'ben-style', text: benHouse.body.text, owner: 'bb22' })
  const kitsNow = (await call('GET', '/api/state')).body.kits
  check('a skill that gets another name is followed by the kits of its account alone', kitsNow.find((k) => k.id === benKit.body.id).skills.join() === 'ben-style' && kitsNow.find((k) => k.id === anaKit.body.id).skills.join() === 'ana-style,house-style', JSON.stringify(kitsNow.map((k) => k.skills)))
  const fromAna = await call('GET', '/api/kits/from/abc123/kit001?owner=aa11')
  const fromBen = await call('GET', '/api/kits/from/abc123/kit001?owner=bb22')
  check('a kit from a task is made of the agents the account has there, and of nobody else’s', fromAna.status === 200 && fromAna.body.agents.length === 2 && fromBen.status === 404, JSON.stringify([fromAna.status, fromBen.status]))

  // Subscriptions. (The made-up maker's tool, so nothing here signs in anywhere.)
  const subs = async () => (await call('GET', '/api/state')).body.subscriptions
  const seenBy = (list, owner) => list.filter((x) => x.kind === 'local' || x.kind === 'example' || (x.owner || '') === owner)
  const anaSub = { ...example, id: 'anasub1', kind: 'subscription', name: 'Of Ana', models: [...example.models, { ...example.models[0], name: 'Ana only' }] }
  const first = await subs()
  await call('PUT', '/api/subscriptions?owner=aa11', [...seenBy(first, 'aa11'), anaSub])
  const withAna = await subs()
  check('a subscription an account adds is its own', withAna.length === first.length + 1 && withAna.find((x) => x.id === 'anasub1').owner === 'aa11', JSON.stringify(withAna.map((x) => x.id + ':' + x.owner)))
  await call('PUT', '/api/subscriptions?owner=bb22', [...seenBy(withAna, 'bb22'), { ...anaSub, name: 'Taken' }, { ...anaSub, id: 'bensub1', owner: 'aa11', name: 'Of Ben', models: example.models }])
  const withBen = await subs()
  check('the list of one account leaves what the other has, whatever it says', withBen.find((x) => x.id === 'anasub1').owner === 'aa11' && withBen.find((x) => x.id === 'anasub1').name === 'Of Ana' && withBen.find((x) => x.id === 'bensub1').owner === 'bb22' && withBen.length === withAna.length + 1, JSON.stringify(withBen.map((x) => x.id + ':' + x.owner + ':' + x.name)))
  check('what is the computer’s stays nobody’s and is there once', withBen.filter((x) => x.kind === 'example').length === 1 && !withBen.find((x) => x.kind === 'example').owner)
  const onAna = await talk('aa11', { model: 'Ana only', account: 'anasub1' })
  const benTries = await talk('bb22', { account: 'anasub1' })
  check('a conversation works on a subscription of its account', onAna.account === 'anasub1' && onAna.model === 'Ana only', JSON.stringify(onAna))
  check('and is not put on one of the account beside it', benTries.account !== 'anasub1' && benTries.account.length > 0, benTries.account)
  const benModel = await call('PATCH', `/api/conversations/${benTalk.id}`, { model: 'Ana only', account: 'anasub1' })
  check('nor moved to a model of the account beside it', benModel.body.account !== 'anasub1' && benModel.body.model === 'Example agent', JSON.stringify([benModel.body.account, benModel.body.model]))

  // What is from before: a skill, a kit and a sign-in that name no account, and a conversation that began on that sign-in.
  await call('PUT', '/api/subscriptions', [...(await subs()).filter((x) => !x.owner), { ...anaSub, id: 'foundsub', name: 'Found here', models: example.models }])
  const early = await talk('bb22', { account: 'foundsub' })
  check('a sign-in nobody took yet can be worked on', early.account === 'foundsub', early.account)
  const tookAll = await call('POST', '/api/owned/take', { owner: 'aa11' })
  const owned = (await call('GET', '/api/state')).body
  check('the skills, kits and sign-ins from before go to the account that takes them', tookAll.body.skills === 1 && tookAll.body.kits === 1 && tookAll.body.subscriptions === 1 && owned.skills.find((k) => k.name === 'risk-plan').owner === 'aa11' && owned.kits.find((k) => k.name === 'Checkout team').owner === 'aa11' && owned.subscriptions.find((x) => x.id === 'foundsub').owner === 'aa11', JSON.stringify(tookAll.body))
  check('the kit from before keeps its skill, and the skills of Branchy and the computer’s subscriptions stay nobody’s', owned.kits.find((k) => k.name === 'Checkout team').skills.join() === 'risk-plan' && owned.skills.filter((k) => k.locked).every((k) => !k.owner) && !owned.subscriptions.find((x) => x.kind === 'example').owner)
  check('a second time nothing is left of them to take', JSON.stringify((({ skills, kits, subscriptions }) => [skills, kits, subscriptions])((await call('POST', '/api/owned/take', { owner: 'bb22' })).body)) === '[0,0,0]')
  const anaEarly = await answerOf(anaTalk.id, '/risk-plan say hello')
  check('and are that account’s from then on', anaEarly.includes(given + ' /risk-plan with it.'), anaEarly)
  const refused = await call('POST', `/api/conversations/${early.id}/messages`, { text: 'Hello' })
  check('a conversation that stands on a subscription of another account starts nothing and says so', refused.status === 400 && refused.body.error === 'This conversation’s subscription belongs to another account on this computer. Choose a model of your own.'.replace('’', "'") && (await turnsOf(early.id)).length === 0, JSON.stringify(refused.body))

  // Taken away again: what follows counts his skills, his kits and the subscriptions of a new node.
  for (const gone of [anaTalk.id, benTalk.id, onAna.id, benTries.id, early.id]) await call('DELETE', '/api/conversations/' + gone)
  for (const made of (await call('GET', '/api/state')).body.skills.filter((k) => ['ana-style', 'house-style', 'ben-style'].includes(k.name))) await call('DELETE', '/api/skills/' + made.id)
  for (const made of [anaKit.body.id, benKit.body.id]) await call('DELETE', '/api/kits/' + made)
  await call('PUT', '/api/subscriptions?owner=aa11', seenBy(await subs(), 'aa11').filter((x) => !['anasub1', 'foundsub'].includes(x.id)))
  await call('PUT', '/api/subscriptions?owner=bb22', seenBy(await subs(), 'bb22').filter((x) => x.id !== 'bensub1'))
  const tidy = (await call('GET', '/api/state')).body
  check('each account takes its own away again, and the rest is as it was', tidy.subscriptions.length === first.length && tidy.skills.filter((k) => !k.locked).length === 1 && tidy.kits.length === 1, JSON.stringify([tidy.subscriptions.map((x) => x.id), tidy.kits.length]))
  }

  // ---- the studio of a conversation, through the node's addresses (the rules themselves: Branchy.Checks) ----
  // Its folder is one this check makes up in the Linux side's /tmp, and removes again.
  const room = 'branchy-check-' + Math.random().toString(36).slice(2, 10)
  const drawn = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Draws', folder: '/tmp/' + room })).body.id
  const studioOf = (conversation) => call('GET', '/api/conversations/' + conversation + '/studio')
  const studiosNow = async () => (await call('GET', '/api/state')).body.studios
  const lying = (studio) => studio.things.filter((t) => t.lies && !t.off).map((t) => t.path + '@' + t.x + ',' + t.y).join(' ')
  const giveTo = async (name, text) => (await (await fetch(base + '/api/conversations/' + drawn + '/files?name=' + encodeURIComponent(name), { method: 'POST', headers, body: text })).json()).path
  // His message with a file, until the agent has answered and the studio was looked at again.
  const sendTo = async (text, files, things) => {
    events.clear()
    await call('POST', '/api/conversations/' + drawn + '/messages', { text, files })
    let began = false
    await events.until((m) => { if (m.type !== 'conversation' || m.conversation.id !== drawn) return false; if (m.conversation.state === 'working') began = true; return began && m.conversation.state !== 'working' }, 30000)
    if (things !== undefined) await events.until((m) => m.type === 'studios' && m.studios.some((s) => s.conversation === drawn && s.things.length === things))
  }
  check('a conversation has no studio until he makes one', (await studioOf(drawn)).status === 404 && (await studiosNow()).length === 0)
  const shot = await giveTo('first shot.png', 'a picture')
  events.clear()
  const madeStudio = await call('POST', '/api/conversations/' + drawn + '/studio')
  check('one call makes it; a file that no message of his carried yet is not on it', madeStudio.status === 200 && madeStudio.body.conversation === drawn && madeStudio.body.at > 0 && madeStudio.body.things.length === 0, JSON.stringify(madeStudio.body))
  check('the screens are told his studios', (await events.until((m) => m.type === 'studios')).studios.length === 1 && (await studiosNow())[0].conversation === drawn)
  check('a conversation that is not there, or is the work on a task, gets none', (await call('POST', '/api/conversations/nothere/studio')).body.error === 'That conversation is gone.' && (await call('POST', '/api/conversations/' + kitLead + '/studio')).body.error === 'The studio of a task is not built yet.')
  await sendTo('Look at this picture', [shot], 1)
  const withShot = await studioOf(drawn)
  check('what he gives the conversation lies on its studio, at the first place', withShot.status === 200 && lying(withShot.body) === '.branchy/files/first-shot.png@40,96', JSON.stringify(withShot.body))
  const plan = await giveTo('plan.pdf', 'a plan')
  await sendTo('And at this plan', [plan], 2)
  check('the next file lies beside it', lying((await studioOf(drawn)).body) === '.branchy/files/first-shot.png@40,96 .branchy/files/plan.pdf@292,96', JSON.stringify((await studioOf(drawn)).body))
  events.clear()
  const dragged = await call('PATCH', '/api/conversations/' + drawn + '/studio', { places: [{ path: shot, x: 640, y: 380 }] })
  check('a thing he dragged is kept where he put it, and the screens are told', dragged.status === 200 && lying(dragged.body) === '.branchy/files/first-shot.png@640,380 .branchy/files/plan.pdf@292,96' && lying((await events.until((m) => m.type === 'studios')).studios[0]) === lying(dragged.body) && lying((await studiosNow())[0]) === lying(dragged.body), JSON.stringify(dragged.body))
  const astray = await call('PATCH', '/api/conversations/' + drawn + '/studio', { places: [{ path: plan, x: 1, y: 1 }, { path: '../../etc/hostname', x: 2, y: 2 }] })
  check('a path that is no thing of the studio is refused, and nothing is moved', astray.status === 400 && astray.body.error === 'That is not on this studio.' && lying((await studioOf(drawn)).body) === lying(dragged.body), JSON.stringify(astray.body))
  check('nor a place that is none', (await call('PATCH', '/api/conversations/' + drawn + '/studio', { places: [{ path: plan, y: 1 }] })).body.error === 'That is not on this studio.' && lying((await studioOf(drawn)).body) === lying(dragged.body))
  await sendTo('Make a large change', [])
  check('a file the made-up agent only says it wrote is not on the studio: no file lies there', lying((await studioOf(drawn)).body) === lying(dragged.body), JSON.stringify((await studioOf(drawn)).body))
  const againStudio = await call('POST', '/api/conversations/' + drawn + '/studio')
  check('a conversation that has a studio keeps it', againStudio.status === 200 && againStudio.body.at === madeStudio.body.at && lying(againStudio.body) === lying(dragged.body) && (await studiosNow()).length === 1)
  // His notes, and removing things.
  const notesAt = '/api/conversations/' + drawn + '/studio/notes'
  const offAt = '/api/conversations/' + drawn + '/studio/remove'
  const notesOf = (studio) => studio.notes.map((n) => n.text + '@' + n.x + ',' + n.y + ' ' + n.w + 'x' + n.h).join(' | ')
  events.clear()
  const noted = await call('POST', notesAt, { text: ' Under the form. ', x: 394, y: 320, w: 170, h: 76 })
  check('a note he wrote is kept with the studio, the answer names it, and the screens are told', noted.status === 200 && /^[0-9a-f]{12}$/.test(noted.body.note) && noted.body.studio.notes[0].id === noted.body.note && notesOf(noted.body.studio) === 'Under the form.@394,320 170x76'
    && notesOf((await events.until((m) => m.type === 'studios')).studios[0]) === notesOf(noted.body.studio) && notesOf((await studiosNow())[0]) === notesOf(noted.body.studio), JSON.stringify(noted.body))
  check('a note without words is not kept, nor one that is too long', (await call('POST', notesAt, { text: '  ', x: 1, y: 1 })).body.error === 'A note without words is not kept.' && (await call('POST', notesAt, { text: 'a'.repeat(2001), x: 1, y: 1 })).body.error === 'A note takes up to 2,000 characters.' && (await studioOf(drawn)).body.notes.length === 1)
  const rewritten = await call('PATCH', notesAt + '/' + noted.body.note, { text: 'Under the form, on a phone.', h: 96 })
  check('he writes in it again', rewritten.status === 200 && notesOf(rewritten.body) === 'Under the form, on a phone.@394,320 170x96', JSON.stringify(rewritten.body))
  check('a note that is not there is not written in', (await call('PATCH', notesAt + '/nothere', { text: 'x' })).body.error === 'That is not on this studio.' && (await call('PATCH', notesAt + '/' + encodeURIComponent('../studio'), { text: 'x' })).status >= 400)
  const notePut = await call('PATCH', '/api/conversations/' + drawn + '/studio', { places: [{ note: noted.body.note, x: 700, y: 60 }] })
  check('a note is dragged like any thing', notePut.status === 200 && notesOf(notePut.body) === 'Under the form, on a phone.@700,60 170x96' && lying(notePut.body) === lying(dragged.body), JSON.stringify(notePut.body))
  const passing = await call('POST', notesAt, { text: 'Goes again', x: 10, y: 10 })
  events.clear()
  const tookOff = await call('POST', offAt, { paths: [plan], notes: [passing.body.note] })
  check('a file and a note are removed on the studio, and the screens are told', tookOff.status === 200 && lying(tookOff.body) === '.branchy/files/first-shot.png@640,380' && notesOf(tookOff.body) === notesOf(notePut.body)
    && lying((await events.until((m) => m.type === 'studios')).studios[0]) === lying(tookOff.body), JSON.stringify(tookOff.body))
  const roomAt = String.raw`\\wsl.localhost\Ubuntu\tmp` + '/' + room
  check('the file leaves the folder and lies in .branchy/removed there: nothing is deleted', (await fetch(base + '/api/conversations/' + drawn + '/file?path=' + encodeURIComponent(plan), { headers })).status === 404
    && readdirSync(roomAt + '/.branchy/removed').filter((n) => n.endsWith(' plan.pdf')).length === 1)
  check('what he removed does not come back when the studio is looked at again, and when it is made again', lying((await studioOf(drawn)).body) === lying(tookOff.body) && lying((await call('POST', '/api/conversations/' + drawn + '/studio')).body) === lying(tookOff.body) && lying((await studiosNow())[0]) === lying(tookOff.body))
  const offAstray = await call('POST', offAt, { paths: [shot, '../../etc/hostname'], notes: [noted.body.note] })
  check('a path that is no thing of the studio is refused, and nothing is removed', offAstray.status === 400 && offAstray.body.error === 'That is not on this studio.' && lying((await studioOf(drawn)).body) === lying(tookOff.body) && notesOf((await studioOf(drawn)).body) === notesOf(notePut.body), JSON.stringify(offAstray.body))
  check('what is removed is neither removed twice nor moved, and a note that is gone is not written in', (await call('POST', offAt, { paths: [plan] })).body.error === 'That is not on this studio.' && (await call('PATCH', '/api/conversations/' + drawn + '/studio', { places: [{ path: plan, x: 1, y: 1 }] })).body.error === 'That is not on this studio.'
    && (await call('PATCH', notesAt + '/' + passing.body.note, { text: 'x' })).body.error === 'That is not on this studio.')
  const planAgain = await giveTo('plan.pdf', 'a plan, again')
  await sendTo('Look at the plan once more', [planAgain])
  const backOn = await events.until((m) => m.type === 'studios' && m.studios.some((k) => k.conversation === drawn && k.things.some((t) => t.path === plan && !t.off)))
  check('a file of that name he gives again lies on the studio, at a free place', planAgain === plan && lying(backOn.studios.find((k) => k.conversation === drawn)) === '.branchy/files/first-shot.png@640,380 .branchy/files/plan.pdf@40,96', JSON.stringify(backOn.studios))
  const brief = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Short-lived, with a studio', folder: '/tmp/' + room })).body.id
  const other = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Loses its studio', folder: '/tmp/' + room })).body.id
  await call('POST', '/api/conversations/' + brief + '/studio')
  await call('POST', '/api/conversations/' + other + '/studio')
  check('a studio is taken away, and not twice', (await studiosNow()).length === 3 && (await call('DELETE', '/api/conversations/' + other + '/studio')).status === 204 && (await call('DELETE', '/api/conversations/' + other + '/studio')).status === 404 && (await studioOf(other)).status === 404 && (await studiosNow()).length === 2)
  check('without a studio there is nothing to drag', (await call('PATCH', '/api/conversations/' + other + '/studio', { places: [] })).body.error === 'This conversation has no studio.')
  await call('DELETE', '/api/conversations/' + brief)
  check('a studio goes with its conversation', (await studiosNow()).length === 1 && (await studiosNow())[0].conversation === drawn && (await studioOf(brief)).status === 404)
  const stillThere = await fetch(base + '/api/conversations/' + drawn + '/file?path=' + encodeURIComponent(shot), { headers })
  check('the files stay in the folder', stillThere.status === 200 && (await stillThere.text()) === 'a picture')
  // A studio is the conversation's folder to look at, level by level: what lies in the folder lies on it, a
  // folder is a thing, and a file he drops goes into the folder he looks at.
  const dropAt = '/api/conversations/' + drawn + '/studio/files'
  const dropOn = async (name, level, x, y, text) => { const r = await fetch(base + dropAt + '?name=' + encodeURIComponent(name) + '&level=' + encodeURIComponent(level) + (x === undefined ? '' : '&x=' + x + '&y=' + y), { method: 'POST', headers, body: text }); return { status: r.status, body: await r.json() } }
  const thingOf = (studio, path) => studio.things.find((t) => t.path === path)
  const sketch = await dropOn('sketch one.png', '', 900, 500, 'a sketch')
  check('a file he drops onto the studio goes into the folder under a safe name and lies where he dropped it', sketch.status === 200 && sketch.body.path === 'sketch-one.png' && lying(sketch.body.studio).includes('sketch-one.png@900,500')
    && (await (await fetch(base + '/api/conversations/' + drawn + '/file?path=sketch-one.png', { headers })).text()) === 'a sketch', JSON.stringify(sketch.body))
  check('a file of that name is not written over', (await dropOn('sketch one.png', '', 10, 10, 'another')).body.path === 'sketch-one-2.png' && (await (await fetch(base + '/api/conversations/' + drawn + '/file?path=sketch-one.png', { headers })).text()) === 'a sketch')
  // A folder with a file, made beside the node the way a script of the agent makes one.
  const inRoom = String.raw`\\wsl.localhost\Ubuntu\tmp` + '/' + room
  mkdirSync(inRoom + '/renders/.cache', { recursive: true })
  writeFileSync(inRoom + '/renders/frame.png', 'a frame')
  writeFileSync(inRoom + '/renders/.cache/x.bin', 'hidden')
  const top = (await studioOf(drawn)).body
  const renders = thingOf(top, 'renders')
  check('a folder in it is a thing of the studio, with how many things it holds', !!renders && renders.folder === true && renders.holds === 1 && renders.lies && (renders.in || '') === '' && !thingOf(top, 'renders/frame.png'), JSON.stringify(top.things))
  const inside = await call('GET', '/api/conversations/' + drawn + '/studio?level=renders')
  const frame = inside.status === 200 ? thingOf(inside.body, 'renders/frame.png') : null
  check('looked at in that folder, its files lie there, the first at the first place; a hidden folder does not', !!frame && frame.in === 'renders' && frame.lies && frame.x === 40 && frame.y === 96 && frame.changed > 0 && !inside.body.things.some((t) => t.path.includes('.cache')), JSON.stringify(inside.body.things))
  const secondIn = await dropOn('second frame.png', 'renders', 700, 300, 'a second frame')
  check('a file dropped while he looks at a folder goes into that folder', secondIn.status === 200 && secondIn.body.path === 'renders/second-frame.png' && thingOf(secondIn.body.studio, 'renders/second-frame.png').in === 'renders' && thingOf(secondIn.body.studio, 'renders/second-frame.png').x === 700
    && thingOf((await studioOf(drawn)).body, 'renders').holds === 2, JSON.stringify(secondIn.body))
  check('a folder that climbs out, is hidden or is not there is not looked at, and takes no file', (await call('GET', '/api/conversations/' + drawn + '/studio?level=' + encodeURIComponent('..'))).body.error === 'That folder is not on this studio.'
    && (await call('GET', '/api/conversations/' + drawn + '/studio?level=.branchy')).body.error === 'That folder is not on this studio.'
    && (await dropOn('x.png', '../..', 1, 1, 'x')).body.error === 'That folder is not on this studio.' && (await dropOn('x.png', 'nowhere', 1, 1, 'x')).body.error === 'That folder is not there.'
    && (await dropOn('x.png', '', 1, 1, 'x')).status === 200 && (await call('POST', '/api/conversations/' + other + '/studio/files?name=x.png', {})).body.error === 'This conversation has no studio.')
  rmSync(inRoom + '/renders/frame.png')
  const afterGone = (await call('GET', '/api/conversations/' + drawn + '/studio?level=renders')).body
  check('a file that is gone from the folder lies on the studio no longer, and what lies on another level stays', !thingOf(afterGone, 'renders/frame.png')?.lies && thingOf(afterGone, 'renders/second-frame.png').lies && thingOf(afterGone, 'sketch-one.png').lies && thingOf((await studioOf(drawn)).body, 'renders').holds === 1, JSON.stringify(afterGone.things))
  // What he does to a thing on the studio is done to its file: into a folder, another name, out of the folder.
  const intoAt = '/api/conversations/' + drawn + '/studio/into'
  const nameAt = '/api/conversations/' + drawn + '/studio/name'
  const fileText = async (path) => { const r = await fetch(base + '/api/conversations/' + drawn + '/file?path=' + encodeURIComponent(path), { headers }); return r.status === 200 ? await r.text() : r.status }
  events.clear()
  const putIn = await call('POST', intoAt, { paths: ['sketch-one.png'], to: 'renders' })
  check('a thing he drags onto a folder goes into that folder, and the screens are told', putIn.status === 200 && thingOf(putIn.body, 'renders/sketch-one.png')?.in === 'renders' && !thingOf(putIn.body, 'sketch-one.png')
    && (await fileText('renders/sketch-one.png')) === 'a sketch' && (await fileText('sketch-one.png')) === 404 && !!(await events.until((m) => m.type === 'studios')), JSON.stringify(putIn.body))
  await dropOn('sketch one.png', '', 5, 5, 'a third')
  check('not where a thing of that name lies, not into itself, not what is no thing of the studio, not into a level that is none; and nothing moves',
    (await call('POST', intoAt, { paths: ['sketch-one.png'], to: 'renders' })).body.error === 'sketch-one.png is in that folder already.' && (await call('POST', intoAt, { paths: ['renders'], to: 'renders' })).body.error === 'A folder cannot be put into itself.'
    && (await call('POST', intoAt, { paths: ['../../etc/hostname'], to: 'renders' })).body.error === 'That is not on this studio.' && (await call('POST', intoAt, { paths: ['sketch-one.png'], to: '../..' })).body.error === 'That folder is not on this studio.'
    && (await fileText('sketch-one.png')) === 'a third' && (await fileText('renders/sketch-one.png')) === 'a sketch')
  const calledAnew = await call('POST', nameAt, { path: 'renders/sketch-one.png', name: ' First sketch.png ' })
  check('a thing gets another name and stays where it lies', calledAnew.status === 200 && calledAnew.body.path === 'renders/First sketch.png' && (await fileText('renders/First sketch.png')) === 'a sketch' && (await fileText('renders/sketch-one.png')) === 404
    && thingOf(calledAnew.body.studio, 'renders/First sketch.png')?.x === thingOf(putIn.body, 'renders/sketch-one.png').x, JSON.stringify(calledAnew.body))
  const nameRule = 'A name takes letters, digits, dots, underscores, spaces and dashes, and does not begin with a dot.'
  check('a name that is none is refused, and one that is taken', (await call('POST', nameAt, { path: 'renders/First sketch.png', name: '../up.png' })).body.error === nameRule && (await call('POST', nameAt, { path: 'renders/First sketch.png', name: '.env' })).body.error === nameRule
    && (await call('POST', nameAt, { path: 'renders/First sketch.png', name: 'second-frame.png' })).body.error === 'A thing with that name is there already.' && (await fileText('renders/First sketch.png')) === 'a sketch')
  const folderGone = await call('POST', offAt, { paths: ['renders'] })
  const binned = readdirSync(roomAt + '/.branchy/removed').find((n) => n.endsWith(' renders'))
  check('a folder he removes leaves the folder with what lies in it, and nothing is deleted', folderGone.status === 200 && !folderGone.body.things.some((t) => t.path.startsWith('renders')) && (await fileText('renders/First sketch.png')) === 404
    && !!binned && existsSync(roomAt + '/.branchy/removed/' + binned + '/First sketch.png') && !(await studioOf(drawn)).body.things.some((t) => t.path.includes('.branchy/removed')), JSON.stringify(folderGone.body))
  // What lies on it at the end of these cases: the node must hand out the same after it started again.
  const studioEnd = (await studioOf(drawn)).body
  // The folder this check made, and only that one: its name was made up above.
  try { if (/^branchy-check-[a-z0-9]{1,8}$/.test(room)) rmSync(String.raw`\\wsl.localhost\Ubuntu\tmp` + '/' + room, { recursive: true, force: true }) } catch {}

  // ---- the skills that come with Branchy: locked, used like his own, and /make-skill has an agent write one ----
  const ours = (await call('GET', '/api/state')).body.skills.filter((k) => k.locked)
  check('Branchy brings its own skills, locked, /make-skill among them', ours.length === 24 && ours.some((k) => k.name === 'make-skill') && ours.some((k) => k.name === 'test-plan') && ['deslop', 'thermo-nuclear-code-quality-review', 'oxlint-config', 'improve-codebase-architecture', 'grill-me', 'create-verification-skill', 'impeccable', 'better-interface', 'emil-design-eng'].every((name) => ours.some((k) => k.name === name && k.text.includes('THIRD-PARTY-NOTICES.md'))) && ours.every((k) => k.id.startsWith('branchy-') && k.text.length > 0), JSON.stringify(ours.map((k) => k.name)))
  const lockedId = ours.find((k) => k.name === 'make-skill').id
  check('a skill of Branchy is not changed', (await call('POST', '/api/skills', { id: lockedId, name: 'make-skill', text: 'Mine now' })).body.error === 'That skill comes with Branchy and cannot be changed.')
  check('nor deleted', (await call('DELETE', '/api/skills/' + lockedId)).status === 404 && (await call('GET', '/api/state')).body.skills.some((k) => k.id === lockedId))
  check('and none of his is called like one of them', (await call('POST', '/api/skills', { name: 'make-skill', text: 'x' })).body.error === '/make-skill is a skill of Branchy. Give yours another name.')
  const withOurs = await answerOf(skilled, '/test-plan for the checkout')
  check('a skill of Branchy goes to the agent like one of his', withOurs.includes('I was given your skill /test-plan with it.'), withOurs)
  const madeOne = await answerOf(skilled, '/make-skill the way we tested here')
  const madeKept = (await call('GET', '/api/state')).body.skills.find((k) => k.name === 'example-skill')
  check('/make-skill: the skill the agent closes with is kept as his, and Branchy says so in its place', madeOne.includes('Branchy kept this as your skill /example-skill. It is in Market, Skills.') && !madeOne.includes('```') && !!madeKept && !madeKept.locked && madeKept.text.startsWith('Does the work the way') && madeKept.text.includes('3. Make one edit.'), madeOne + ' | ' + JSON.stringify(madeKept))
  const madeTwo = await answerOf(skilled, '/make-skill again')
  check('a second one of the same name gets a letter behind it', madeTwo.includes('your skill /example-skill-b.') && (await call('GET', '/api/state')).body.skills.some((k) => k.name === 'example-skill-b'), madeTwo)
  for (const made of (await call('GET', '/api/state')).body.skills.filter((k) => k.name.startsWith('example-skill'))) await call('DELETE', '/api/skills/' + made.id)

  // ---- applications were taken out on his word of 9 December 2026 ----
  check('the node keeps no applications any more', (await call('GET', '/api/apps/found')).status === 404 && (await call('GET', '/api/state')).body.apps === undefined)

  // ---- the service stops under agents that work, and under one that waits for its subscription ----
  events.clear()
  const onHold = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title: 'Waits' })).body.id
  await call('POST', `/api/conversations/${onHold}/messages`, { text: 'reach the limit' })
  await events.until((m) => m.type === 'conversation' && m.conversation.id === onHold && m.conversation.state === 'limit', 30000)
  const busy = []
  for (const title of ['Cut off', 'Cut off too']) {
    const made = (await call('POST', '/api/conversations', { tool: 'example', model: 'Example agent', mode: 'Auto', title })).body.id
    await call('POST', `/api/conversations/${made}/messages`, { text: 'Do the work' })
    await events.until((m) => m.type === 'item' && m.conversation === made && m.item.kind === 'turn' && m.item.state === 'working' && m.item.steps.length >= 1, 30000)
    busy.push(made)
  }

  // ---- everything is still there after a restart ----
  events.socket.close()
  await call('POST', '/api/shutdown')
  await sleep(1500)
  await start()
  const again = await call('GET', '/api/state')
  const kept = again.body.conversations.find((c) => c.id === id)
  check('after a restart the conversation is still there', Boolean(kept) && kept.pinned === true && kept.mode === 'Auto')
  check('and its items', (await call('GET', `/api/conversations/${id}`)).body.items.filter((i) => i.kind === 'turn').length >= 6)
  check('and the settings', again.body.settings.look === 'paper')
  check('and his skill', again.body.skills.filter((k) => !k.locked).length === 1 && again.body.skills.filter((k) => !k.locked)[0].name === 'risk-plan')
  check('and his kit', again.body.kits.length === 1 && again.body.kits[0].name === 'Checkout team' && again.body.kits[0].agents.length === 2 && again.body.kits[0].lead === 1 && again.body.kits[0].tasks.length === 2, JSON.stringify(again.body.kits))
  check('and the studio of a conversation, each thing where he put it, with his note', again.body.studios.length === 1 && again.body.studios[0].conversation === drawn && lying(again.body.studios[0]) === lying(studioEnd) && notesOf(again.body.studios[0]) === 'Under the form, on a phone.@700,60 170x96', JSON.stringify(again.body.studios))
  const cutOff = busy.map((b) => again.body.conversations.find((c) => c.id === b))
  check('an agent that worked when the service stopped is stopped, and he is asked whether it goes on', cutOff.every((c) => c.state === 'stopped' && c.cut === 'work'), JSON.stringify(cutOff.map((c) => [c.state, c.cut])))
  const stays = await call('PATCH', `/api/conversations/${busy[0]}`, { cut: '' })
  check('"Stop completely" takes the question away and starts nothing', stays.body.cut === '' && stays.body.state === 'stopped', JSON.stringify([stays.body.cut, stays.body.state]))
  await call('POST', `/api/conversations/${busy[1]}/continue`)
  const resumed = (await call('GET', `/api/conversations/${busy[1]}`)).body.conversation
  check('"Continue" goes on, and the question is gone', resumed.cut === '' && resumed.state === 'working', JSON.stringify([resumed.cut, resumed.state]))
  await call('POST', `/api/conversations/${busy[1]}/stop`)
  const stillWaits = again.body.conversations.find((c) => c.id === onHold)
  check('one that waits for its subscription still waits when that is not back yet', stillWaits.state === 'limit' && stillWaits.cut === '' && stillWaits.limitUntil > Date.now(), JSON.stringify([stillWaits.state, stillWaits.cut]))
  const copiesIn = join(data, 'backups')
  const copies = existsSync(copiesIn) ? readdirSync(copiesIn) : []
  check('the node made one copy of its database, and not a second on the same day', copies.length === 1 && /^node-[0-9]{8}-[0-9]{6}[.]db$/.test(copies[0]), JSON.stringify(copies))
} catch (e) {
  check('the check ran to its end', false, e.stack)
} finally {
  try { await call('POST', '/api/shutdown') } catch {}
  await sleep(300)
  child?.kill()
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
