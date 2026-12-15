// Third look: the check of the whole canvas. For every screen in t3-src/_rows.json it draws every state of the screen (the
// ones that have a board and any other name in its "const pre"), presses every function twice, and checks the loops, the
// links and the imports; then the pieces and the checklists.
// usage: node t3-check-all.js
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 't3-src', '_rows.json'), 'utf8'));
const dir = path.join(__dirname, 'branchy-v2', 'project');
const screens = {};
rows.forEach((r) => { screens[r.screen] = (screens[r.screen] || ['']).concat(r.states.filter((s) => s[1] && !s[5]).map((s) => s[1])); r.states.filter((s) => !s[1]).forEach((s) => { screens[s[0]] = screens[s[0]] || ['']; }); });
rows.forEach((r) => r.states.filter((s) => s[1] && s[5]).forEach((s) => { screens[s[5]] = (screens[s[5]] || ['']).concat(s[1]); }));
['T3Rail', 'T3Face', 'T3Models', 'T3Look', 'T3Viewer'].forEach((n) => { screens[n] = ['']; });
let states = 0; let presses = 0; let bad = 0; let missing = 0; let notes = 0;
Object.keys(screens).forEach((name) => {
  const text = fs.readFileSync(path.join(dir, name + '.dc.html'), 'utf8');
  const pre = (text.match(/const pre = \{([\s\S]*?)\};\n/) || [0, ''])[1];
  const all = [...new Set(screens[name].concat((pre.match(/(^|[\s,{])([a-z][a-z0-9]*): \{/g) || []).map((m) => m.replace(/[^a-z0-9]/g, '')).filter((k) => new RegExp('(^|\\n|, |\\{ ?)' + k + ': \\{').test(pre) && !/^(on|ed)$/.test(k))))];
  const out = execFileSync('node', [path.join(__dirname, 't3-one.js'), name, all.join(',')], { env: { ...process.env, BRANCHY_DESIGN: 'branchy-v2' } }).toString();
  const m = out.match(/(\d+) states drawn, (\d+) presses, (\d+) errors/);
  const l = out.match(/looked at \d+ times, (\d+) missing/);
  states += Number(m[1]); presses += Number(m[2]); bad += Number(m[3]); missing += Number(l[1]);
  const lines = out.split('\n').filter((x) => /RENDER|PRESS|MISSING|LINK|IMPORT|NO SUCH STATE|UNKNOWN NAME/.test(x));
  notes += lines.length;
  if (lines.length || Number(m[3]) || Number(l[1])) console.log(name + '\n' + lines.slice(0, 8).join('\n'));
});
// the checklists: every part draws
class DCLogic {}
const ct = fs.readFileSync(path.join(dir, 'T3Check.dc.html'), 'utf8');
const Comp = new Function('DCLogic', ct.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/)[1] + '\nreturn Component;')(DCLogic);
['all', 'home', 'term', 'board', 'group', 'task', 'people', 'market', 'settings'].forEach((part) => { try { const i = new Comp(); i.props = { part }; i.state = {}; JSON.stringify(i.renderVals()); states += 1; } catch (e) { bad += 1; console.log('CHECKLIST', part, e.message); } });
console.log(Object.keys(screens).length + ' screens and pieces: ' + states + ' states drawn, ' + presses + ' presses, ' + bad + ' errors, ' + missing + ' missing in loops, ' + notes + ' other notes');
