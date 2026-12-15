// The checklists. The list of the old Branchy's functions is in t3-src/_check.json; a line names the boards that show it by
// screen and state ("T3Term:slash"), and the numbers are worked out from t3-src/_rows.json so they stay right when rows move.
// usage: node r37-check.js recover <published T3Check.dc.html>   rebuilds _check.json and the template from a published file
//        node r37-check.js [heights.json]                        writes T3Check and the list of each row
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'branchy-v2', 'project');
const NL = String.fromCharCode(10);
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 't3-src', '_rows.json'), 'utf8'));
const abc = 'abcdefghijklmnopqrstuvwxyz';
const letter = (k) => (k < 26 ? abc[k] : abc[Math.floor(k / 26) - 1] + abc[k % 26]);
// every board that has a number: number -> "Screen:state"
const table = {};
rows.forEach((r, i) => {
  table[String(i + 1)] = r.screen;
  const flat = r.states.filter((s) => !s[4]);
  flat.forEach((s, k) => { table[(i + 1) + letter(k)] = s[1] ? (s[5] || r.screen) + ':' + s[1] : s[0]; });
  r.states.filter((s) => s[4]).forEach((s) => { const p = flat.findIndex((x) => x[1] === s[4]); const lv = r.states.filter((x) => x[4] === s[4]).indexOf(s) + 2; table[(i + 1) + letter(p) + '.' + lv] = r.screen + ':' + s[1]; });
});
const numOf = (sym) => { const n = Object.keys(table).find((k) => table[k] === sym); if (!n) throw new Error('no board for ' + sym); return n; };
const jsonFile = path.join(__dirname, 't3-src', '_check.json');
const tplFile = path.join(__dirname, 't3-src', '_check-template.html');
const whereRe = /const names = \[\[[\s\S]*?\]\];/;
if (process.argv[2] === 'recover') {
  const t0 = fs.readFileSync(process.argv[3], 'utf8').split(String.fromCharCode(13)).join('');
  const a0 = t0.indexOf('const parts = {'); const b0 = t0.indexOf('const key = parts[pr.part]');
  const parts0 = new Function(t0.slice(a0, b0) + '; return parts;')();
  const tok = /\b(\d{1,2}[a-z]{1,2}(?:\.\d)?)\b|\((\d{1,2})\)/g;
  Object.keys(parts0).forEach((k) => parts0[k].groups.forEach((g) => { g[1] = g[1].map((r) => [r[0], r[1], r[2] || '',
    String(r[3] || '').split(' ').filter(Boolean).map((n) => { if (!table[n]) throw new Error('no board numbered ' + n); return table[n]; }),
    /Not a board with columns/.test(r[4] || '') ? r[4] : String(r[4] || '').replace(tok, (all, x, y) => (x && table[x] ? '{' + table[x] + '}' : y && table[y] ? '({' + table[y] + '})' : all))]); }));
  const kick = { home: ['T3Home'], term: ['T3Terms', 'T3Term'], board: ['T3Board'], group: ['T3Group'], task: ['T3Work'], people: ['T3Person'], market: ['T3Market'], settings: ['T3Settings'] };
  fs.writeFileSync(jsonFile, JSON.stringify({ parts: parts0, kick }, null, 1));
  let tpl = t0.slice(0, a0) + '/*PARTS*/' + t0.slice(b0);
  if (!whereRe.test(tpl)) throw new Error('the list of rows is not in the template');
  tpl = tpl.replace(whereRe, () => '/*WHERE*/');
  fs.writeFileSync(tplFile, tpl);
  console.log('recovered the list (' + Object.keys(parts0).join(', ') + ') and the template');
  process.exit(0);
}
const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
const parts = data.parts;
const say = (s) => s.replace(/\{([A-Za-z0-9:]+)\}/g, (all, sym) => numOf(sym));
const order = (x, y) => (parseInt(x, 10) - parseInt(y, 10)) || (x < y ? -1 : x > y ? 1 : 0);
Object.keys(parts).forEach((k) => {
  if (data.kick[k]) { const n = data.kick[k].map(numOf); parts[k].kicker = 'Checklist for row' + (n.length > 1 ? 's ' + n.join(' and ') : ' ' + n[0]); }
  parts[k].groups.forEach((g) => { g[1] = g[1].map((r) => [r[0], r[1], r[2], [...new Set(r[3].map(numOf))].sort(order).join(' '), say(r[4])]); });
});
const src = 'const parts = {' + NL + Object.keys(parts).map((k) => k + ': { title: ' + JSON.stringify(parts[k].title) + ', kicker: ' + JSON.stringify(parts[k].kicker) + ', sub: ' + JSON.stringify(parts[k].sub) + ', groups: [' + NL +
  parts[k].groups.map((g) => '[' + JSON.stringify(g[0]) + ', [' + NL + g[1].map((r) => JSON.stringify(r)).join(',' + NL) + NL + ']]').join(',' + NL) + NL + '] }').join(',' + NL) + NL + '};' + NL;
