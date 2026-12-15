// Tries the real Branchy window (a test copy with its own data) and says what works. Started by
// test-window.ps1. Clicks are real mouse clicks at the place a button is drawn.
//   node test-window.mjs <debugging port> <Branchy.exe of the test copy> <its data folder> <a text file> <a picture> <its folder of downloads> <Branchy.exe of the same copy as another version>
//
// What it tries: the window opens and an account can be made; the few pixels of window around the
// page have the page's colour; the page may show notices and one is shown; a conversation with the
// example agent is stopped with the Stop button, and a second press on the same spot does not start
// it again; a file opened with Branchy ("Open with") is shown by the open window, and by a window
// that was closed; a window that covers the screen is dragged down by its top (the real mouse is
// taken for about two seconds and put back; left alone when he is pressing a button of it himself);
// the X leaves Branchy running without its window and a second start brings the window back; with
// "Quits Branchy" chosen the X ends the window and the service; another version of Branchy that starts
// (a new version that was put in place meanwhile) leaves the window alone while an agent works, and
// takes its place once none does. The icon beside the clock and its menu are not tried: nothing here
// can see or press them.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { basename, join } from 'node:path'

const [port = '9333', exe, data, textFile, pictureFile, downloads, otherExe] = process.argv.slice(2)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const J = JSON.stringify
let passed = 0
let failed = 0
const check = (name, ok, detail = '') => {
  if (ok) passed += 1
  else failed += 1
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok || !detail ? '' : '  ->  ' + detail))
}

// ---- talking to the page inside the window ----
let socket = null
let nextId = 1
const waiting = new Map()
async function attach() {
  for (let i = 0; i < 80; i += 1) {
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
    await sleep(120)
  }
}
const FIND = `((sel, text) => { const el = [...document.querySelectorAll(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 }).find((e) => text == null || (e.getAttribute('aria-label') || '').trim() === text || (e.textContent || '').replace(/\\s+/g, ' ').trim() === text); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) } })`
const point = (sel, text = null) => ev(`${FIND}(${J(sel)}, ${J(text)})`)
const mouse = (type, p, more = {}) => send('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: type === 'mouseMoved' ? 'none' : 'left', ...more })
async function clickAt(p) {
  await mouse('mouseMoved', p)
  await mouse('mousePressed', p, { buttons: 1, clickCount: 1 })
  await mouse('mouseReleased', p, { clickCount: 1 })
}
async function click(sel, text = null) {
  const p = await until(() => point(sel, text), `"${text ?? sel}" to be on screen`)
  await clickAt(p)
  await sleep(120)
  return p
}
const type = async (words) => { await send('Input.insertText', { text: words }); await sleep(80) }
const enter = async () => {
  const base = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 }
  await send('Input.dispatchKeyEvent', { type: 'keyDown', ...base, text: '\r', unmodifiedText: '\r' })
  await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
}
const text = () => ev(`document.body.innerText.replace(/\\s+/g, ' ')`)
/** Asks the node from inside the page, the way the screens do. */
const api = (method, path, body) => ev(`fetch(window.branchyService.url + ${J(path)}, { method: ${J(method)}, headers: { 'content-type': 'application/json', 'x-branchy-token': window.branchyService.token }, body: ${body === undefined ? 'undefined' : J(J(body))} }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }))`)

