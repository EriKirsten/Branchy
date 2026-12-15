// The film of Branchy (docs/film/film.html), written to a file. It serves the project folder to a headless
// Edge and either takes single pictures of the film (stills) or films it as it runs (record). No program is
// installed for it: the browser writes the video itself. Run it on Windows, from anywhere:
//   node film.mjs <project folder> stills 2,7,14   ->  docs/film/out/still-<second>.png
//   node film.mjs <project folder> record          ->  docs/film/out/branchy.mp4 (.webm where the browser writes no mp4)
// The last line of the film is the address in film.html (END); another one goes in with  ?end=  on the page.
import { spawn } from 'node:child_process'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs'
import { join, extname } from 'node:path'
const [dir, what, arg] = process.argv.slice(2)
const outDir = join(dir, 'docs', 'film', 'out'); mkdirSync(outDir, { recursive: true })
const types = { '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.woff2': 'font/woff2' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (path.includes('..')) { res.writeHead(400); res.end(); return }
  if (req.method === 'PUT' && path.startsWith('/put/')) { const parts = []; req.on('data', (d) => parts.push(d)); req.on('end', () => { writeFileSync(join(outDir, path.slice(5)), Buffer.concat(parts)); res.writeHead(200); res.end('kept') }); return }
  try { const body = readFileSync(join(dir, path)); res.writeHead(200, { 'content-type': types[extname(path)] || 'application/octet-stream' }); res.end(body) } catch { res.writeHead(404); res.end('not found') }
}).listen(5342, '127.0.0.1')
const profile = join(outDir, 'profile')
const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--remote-debugging-port=9379', '--user-data-dir=' + profile, '--window-size=1920,1080', '--mute-audio', '--no-first-run', '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required', 'http://127.0.0.1:5342/docs/film/film.html'], { stdio: 'ignore' })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
let target
for (let i = 0; i < 40 && !target; i++) { await sleep(500); try { target = (await (await fetch('http://127.0.0.1:9379/json')).json()).find((t) => t.type === 'page' && t.url.includes('5342')) } catch {} }
const ws = new WebSocket(target.webSocketDebuggerUrl)
await new Promise((r) => ws.addEventListener('open', r))
let n = 0
const waits = new Map()
ws.addEventListener('message', (m) => { const d = JSON.parse(m.data); if (d.id && waits.has(d.id)) { waits.get(d.id)(d); waits.delete(d.id) } })
const send = (method, params = {}) => new Promise((r) => { const id = ++n; waits.set(id, r); ws.send(JSON.stringify({ id, method, params })) })
const ev = async (expression) => { const d = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); return d.result?.exceptionDetails ? 'ERROR ' + JSON.stringify(d.result.exceptionDetails.exception?.description || d.result.exceptionDetails.text) : d.result?.result?.value }
await send('Emulation.setDeviceMetricsOverride', { width: 1920, height: 1080, deviceScaleFactor: 1, mobile: false })
for (let i = 0; i < 60 && (await ev('typeof film')) !== 'object'; i++) await sleep(250) // the page may still be loading
console.log('ready', await ev('film.ready'))
if (what === 'stills') {
  for (const second of arg.split(',')) {
    await ev(`film.draw(${Number(second)})`)
    const r = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 1920, height: 1080, scale: 1 } })
    writeFileSync(join(outDir, 'still-' + second + '.png'), Buffer.from(r.result.data, 'base64'))
  }
  console.log('stills', arg)
} else {
  const kinds = ['video/mp4;codecs=avc1.640028', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm']
  const can = await ev(`JSON.stringify(${JSON.stringify(kinds)}.filter((k) => MediaRecorder.isTypeSupported(k)))`)
  console.log('the browser can write', can)
  const type = arg || JSON.parse(can)[0]
  console.log('filming as', type)
  console.log(await ev(`record(${JSON.stringify(type)}, 14000000)`))
}
ws.close(); edge.kill(); server.close(); await sleep(800)
try { rmSync(profile, { recursive: true, force: true }) } catch {}
process.exit(0)
