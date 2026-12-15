// Third look: builds ONE screen from its source and checks it. It writes only that screen's board file.
// usage: node t3-one.js <Name> "<state,state,...>"     (begin the list with a comma to include the default state)
// It 1 builds t3-src/<Name>.txt, 2 draws every state and presses every function it returns twice, 3 checks that every
// value used inside a loop exists, 4 writes a plain HTML drawing per state into render-out/<Name>-<state|default>.html
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const name = process.argv[2];
const states = (process.argv[3] === undefined ? '' : process.argv[3]).split(',');
const env = { ...process.env, BRANCHY_DESIGN: 'branchy-v2' };
const run = (file, args) => execFileSync('node', [path.join(__dirname, file)].concat(args), { env }).toString().trim();
console.log(run('t3-build.js', [name]));
class DCLogic {}
global.document = { getElementById: () => null };
global.setTimeout = () => 0; global.clearTimeout = () => {}; global.setInterval = () => 0; global.clearInterval = () => {};
const text = fs.readFileSync(path.join(__dirname, 'branchy-v2', 'project', name + '.dc.html'), 'utf8');
const Comp = new Function('DCLogic', text.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1] + '\nreturn Component;')(DCLogic);
const make = (props) => { const i = new Comp(); i.props = props; i.state = {}; i.setState = (p) => { i.state = { ...i.state, ...p }; }; return i; };
const el = { getBoundingClientRect: () => ({ left: 248, top: 0, width: 1192, height: 900 }) };
const fake = () => ({ target: { value: 'Abcdefg' }, key: 'Enter', shiftKey: false, clientX: 600, clientY: 400, deltaY: 0, preventDefault() {}, stopPropagation() {}, currentTarget: el, dataTransfer: { getData: () => '', setData() {}, effectAllowed: '', types: [] } });
const collect = (v, p, out, depth, seen) => { if (!v || typeof v !== 'object' || depth > 5 || seen.has(v)) return; seen.add(v); Object.keys(v).forEach((k) => { const x = v[k]; if (typeof x === 'function') out.push(p + '.' + k); else collect(x, p + '.' + k, out, depth + 1, seen); }); };
const get = (obj, p) => p.split('.').slice(1).reduce((o, k) => (o == null ? o : o[k]), obj);
const pre = (text.match(/const pre = \{([\s\S]*?)\};\n/) || [0, ''])[1];
let drawn = 0; let presses = 0; let bad = 0;
states.forEach((start) => {
  if (start && !pre.includes(start + ':')) { bad += 1; console.log('NO SUCH STATE in "const pre":', start); }
  const list = [];
  try { const v = make({ start }).renderVals(); JSON.stringify(v, (k, x) => (typeof x === 'function' ? undefined : x)); collect(v, '', list, 0, new Set()); drawn += 1; }
  catch (e) { bad += 1; console.log('RENDER', JSON.stringify(start), e.message); return; }
  list.forEach((p) => {
    const inst = make({ start });
    try { const fn = get(inst.renderVals(), p); if (typeof fn !== 'function') return; fn(fake()); presses += 1; inst.renderVals(); const again = get(inst.renderVals(), p); if (typeof again === 'function') { again(fake()); presses += 1; inst.renderVals(); } }
    catch (e) { bad += 1; console.log('PRESS', JSON.stringify(start), p, e.message); }
  });
});
console.log(drawn + ' states drawn, ' + presses + ' presses, ' + bad + ' errors');
const loops = run('check-loops.js', [name, states.join(',')]).split('\n');
console.log(loops.filter((l) => /MISSING|ERROR/.test(l)).slice(0, 12).concat(loops[loops.length - 1]).join('\n'));
// links and imports must name a board that exists or is in the plan of this look
const planned = ['Main', 'T3From', 'T3Motion', 'T3Looks', 'T3Home', 'T3Terms', 'T3Term', 'T3Group', 'T3Groups', 'T3Market', 'T3Work', 'T3Person', 'T3Board', 'T3Settings', 'T3Rail', 'T3Face', 'T3Models', 'T3Look', 'T3Viewer'];
(text.match(/[A-Za-z0-9]+\.dc\.html/g) || []).forEach((h) => { const n = h.replace('.dc.html', ''); if (!planned.includes(n) && !/^PopT3[A-Z]/.test(n)) console.log('LINK LEAVES THE LOOK:', h); });
(text.match(/<dc-import name="([A-Za-z0-9]+)"/g) || []).forEach((m) => { const n = m.split('"')[1]; if (!['T3Rail', 'T3Face', 'T3Models', 'T3Viewer', 'T3Look'].includes(n)) console.log('IMPORT NOT ALLOWED:', n); });
const colours = [...new Set((text.replace(/<style>[\s\S]*?<\/style>/, '').match(/#[0-9a-fA-F]{6}\b/g) || []).map((c) => c.toLowerCase()))];
console.log('colours used: ' + colours.join(' '));
console.log(run('render-static.js', [name, states.join(',')]).split('\n').map((l) => l.replace(/^drew .*render-out./, 'drew ')).join(', '));
