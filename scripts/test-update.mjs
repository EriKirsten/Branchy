// Tries whether an installed Branchy takes a newer version by itself. Started by test-update.ps1, which
// installs "Branchy Setup.exe" into a folder of its own (version A) and makes two newer versions of the
// same program (B and C), a note for B that somebody else signed, and B's package with a byte changed.
//   node test-update.mjs <debugging port> <the check's folder> <A> <B> <C>
//
// What it tries, with real clicks in the copy's window:
//   - a version in the copy's own folder that its maker did not sign is not taken, and Settings says so;
//   - one whose package was changed on the way is not taken;
//   - the maker's version B is taken while the copy runs: put in place beside A, A goes on, Settings
//     says "A new version is ready" with "Restart now";
//   - "Restart now" starts the copy again as B, still signed in, and A goes from the disk;
//   - the hub inside the copy hands B on to who is signed in there, as his computer's does;
//   - a hub that runs alone holds version C: a made-up ticket fetches nothing, a note that was changed
//     is not taken, and when the copy is signed in to that hub (through Settings, as on another
//     computer) it fetches C by itself, checks it and puts it in place, and holds it to pass it on.
// With BRANCHY_SHOTS set to a folder, pictures of the row "Version" in Settings are left there.
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [port, sandbox, A, B, C] = process.argv.slice(2)
const root = join(sandbox, 'root')
const data = join(sandbox, 'data')
const held = join(root, 'release')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const J = JSON.stringify
let passed = 0
let failed = 0
const check = (name, ok, detail = '') => {
  if (ok) passed += 1
  else failed += 1
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '  ->  ' + detail))
}

