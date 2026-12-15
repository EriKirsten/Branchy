// A small piece of real work through the node, with the real Claude Code and the real Codex. It uses
// the owner's subscriptions (a handful of short turns), so it is run only on his word. Started by
// scripts/test-agents.ps1.
//   node test-agents.mjs <folder with Branchy.Server.exe> <empty data folder> <Windows path of the work folder>
//
// What it proves: Claude writes a file after his go-ahead and its turn ends by itself, it names the
// conversation, a second message goes on in the same conversation, Stop stops it within two seconds
// and nothing starts again, and after changing the model to one of Codex, Codex goes on with the same work.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const [program, data, work] = process.argv.slice(2)
const FOLDER = '~/Branchy/zz-proof'
const announce = join(data, 'service.json')
let passed = 0
let failed = 0
const check = (name, ok, detail = '') => {
  if (ok) passed += 1
  else failed += 1
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '  ->  ' + detail))
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const token = 'agents-' + Math.random().toString(36).slice(2)
const headers = { 'content-type': 'application/json', 'x-branchy-token': token }
if (existsSync(announce)) rmSync(announce)
const child = spawn(join(program, 'Branchy.Server.exe'), ['--url', 'http://127.0.0.1:0', '--origin', 'https://app.branchy.example', '--data', data, '--announce', announce], { env: { ...process.env, BRANCHY_TOKEN: token }, stdio: 'ignore' })
for (let i = 0; i < 100 && !existsSync(announce); i += 1) await sleep(100)
const base = JSON.parse(readFileSync(announce, 'utf8')).url
const call = async (method, path, body) => {
  const response = await fetch(base + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : null }
}
const socket = new WebSocket(base.replace('http', 'ws') + '/api/events?token=' + token)
const seen = []
const waiting = []
socket.onmessage = (event) => {
  const message = JSON.parse(event.data)
  seen.push(message)
  for (const w of [...waiting]) if (w.test(message)) { waiting.splice(waiting.indexOf(w), 1); w.done(message) }
}
const until = (test, ms = 180000) => new Promise((done, fail) => {
  const found = seen.find(test)
  if (found) return done(found)
  const w = { test, done }
  waiting.push(w)
  setTimeout(() => { if (waiting.includes(w)) { waiting.splice(waiting.indexOf(w), 1); fail(new Error('waited too long')) } }, ms)
})
await new Promise((r) => (socket.onopen = r))

const notes = join(work, 'notes.md')
const linesOf = () => (existsSync(notes) ? readFileSync(notes, 'utf8').replace(/\r/g, '').split('\n').filter((l) => l.trim().length) : [])
let id = ''
/** Sends one message and waits for the turn to end, allowing whatever it asks for on the way. */
async function turn(text) {
  seen.length = 0
  const started = Date.now()
  await call('POST', `/api/conversations/${id}/messages`, { text })
  let asks = 0
  for (;;) {
    const next = await until((m) => (m.type === 'item' && m.item.kind === 'turn' && m.item.state !== 'working') || (m.type === 'item' && m.item.kind === 'ask' && m.item.answer === 'waiting'))
    if (next.item.kind === 'turn') return { item: next.item, asks, ms: Date.now() - started }
    asks += 1
    seen.splice(seen.indexOf(next), 1)
    await call('POST', `/api/conversations/${id}/answer`, { ask: next.item.id, allow: true })
  }
}