const where = [['home', 'Home', 'T3Home'], ['term', 'Terminal', 'T3Terms'], ['group', 'Group', 'T3Group'], ['task', 'A task and its agents', 'T3Work'], ['people', 'People', 'T3Person'], ['market', 'Market', 'T3Market'], ['board', 'Studio', 'T3Board'], ['settings', 'Settings', 'T3Settings']];
const t = fs.readFileSync(tplFile, 'utf8').split('/*PARTS*/').join(src).split('/*WHERE*/').join('const names = ' + JSON.stringify(where.map((w) => [w[0], w[1], 'left of row ' + numOf(w[2])]).concat([['all', 'No row yet', 'below']])) + ';');
fs.writeFileSync(path.join(dir, 'T3Check.dc.html'), t);
const heights = process.argv[2] ? JSON.parse(fs.readFileSync(process.argv[2], 'utf8')) : {};
const wraps = [['T3CheckHome', 'home', 1097], ['T3CheckTerm', 'term', 922], ['T3CheckBoard', 'board', 613], ['T3CheckGroup', 'group', 1075], ['T3CheckTask', 'task', 764], ['T3CheckPeople', 'people', 672], ['T3CheckMarket', 'market', 502], ['T3CheckSettings', 'settings', 520]];
wraps.forEach((w) => {
  const h = heights[w[0]] || w[2];
  fs.writeFileSync(path.join(dir, w[0] + '.dc.html'), ['<!doctype html>', '<html lang="en">', '<head>', '<meta charset="utf-8">', '<title>Checklist: ' + parts[w[1]].title + '</title>', '<script src="./support.js"></script>', '</head>', '<body>', '<x-dc>', '<helmet>', '<style>body{margin:0;background:#08090a}</style>', '</helmet>',
    '<div style="min-height: ' + h + 'px; background: #08090a">', '<dc-import name="T3Check" part="' + w[1] + '" hint-size="100%,' + h + 'px"></dc-import>', '</div>', '</x-dc>',
    '<script type="text/x-dc" data-dc-script data-props=\'{"$preview":{"width":' + (['term', 'group', 'task'].includes(w[1]) ? 2160 : 1440) + ',"height":' + h + '}}\'>', 'class Component extends DCLogic {', 'renderVals() {', 'return {};', '}', '}', '</script>', '</body>', '</html>', ''].join(NL));
});
const tot = { y: 0, p: 0, n: 0, x: 0 };
Object.keys(parts).forEach((k) => parts[k].groups.forEach((g) => g[1].forEach((r) => { tot[r[0]] += 1; })));
console.log('all together: ' + tot.y + ' of ' + (tot.y + tot.p + tot.n + tot.x) + ' here, ' + tot.p + ' partly, ' + tot.n + ' not, ' + tot.x + ' left out');