// ---- talking to the page inside the window (as test-window.mjs does) ----
let socket = null
let nextId = 1
const waiting = new Map()
async function attach() {
  for (let i = 0; i < 120; i += 1) {
    try {
      const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      const page = pages.find((p) => p.type === 'page' && p.url.startsWith('https://app.branchy.example'))
      if (page) {
        socket = new WebSocket(page.webSocketDebuggerUrl)
        await new Promise((ok, fail) => { socket.onopen = ok; socket.onerror = () => fail(new Error('Could not connect to the window.')) })
        socket.onmessage = (m) => {
          const got = JSON.parse(m.data)
          if (!got.id || !waiting.has(got.id)) return
          const { ok, fail } = waiting.get(got.id)
          waiting.delete(got.id)
          if (got.error) fail(new Error(got.error.message))
          else ok(got.result)
        }
        return
      }
    } catch {}
    await sleep(500)
  }
  throw new Error('The Branchy window did not appear.')
}
const send = (method, params = {}) => new Promise((ok, fail) => {
  const id = nextId++
  waiting.set(id, { ok, fail })
  socket.send(J({ id, method, params }))
})
async function ev(expression) {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
  if (r.exceptionDetails) throw new Error('In the page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text).slice(0, 300))
  return r.result.value
}
async function until(fn, what, ms = 8000) {
  const end = Date.now() + ms
  for (;;) {
    const value = await fn()
    if (value) return value
    if (Date.now() > end) throw new Error('Waited for: ' + what)
    await sleep(150)
  }
}
const FIND = `((sel, text) => { const el = [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 }).find((e) => text == null || (e.getAttribute('aria-label') || '').trim() === text || (e.textContent || '').replace(/\\s+/g, ' ').trim() === text); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) } })`
const point = (sel, text = null) => ev(`${FIND}(${J(sel)}, ${J(text)})`)
const mouse = (type, p, more = {}) => send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', ...more })
async function click(sel, text = null, ms = 8000) {
  const p = await until(() => point(sel, text), `"${text ?? sel}" to be on screen`, ms)
  await mouse('mouseMoved', p)
  await mouse('mousePressed', p, { buttons: 1, clickCount: 1 })
  await mouse('mouseReleased', p, { clickCount: 1 })
  await sleep(150)
}
const type = async (words) => { await send('Input.insertText', { text: words }); await sleep(80) }
const text = () => ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
/** A picture of the window's page, when pictures were asked for. */
async function shot(name) {
  if (!process.env.BRANCHY_SHOTS) return
  await sleep(300)
  const picture = await send('Page.captureScreenshot', { format: 'png' })
  writeFileSync(join(process.env.BRANCHY_SHOTS, name + '.png'), Buffer.from(picture.data, 'base64'))
}

// ---- the copy on the disk ----
const logFile = join(data, 'branchy.log')
const log = () => (existsSync(logFile) ? readFileSync(logFile, 'utf8') : '')
const current = () => readFileSync(join(root, 'current.txt'), 'utf8').trim()
/** Waits for words in what the copy writes down from now on. Answers whether they came. */
async function logged(from, words, ms) {
  return until(() => log().slice(from).includes(words), 'the copy to write "' + words + '"', ms).then(() => true, () => false)
}
/** The copy's windows that run from one version's folder. */
function windowsOf(version) {
  const folder = join(root, 'versions', version) + '\\'
  const out = execFileSync('powershell.exe', ['-NoProfile', '-Command', `(Get-Process Branchy -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith('${folder}', [StringComparison]::OrdinalIgnoreCase) } | ForEach-Object { $_.Id }) -join ' '`], { encoding: 'utf8' })
  return out.trim().split(/\s+/).filter(Boolean)
}
/** Puts a version into the copy's own folder the way scripts/release.ps1 does: the old note away first, the new one last. */
function give(note, pack) {
  mkdirSync(held, { recursive: true })
  rmSync(join(held, 'release.json'), { force: true })
  copyFileSync(pack, join(held, 'payload.zip'))
  copyFileSync(note, join(held, 'release.json'))
}
async function account(name, mail, secret) {
  await until(async () => (await text()).includes('Add account'), 'the start screen', 20000)
  await click('button', 'Add account')
  await until(async () => (await text()).includes('Make an account'), 'the dialog to sign in', 5000)
  await click('button', 'Make an account')
  await click('input[aria-label="Your name"]')
  await type(name)
  await click('input[aria-label="E-mail"]')
  await type(mail)
  await click('input[aria-label="Password"]')
  await type(secret)
  await click('button', 'Make the account')
  await until(() => ev(`!!document.querySelector('.rs, .rr')`), 'the left side after signing in', 20000)
}
async function about() {
  await click('a', 'Settings')
  await click('button.st-nav', 'About')
  await until(async () => (await text()).includes('The hub runs on'), 'Settings, About', 8000)
}
/** The words of the row "Version" in Settings, About. */
const versionRow = () => ev(`(() => { const all = [...document.querySelectorAll('*')].filter((e) => e.children.length === 0 && /^Version /.test((e.textContent || '').trim())); let row = all[0]; for (let i = 0; row && i < 4; i += 1) { if (row.querySelector && row.parentElement && row.parentElement.querySelector('button')) { row = row.parentElement; break } row = row.parentElement } return row ? row.innerText.replace(/\\s+/g, ' ') : '' })()`)

const children = []
try {
  // Made-up values that exist only in this copy and in the hub of this check.
  const secret = 'check-' + Math.random().toString(36).slice(2) + 'A9z'

  // ---- a version in the copy's own folder ----
  give(join(sandbox, 'unsigned.json'), join(sandbox, 'b', 'payload.zip'))
  spawn(join(root, 'Branchy.exe'), [], { cwd: root, detached: true, stdio: 'ignore' }).unref()
  await attach()
  await account('Tester', 'tester@branchy.test', secret)
  check('the installed copy starts as the version the setup program carried, and an account is made', windowsOf(A).length === 1 && current() === A, J(windowsOf(A)))

  check('a version in its own folder that its maker did not sign is not taken', await logged(0, 'that its maker did not sign. It was not taken.', 30000) && current() === A && !existsSync(join(root, 'versions', B)), log().split('\n').filter((l) => l.includes('Update')).slice(-3).join(' | '))
  await about()
  let row = await versionRow()
  check('Settings says so under "Version", and offers to look again', row.includes('its maker did not sign') && row.includes('Check for updates'), row)
  await shot('not-signed')

  let from = log().length
  give(join(sandbox, 'b', 'release.json'), join(sandbox, 'broken.zip'))
  await click('button', 'Check for updates')
  check('a version whose package was changed on the way is not taken', await logged(from, 'is not the one its maker signed. It was not taken.', 60000) && current() === A && !existsSync(join(root, 'versions', B)), log().slice(from).slice(-300))

  from = log().length
  give(join(sandbox, 'b', 'release.json'), join(sandbox, 'b', 'payload.zip'))
  await until(async () => (await versionRow()).includes('Check for updates'), 'the button to look again', 10000)
  await click('button', 'Check for updates')
  const took = Date.now()
  check('the maker\'s newer version is taken while the copy runs', await logged(from, 'Update: ready ' + B, 180000), log().slice(from).slice(-300))
  check('it is put in place beside the one that runs, whole, and is the next to start (' + Math.round((Date.now() - took) / 1000) + ' s)',
    current() === B && existsSync(join(root, 'versions', B, 'Branchy.exe')) && existsSync(join(root, 'versions', B, 'server', 'Branchy.Server.exe')) && existsSync(join(root, 'versions', B, 'ui', 'index.html')) && !existsSync(join(root, 'versions', B + '.installing')))
  check('the copy that runs is not interrupted', windowsOf(A).length === 1 && windowsOf(B).length === 0)
  row = await until(async () => { const r = await versionRow(); return r.includes('A new version is ready') && r }, 'Settings to say that a version waits', 10000).catch(() => versionRow())
  check('Settings says that a new version is ready, names it, and offers the restart', row.includes('A new version is ready · ' + B) && row.includes('Restart now') && !row.includes('Check for updates'), row)
  await shot('ready')

  // ---- "Restart now" ----
  from = log().length
  await click('button', 'Restart now')
  const swapped = await until(() => windowsOf(B).length === 1 && windowsOf(A).length === 0, 'the copy to start again as the new version', 60000).then(() => true, () => false)
  check('"Restart now" starts the copy again as the new version', swapped, 'A: ' + J(windowsOf(A)) + ', B: ' + J(windowsOf(B)))
  await sleep(1500)
  await attach()
  check('he is still signed in there', await until(() => ev(`!!document.querySelector('.rs, .rr')`), 'the left side', 30000).then(() => true, () => false))
  check('the new version finds nothing newer', await logged(from, 'Update: current', 30000), log().slice(from).slice(-300))
  await about()
  row = await until(async () => { const r = await versionRow(); return r.includes('Up to date') && r }, 'Settings to say it is up to date', 15000).catch(() => versionRow())
  check('Settings says it is up to date, and names the version', row.includes('Up to date · ' + B) && row.includes('Check for updates'), row)
  await shot('up-to-date')
  let gone = await until(() => !existsSync(join(root, 'versions', A)), 'the old version to go', 15000).then(() => true, () => false)
  if (!gone) {
    // Its service was still ending when the new version looked: the next look takes it away.
    await click('button', 'Check for updates')
    gone = await until(() => !existsSync(join(root, 'versions', A)), 'the old version to go', 15000).then(() => true, () => false)
  }
  check('the version before it is gone from the disk', gone)
  // The hub inside this copy, asked the way the screens of another computer ask it, with the copy's own sign-in.
  const own = await ev(`(async () => { const s = JSON.parse(localStorage.getItem('branchy.hub') || 'null'); if (!s) return null; const r = await fetch(window.branchyService.url + '/hub/release', { headers: { authorization: 'Bearer ' + s.token } }); return { status: r.status, body: await r.json().catch(() => null) } })()`)
  check('the hub inside the copy hands on the version that lies in its folder', own?.status === 200 && own.body?.version === B && typeof own.body?.signature === 'string', J({ status: own?.status, version: own?.body?.version }))

  // ---- through a hub, as on another computer ----
  const announce = join(sandbox, 'hub.json')
  const hub = spawn('dotnet', [join(sandbox, 'program', 'Branchy.Server.dll'), '--hub', '--url', 'http://127.0.0.1:0', '--data', join(sandbox, 'hubdata'), '--release', join(sandbox, 'c'), '--announce', announce], { stdio: 'ignore' })
  children.push(hub)
  await until(() => existsSync(announce), 'the hub to start', 20000)
  const hubUrl = JSON.parse(readFileSync(announce, 'utf8')).url
  const ask = async (token, method, path, body) => {
    const response = await fetch(hubUrl + '/hub' + path, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}) }, body: body === undefined ? undefined : J(body) })
    return { status: response.status, body: await response.json().catch(() => null) }
  }
  const maker = (await ask('', 'POST', '/accounts', { name: 'Maker', email: 'maker@branchy.test', password: secret, device: 'Windows' })).body?.token
  const note = (await ask(maker, 'GET', '/release')).body
  check('a hub that runs alone holds a still newer version', note?.version === C, J(note))

  from = log().length
  await ev(`window.branchyWindow.offerUpdate(${J({ url: hubUrl, ticket: 'x'.repeat(48), note })})`)
  check('with a ticket the hub did not give, nothing is fetched', await logged(from, 'The hub did not give the new version (it answered 403).', 30000) && current() === B && !existsSync(join(held, 'payload.zip.part')), log().slice(from).slice(-300))
  from = log().length
  const ticket = (await ask(maker, 'POST', '/release/ticket')).body?.ticket
  await ev(`window.branchyWindow.offerUpdate(${J({ url: hubUrl, ticket, note: { ...note, made: note.made + 100 } })})`)
  check('a note that was changed after its maker signed it is not taken, and nothing is fetched for it', await logged(from, 'The hub offers a version of Branchy that its maker did not sign. It was not taken.', 30000) && current() === B, log().slice(from).slice(-300))

  // He points the copy at that hub in Settings and makes an account there, as on another computer.
  from = log().length
  await about()
  await click('button', 'Change…')
  await until(async () => (await text()).includes('Where the hub runs'), 'the dialog for the hub\'s address', 5000)
  await click('input[aria-label="Address or invitation"]')
  await type(hubUrl)
  await click('button', 'Change')
  await account('Notebook', 'notebook@branchy.test', secret)
  check('signed in to that hub, the copy fetches the version by itself', await logged(from, 'Update: fetching ' + C, 60000), log().slice(from).slice(-300))
  check('checks it, and puts it in place', await logged(from, 'Update: ready ' + C, 180000) && current() === C && existsSync(join(root, 'versions', C, 'Branchy.exe')), log().slice(from).slice(-300))
  const kept = existsSync(join(held, 'release.json')) ? JSON.parse(readFileSync(join(held, 'release.json'), 'utf8')) : {}
  check('and holds it in its own folder, whole, to pass it on in turn', kept.version === C && kept.signature === note.signature && existsSync(join(held, 'payload.zip')) && createHash('sha256').update(readFileSync(join(held, 'payload.zip'))).digest('hex') === note.sha256 && !existsSync(join(held, 'payload.zip.part')))
  check('the copy that runs is not interrupted this time either', windowsOf(B).length === 1 && windowsOf(C).length === 0)
  await about()
  row = await until(async () => { const r = await versionRow(); return r.includes('A new version is ready') && r }, 'Settings to say that a version waits', 10000).catch(() => versionRow())
  check('Settings offers the restart again', row.includes('A new version is ready · ' + C) && row.includes('Restart now'), row)
} catch (e) {
  check('the check ran to its end', false, e.message)
} finally {
  if (failed) {
    console.log('\nThe copy\'s own log, its end:')
    for (const line of log().split('\n').slice(-25)) console.log('  ' + line)
  }
  for (const child of children) child.kill()
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