try {
  const subs = (await call('POST', '/api/subscriptions/refresh')).body
  const claude = subs.find((s) => s.tool === 'claude' && s.signedIn)
  const codex = subs.find((s) => s.tool === 'codex' && s.signedIn)
  check('Claude is signed in on this computer', !!claude, JSON.stringify(subs.map((s) => s.id + ':' + s.signedIn)))
  check('Codex is signed in on this computer', !!codex)
  if (!claude || !codex) throw new Error('Both sign-ins are needed for this check.')
  const small = claude.models.find((m) => m.name === 'Haiku 5.5') ?? claude.models[0]
  const other = codex.models.find((m) => m.name === 'Terra 6.1') ?? codex.models[0]

  // ---- Claude: a file after his go-ahead, and the turn ends by itself
  const made = await call('POST', '/api/conversations', { tool: 'claude', model: small.name, account: claude.id, mode: 'Manual', effort: 'Low', folder: FOLDER })
  id = made.body.id
  check('a conversation with Claude in its own folder', made.status === 200 && made.body.tool === 'claude', JSON.stringify(made.body))
  const one = await turn('Create a file named notes.md in this folder with exactly two lines: "# Proof" and "Made inside Branchy." Then say in one short sentence that it is done.')
  check('Claude asks before it writes, in Manual', one.asks >= 1, 'asked ' + one.asks + ' times')
  check('its turn ends by itself', one.item.state === 'done', one.item.state + ' ' + (one.item.error || ''))
  check('the file is there with its two lines', linesOf().join('|') === '# Proof|Made inside Branchy.', linesOf().join('|'))
  check('the turn shows the step that wrote it', one.item.steps.some((s) => s.word === 'Writing…' && /notes\.md$/.test(s.file)), one.item.steps.map((s) => s.word).join(' '))
  const replied = await until((m) => m.type === 'conversation' && m.conversation.id === id && m.conversation.state === 'replied', 10000).catch(() => null)
  check('the conversation says Replied', !!replied)
  const named = await until((m) => m.type === 'conversation' && m.conversation.id === id && m.conversation.title !== 'New conversation' && !m.conversation.title.startsWith('Create a file named'), 100000).catch(() => null)
  check('Claude names the conversation', !!named, 'no new name within 100 s')
  if (named) console.log('     its name: ' + named.conversation.title)

  // ---- the same conversation goes on
  const two = await turn('Add a third line to notes.md: "Second turn."')
  check('a second message goes on in the same conversation', two.item.state === 'done' && linesOf().length === 3 && linesOf()[2] === 'Second turn.', two.item.state + ' ' + linesOf().join('|'))

  // ---- Stop
  seen.length = 0
  await call('POST', `/api/conversations/${id}/messages`, { text: 'Write the numbers from 1 to 400 in your answer, one per line, each followed by the number as a word. Use no tool.' })
  await until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'working' && m.item.text.length > 40, 60000)
  const pressed = Date.now()
  await call('POST', `/api/conversations/${id}/stop`)
  const stopped = await until((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'stopped', 15000).catch(() => null)
  check('Stop stops Claude within two seconds', !!stopped && Date.now() - pressed < 2000, stopped ? Date.now() - pressed + ' ms' : 'it did not stop')
  seen.length = 0
  await sleep(6000)
  check('and nothing starts again by itself', !seen.some((m) => m.type === 'item' && m.item.kind === 'turn' && m.item.state === 'working') && (await call('GET', `/api/conversations/${id}`)).body.conversation.state === 'stopped')

  // ---- another maker's model in the same conversation
  await call('PATCH', `/api/conversations/${id}`, { model: other.name, account: codex.id, mode: 'Accept edits' })
  const three = await turn('Append one line to notes.md in this folder: "Codex was here."')
  check('after choosing a model of Codex, Codex goes on with the same work', three.item.state === 'done' && linesOf().includes('Codex was here.'), three.item.state + ' ' + (three.item.error || linesOf().join('|')))
  check('what Claude wrote is still there', linesOf().slice(0, 3).join('|') === '# Proof|Made inside Branchy.|Second turn.', linesOf().join('|'))
  const four = await turn('How many lines does notes.md have now? Answer with the number only.')
  check('and a second turn of Codex in it answers', four.item.state === 'done' && /4/.test(four.item.text), four.item.state + ' ' + (four.item.error || four.item.text))
  console.log('     the turns took ' + [one, two, three, four].map((t) => Math.round(t.ms / 1000) + ' s').join(', '))
} catch (e) {
  check('the check ran to its end', false, e.stack)
} finally {
  if (id) await call('DELETE', `/api/conversations/${id}`).catch(() => {})
  try { await call('POST', '/api/shutdown') } catch {}
  await sleep(400)
  child.kill()
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