// ---- the window as Windows sees it: the colour of one point of it, counted from its top left corner ----
function colourAt(pid, dx, dy) {
  const script = `
Add-Type -AssemblyName System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class W {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  public struct RECT { public int L, T, R, B; }
}
"@
[W]::SetProcessDPIAware() | Out-Null
$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue
if (-not $p -or $p.MainWindowHandle -eq 0) { 'gone'; exit }
[W]::SetForegroundWindow($p.MainWindowHandle) | Out-Null
# Windows does not bring a window to the front while he is working in another one, and the point
# read would then be that other window's. For the moment of reading, the test window is above the rest.
[W]::SetWindowPos($p.MainWindowHandle, [IntPtr](-1), 0, 0, 0, 0, 0x13) | Out-Null
Start-Sleep -Milliseconds 350
$r = New-Object W+RECT
[W]::GetWindowRect($p.MainWindowHandle, [ref]$r) | Out-Null
$b = New-Object System.Drawing.Bitmap(1, 1)
$g = [System.Drawing.Graphics]::FromImage($b)
$g.CopyFromScreen($r.L + ${dx}, $r.T + ${dy}, 0, 0, (New-Object System.Drawing.Size(1, 1)))
$c = $b.GetPixel(0, 0)
[W]::SetWindowPos($p.MainWindowHandle, [IntPtr](-2), 0, 0, 0, 0, 0x13) | Out-Null
'#{0:x2}{1:x2}{2:x2}' -f $c.R, $c.G, $c.B
`
  return execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim()
}
const near = (a, b) => /^#[0-9a-f]{6}$/.test(a) && /^#[0-9a-f]{6}$/.test(b) && [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 3)

/** The same point, read again a few times while the window is still drawing the colour it was just given. */
function colourThen(pid, dx, dy, want) {
  let seen = ''
  for (let i = 0; i < 4; i += 1) {
    seen = colourAt(pid, dx, dy)
    if (near(seen, want)) break
  }
  return seen
}

/**
 * Presses the top of the window with the real mouse, drags it down and to the right, and lets go.
 * Says how the window stood before and after. Nothing is pressed when he holds a mouse button
 * himself, or when another window lies over the place.
 */
function dragTop(pid) {
  const script = `
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class M {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
  [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
  [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
  [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint how);
  [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int key);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
  public struct RECT { public int L, T, R, B; }
  public struct POINT { public int X, Y; }
}
"@
[M]::SetProcessDPIAware() | Out-Null
$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue
if (-not $p -or $p.MainWindowHandle -eq 0) { '{"skipped":"the window is gone"}'; exit }
$h = $p.MainWindowHandle
if (([M]::GetAsyncKeyState(1) -band 0x8000) -or ([M]::GetAsyncKeyState(2) -band 0x8000)) { '{"skipped":"he holds a mouse button"}'; exit }
[M]::SetForegroundWindow($h) | Out-Null
[M]::SetWindowPos($h, [IntPtr](-1), 0, 0, 0, 0, 0x13) | Out-Null
Start-Sleep -Milliseconds 350
$r = New-Object M+RECT
[M]::GetWindowRect($h, [ref]$r) | Out-Null
$was = [M]::IsZoomed($h)
$at = New-Object M+POINT
$at.X = $r.L + [int](($r.R - $r.L) * 0.4)
$at.Y = $r.T + 22
if ([M]::GetAncestor([M]::WindowFromPoint($at), 2) -ne $h) {
  [M]::SetWindowPos($h, [IntPtr](-2), 0, 0, 0, 0, 0x13) | Out-Null
  '{"skipped":"another window lies over the top of it"}'; exit
}
$before = New-Object M+POINT
[M]::GetCursorPos([ref]$before) | Out-Null
$x = $at.X; $y = $at.Y
try {
  [M]::SetCursorPos($x, $y) | Out-Null
  Start-Sleep -Milliseconds 120
  [M]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 200
  foreach ($i in 1..12) { $y += 10; [M]::SetCursorPos($x, $y) | Out-Null; [M]::mouse_event(0x0001, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 45 }
  foreach ($i in 1..10) { $x += 20; [M]::SetCursorPos($x, $y) | Out-Null; [M]::mouse_event(0x0001, 0, 0, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 45 }
  Start-Sleep -Milliseconds 250
} finally {
  [M]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
}
Start-Sleep -Milliseconds 250
$n = New-Object M+RECT
[M]::GetWindowRect($h, [ref]$n) | Out-Null
$now = [M]::IsZoomed($h)
[M]::SetCursorPos($before.X, $before.Y) | Out-Null
[M]::SetWindowPos($h, [IntPtr](-2), 0, 0, 0, 0, 0x13) | Out-Null
'{{"was":{0},"now":{1},"x":{2},"y":{3},"l":{4},"t":{5},"r":{6},"b":{7}}}' -f $was.ToString().ToLower(), $now.ToString().ToLower(), $x, $y, $n.L, $n.T, $n.R, $n.B
`
  return JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', script], { encoding: 'utf8' }).trim())
}

/** Starts the program again with a file, as "Open with" does, and says how that start ended. */
const openWith = (file) => new Promise((done) => {
  const second = spawn(exe, [file], { stdio: 'ignore' })
  const timer = setTimeout(() => done({ code: null, pid: second.pid }), 6000)
  second.on('exit', (code) => { clearTimeout(timer); done({ code, pid: second.pid }) })
})
const dialog = () => ev(`(() => { const d = document.querySelector('[role="dialog"]'); if (!d) return null; const img = d.querySelector('img'); return { label: d.getAttribute('aria-label') || '', text: d.innerText.replace(/\\s+/g, ' ').slice(0, 400), picture: img ? img.naturalWidth : 0 } })()`)

let windowPid = 0
try {
  await attach()
  // The copy was started twice in the same moment (test-window.ps1): one of the two ends.
  const copies = () => Number(execFileSync('powershell', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${exe}' }).Count`], { encoding: 'utf8' }).trim())
  const one = await until(async () => copies() === 1, 'one Branchy of two starts', 30000).catch(() => false)
  check('started twice in the same moment, one Branchy runs', one === true, copies() + ' run')
  windowPid = Number(execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${exe}' } | Select-Object -First 1).ProcessId`], { encoding: 'utf8' }).trim())
  check('the window opens and shows Branchy\'s page', windowPid > 0)

  // Branchy Dev starts on the example screens; the real ones are what is tried here.
  await ev(`localStorage.setItem('branchy.mode', 'real')`)
  await send('Page.reload')
  await sleep(1500)
  await attach().catch(() => {})
  await until(async () => (await text()).includes('Add account'), 'the start screen', 15000)
  await click('button', 'Add account')
  await until(async () => (await text()).includes('Make an account'), 'the dialog to sign in', 5000)

  // ---- an account on the test copy's own hub (made-up values that exist only in this copy)
  const secret = 'check-' + Math.random().toString(36).slice(2) + 'A9'
  await click('button', 'Make an account')
  await click('input[aria-label="Your name"]')
  await type('Tester')
  await click('input[aria-label="E-mail"]')
  await type('tester@branchy.test')
  await click('input[aria-label="Password"]')
  await type(secret)
  await click('button', 'Make the account')
  await until(async () => (await ev(`!!document.querySelector('.rs, .rr')`)), 'the left side after signing in', 15000)
  check('an account is made and the screens appear', true)

  // ---- the edge of the window has the page's colour
  const ground = (await ev(`getComputedStyle(document.documentElement).getPropertyValue('--b-ground').trim()`)).toLowerCase()
  await until(() => existsSync(join(data, 'ground.txt')) && readFileSync(join(data, 'ground.txt'), 'utf8').trim().toLowerCase() === ground, 'the window to take the page\'s colour', 5000).catch(() => null)
  check('the page tells the window its colour', existsSync(join(data, 'ground.txt')) && readFileSync(join(data, 'ground.txt'), 'utf8').trim().toLowerCase() === ground, ground)
  const edge = colourThen(windowPid, 1, 300, ground)
  const inside = colourThen(windowPid, 9, 300, ground)
  check('the edge of the window has the colour of the page, no darker frame', near(edge, ground), `edge ${edge}, page ${ground}`)
  check('and so has the page just inside it', near(inside, ground), `inside ${inside}, page ${ground}`)
  // another appearance: the edge follows
  await api('PATCH', '/api/settings', { look: 'paper' })
  const paper = await until(async () => { const c = (await ev(`getComputedStyle(document.documentElement).getPropertyValue('--b-ground').trim()`)).toLowerCase(); return c !== ground && c }, 'the other appearance', 5000)
  await sleep(400)
  const edge2 = colourThen(windowPid, 1, 300, paper)
  check('with another appearance the edge follows', near(edge2, paper), `edge ${edge2}, page ${paper}`)
  await api('PATCH', '/api/settings', { look: 'graphite' })
  await sleep(300)

  // ---- notices
  const allowed = await until(async () => (await ev(`Notification.permission`)) === 'granted', 'the page to be allowed notices', 6000).catch(() => null)
  check('the page may show notices without a question', !!allowed, await ev(`Notification.permission`))
  const shown = await ev(`new Promise((done) => { try { const n = new Notification('Branchy check', { body: 'A notice from the window check. It can be ignored.', silent: true }); n.onshow = () => { done('shown'); setTimeout(() => n.close(), 2500) }; n.onerror = () => done('error'); setTimeout(() => done('nothing'), 5000) } catch (e) { done('threw ' + e.message) } })`)
  check('a notice is shown by Windows', shown === 'shown', shown)

  // ---- a conversation with the example agent: Stop
  // The box on Home starts a conversation with the model that stands in it: here the made-up one.
  await click('main textarea')
  await type('Make step two work')
  await enter()
  const id = await until(async () => ((await api('GET', '/api/state')).body.conversations.find((c) => c.tool === 'example') || {}).id, 'the conversation to be made', 6000)
  check('a message in the box on Home starts a conversation', !!id)
  const stopAt = await until(() => point('button.b', 'Stop'), 'the Stop button', 8000)
  await until(async () => (await api('GET', `/api/conversations/${id}`)).body.items.some((i) => i.kind === 'turn' && i.steps.length >= 1), 'the agent to be at work', 10000)
  const pressed = Date.now()
  await clickAt(stopAt)
  const stopped = await until(async () => (await api('GET', `/api/conversations/${id}`)).body.conversation.state === 'stopped', 'it to stop', 5000).catch(() => null)
  check('the Stop button stops the agent within two seconds', !!stopped && Date.now() - pressed < 2000, Date.now() - pressed + ' ms')
  // Continue stands where Stop stood. A second press right away must not start it again.
  const goAt = await until(() => point('button.b', 'Continue'), 'Continue where Stop stood', 4000)
  await clickAt(goAt)
  await sleep(1500)
  const after = (await api('GET', `/api/conversations/${id}`)).body
  check('a second press on the same spot does not start it again', after.conversation.state === 'stopped' && after.items.filter((i) => i.kind === 'turn').length === 1, after.conversation.state)
  check('Continue stands where Stop stood', Math.abs(goAt.x - stopAt.x) < 40 && Math.abs(goAt.y - stopAt.y) < 12, J(stopAt) + ' ' + J(goAt))
  await clickAt(goAt)
  const went = await until(async () => (await api('GET', `/api/conversations/${id}`)).body.items.filter((i) => i.kind === 'turn').length === 2, 'Continue to go on', 5000).catch(() => null)
  check('pressed a moment later, Continue goes on', !!went)
  await api('POST', `/api/conversations/${id}/stop`)
  await sleep(600)

  // ---- "Open with": the window that is open shows the file
  const first = await openWith(textFile)
  check('a second start with a file ends at once', first.code === 0, 'exit ' + first.code)
  const seen = await until(async () => { const d = await dialog(); return d && d.label.startsWith(basename(textFile)) && d.text.includes('Opened with Branchy') && d }, 'the file to open', 8000).catch(() => null)
  check('the open window shows the file', !!seen, (await dialog().catch(() => null))?.text ?? 'no viewer')
  // Download: the node puts a copy into the folder of downloads (here the check's own), and the viewer says
  // where it lies. The file's address, which carries the node's secret, is never handed to a link.
  await ev(`(() => { window.__handed = []; const real = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () { if (this.hasAttribute('download')) { window.__handed.push(this.href); return } return real.call(this) } })()`)
  await click('[role="dialog"] button', 'Download')
  const landed = join(downloads, basename(textFile))
  const told = await until(async () => { const d = await dialog(); return d && d.text.includes('Show in folder') && d }, 'the line after a download', 6000).catch(() => null)
  check('Download puts a copy into the folder of downloads', existsSync(landed) && readFileSync(landed, 'utf8').includes('Opened with Branchy'), landed)
  check('the viewer says where it lies, with "Show in folder"', !!told && told.text.includes(basename(downloads) + '\\' + basename(textFile)), told ? told.text.slice(0, 200) : 'no line')
  check('nothing is handed to a link', (await ev(`window.__handed.length`)) === 0)
  check('the screens are still given the way to the service', (await ev(`typeof window.branchyService`)) === 'object' && (await ev(`location.origin`)) === 'https://app.branchy.example')
  await click('[role="dialog"] button[aria-label="Close"]')
  await until(async () => !(await dialog()), 'the viewer to close', 3000)
  const second = await openWith(pictureFile)
  const pic = await until(async () => { const d = await dialog(); return d && d.label.startsWith(basename(pictureFile)) && d.picture > 0 && d }, 'the picture to open', 6000).catch(() => null)
  check('a picture opened with Branchy is seen', second.code === 0 && !!pic, pic ? 'width ' + pic.picture : 'no picture')
  const wins = Number(execFileSync('powershell', ['-NoProfile', '-Command', `@(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${exe}' }).Count`], { encoding: 'utf8' }).trim())
  check('there is still one window only', wins === 1, wins + ' windows')

  // ---- a window that covers the screen comes down when its top is dragged, and goes along with the mouse
  await ev(`window.branchyWindow.fullscreen()`)
  await sleep(900)
  // A press alone leaves it covering the screen.
  const top = { x: 400, y: 14 }
  await clickAt(top)
  await sleep(300)
  const drag = dragTop(windowPid)
  if (drag.skipped) console.log('SKIP dragging the window down by its top was not tried: ' + drag.skipped)
  else {
    check('the window covers the screen, and a press on its top leaves it so', drag.was === true)
    const across = (drag.x - drag.l) / Math.max(1, drag.r - drag.l)
    check('dragged by its top it is a window again', drag.now === false, J(drag))
    check('and it went along with the mouse', drag.y - drag.t >= 0 && drag.y - drag.t <= 40 && across > 0.3 && across < 0.5, J(drag) + ' across ' + across.toFixed(2))
  }

  // ---- the X: as Branchy is first set, it goes on without its window, beside the clock
  const alive = (pid) => { try { process.kill(pid, 0); return true } catch { return false } }
  const windowOf = (pid) => execFileSync('powershell', ['-NoProfile', '-Command', `$p = Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if (-not $p) { 'gone' } elseif ($p.MainWindowHandle -eq 0) { 'hidden' } else { 'shown' }`], { encoding: 'utf8' }).trim()
  const servicePid = Number(JSON.parse(readFileSync(join(data, 'service.json'), 'utf8')).pid)
  await ev(`window.branchyWindow.close()`)
  const hid = await until(() => windowOf(windowPid) === 'hidden', 'the window to go beside the clock', 8000).catch(() => false)
  check('the X takes the window away and leaves Branchy running', !!hid && alive(windowPid) && alive(servicePid), windowOf(windowPid))
  const startedAgain = await new Promise((done) => {
    const start = spawn(exe, [], { stdio: 'ignore' })
    const timer = setTimeout(() => done({ code: null }), 6000)
    start.on('exit', (code) => { clearTimeout(timer); done({ code }) })
  })
  const back = await until(() => windowOf(windowPid) === 'shown', 'the window to come back', 8000).catch(() => false)
  check('started again, the Branchy that runs shows its window and the second start ends', startedAgain.code === 0 && !!back, J(startedAgain) + ' ' + windowOf(windowPid))
  // ---- with "Quits Branchy" chosen, the X ends everything of it
  const chosen = await api('PATCH', '/api/settings', { keepWorking: false })
  await ev(`window.branchyWindow.close()`).catch(() => {})
  await until(() => !alive(windowPid), 'the window to close', 8000)
  const ended = await until(() => !alive(servicePid), 'the service to end', 8000).catch(() => false)
  check('with "Quits Branchy" chosen the X ends the window and the service', chosen.status < 300 && !!ended, 'settings ' + chosen.status)

  // ---- "Open with" while Branchy is closed: it starts and shows the file
  await sleep(800)
  const fresh = spawn(exe, [textFile], { stdio: 'ignore', detached: true })
  fresh.unref()
  await sleep(1500)
  await attach()
  // The viewer stands there before the file is read: the check waits for the text, not for the viewer alone.
  const again = await until(async () => { const d = await dialog().catch(() => null); return d && d.label.startsWith(basename(textFile)) && !d.text.includes('Reading…') && d }, 'the file to open in a new window', 20000).catch(() => null)
  check('started with a file while closed, Branchy opens and shows it', !!again && again.text.includes('Opened with Branchy'), again ? again.text : 'no viewer')

  // ---- another version of Branchy starts: a new version was put in place while this one ran
  if (otherExe) {
    const pidOf = (path) => Number(execFileSync('powershell', ['-NoProfile', '-Command', `(Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '${path}' } | Select-Object -First 1).ProcessId`], { encoding: 'utf8' }).trim()) || 0
    const working = async () => (await api('GET', '/api/health')).body.working
    const open = pidOf(exe)
    // The made-up agent works for some seconds on this word.
    await api('POST', `/api/conversations/${id}/messages`, { text: 'Render it in the background', files: [], queue: false })
    await until(async () => (await working()) > 0, 'the agent to be at work', 8000)
    const asked = await new Promise((done) => {
      const start = spawn(otherExe, [], { stdio: 'ignore' })
      const timer = setTimeout(() => done({ code: null }), 12000)
      start.on('exit', (code) => { clearTimeout(timer); done({ code }) })
    })
    const then = await working().catch(() => -1)
    check('while an agent works, another version that starts leaves this window as it is, and ends', asked.code === 0 && then > 0 && alive(open) && pidOf(otherExe) === 0, J(asked) + ', working ' + then + ', window ' + alive(open))
    await until(async () => (await working()) === 0, 'the agent to be done', 40000)
    const next = spawn(otherExe, [], { stdio: 'ignore', detached: true })
    next.unref()
    const left = await until(() => !alive(open), 'this window to make room', 15000).catch(() => false)
    const came = await until(() => pidOf(otherExe) > 0, 'the other version to open', 15000).catch(() => false)
    await sleep(1500)
    await attach()
    const screens = await until(() => ev(`!!document.querySelector('.rs, .rr')`), 'the screens of the other version', 30000).catch(() => false)
    check('once no agent works, it makes room, and the other version opens with him still signed in', !!left && !!came && !!screens, 'left ' + !!left + ', came ' + !!came + ', screens ' + !!screens)
  }
} catch (e) {
  const onScreen = await text().catch(() => '(the page does not answer)')
  check('the check ran to its end', false, e.stack + '\n     on the screen: ' + String(onScreen).slice(0, 300))
}
console.log(`\n${passed} passed, ${failed} failed`)
process.exit(failed ? 1 : 0)
