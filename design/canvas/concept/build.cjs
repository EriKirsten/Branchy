// New UI concept: builds a second set of boards from the same short sources in ../t3-src, with the rules in rules.cjs
// applied, for the page "New UI concept" of the canvas "Branchy version 2". The sources themselves are not changed: the
// program goes on drawing the pictures as they are. A concept board is called like its picture with N3 in place of T3
// (N3Home, PopN3HomeModel); a picture as it is today, built beside it to compare, has P3.
// usage: node build.cjs <folder to write into> [canvas.json as published]
// It writes <folder>/project/*.dc.html and, when the published index is given, <folder>/project/canvas.json with the new
// page added and nothing else touched.
const fs = require('fs');
const path = require('path');
const rules = require('./rules.cjs');
const src = path.join(__dirname, '..', 't3-src');
const out = path.join(process.argv[2], 'project');
fs.mkdirSync(out, { recursive: true });
const tokToday = {
  ground: '#08090a', panel: '#0f1011', lift: '#131416', raised: '#17181b', pick: '#1d1e22', hair: '#1c1d21', frame: '#2a2c31', strong: '#3b3e45',
  t1: '#f7f8f8', t2: '#d4d5d9', t3: '#9c9da1', t4: '#7d7f87', green: '#4cc38a', red: '#eb5757', gtint: 'rgba(76,195,138,.13)', rtint: 'rgba(235,87,87,.14)',
  out: 'cubic-bezier(.23,1,.32,1)',
  font: "'Inter', 'Segoe UI', system-ui, sans-serif", serif: "'Cormorant Garamond', Georgia, serif", mono: "'IBM Plex Mono', Consolas, monospace"
};
const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&amp;family=Inter:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500&amp;display=swap">';
const read = (f) => fs.readFileSync(path.join(src, f), 'utf8').split('\r').join('');
const page = (title, helm, body, props, logic) => ['<!doctype html>', '<html lang="en">', '<head>', '<meta charset="utf-8">', '<title>' + title + '</title>', '<script src="./support.js"></script>', '</head>', '<body>', '<x-dc>', '<helmet>', helm, '</helmet>', body, '</x-dc>',
  '<script type="text/x-dc" data-dc-script data-props=\'' + props + '\'>', 'class Component extends DCLogic {', logic, '}', '</script>', '</body>', '</html>', ''].join('\n');
const report = [];
// One exact replacement, which must be found the stated number of times: a rule that no longer fits its source stops the build.
const swap = (text, where, [from, to, times]) => {
  const n = text.split(from).length - 1;
  if (n !== times) throw new Error(where + ': expected ' + times + ' of "' + from.slice(0, 70) + '", found ' + n);
  return text.split(from).join(to);
};
const built = {};
const build = (prefix, withRules, only) => {
  const tok = { ...tokToday, ...(withRules ? rules.tok : {}) };
  const names = Object.keys(tok).sort((a, b) => b.length - a.length);
  const re = new RegExp('\\$(' + names.join('|') + ')\\b', 'g');
  let sharedSrc = read('_shared.css');
  if (withRules) rules.patterns.filter((p) => p.shared).forEach((p) => { let n = 0; sharedSrc = sharedSrc.replace(p.re, (...m) => { n += 1; return typeof p.to === 'function' ? p.to(...m) : m[0].replace(p.re, p.to); }); if (n) report.push(p.id + ' _shared ' + n); });
  if (withRules) { rules.shared.forEach((r) => { sharedSrc = swap(sharedSrc, '_shared.css', r); }); sharedSrc += '\n' + rules.sharedMore; }
  const shared = sharedSrc.split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
  fs.readdirSync(src).filter((f) => f.endsWith('.txt')).forEach((f) => {
    const stem = f.replace('.txt', '');
    if (rules.skip.includes(stem) || (only && !only.includes(stem))) return;
    let text = read(f);
    if (withRules) {
      (rules.local[stem] || []).forEach((r) => { text = swap(text, f, r); });
      rules.patterns.forEach((p) => {
        if (p.files && !p.files.includes(stem)) return;
        let n = 0;
        text = text.replace(p.re, (...m) => { const r = typeof p.to === 'function' ? p.to(...m) : m[0].replace(p.re, p.to); if (r !== m[0]) n += 1; return r; });
        if (n) report.push(p.id + ' ' + stem + ' ' + n);
      });
    }
    const part = {}; let cur = '';
    text.split('\n').forEach((line) => {
      const m = line.match(/^@(title|size|props|plain|css|body|logic)\b ?(.*)$/);
      if (m) { cur = m[1]; part[cur] = m[2] ? [m[2]] : []; } else if (cur) part[cur].push(line);
    });
    const get = (k) => (part[k] || []).join('\n').trim();
    const size = (get('size') || '1440 900').split(' ');
    const props = { $preview: { width: Number(size[0]), height: Number(size[1]) } };
    get('props').split(' ').filter(Boolean).forEach((p) => { props[p] = { editor: null }; });
    const plain = part.plain !== undefined;
    const helm = (plain ? '' : fonts + '\n') + '<style>\n' + (plain ? '' : shared + '\n') + get('css') + '\n</style>';
    let t = page(get('title'), helm, get('body'), JSON.stringify(props), get('logic') || 'renderVals() {\nreturn {};\n}');
    t = t.replace(re, (all, k) => tok[k]);
    const left = (t.match(/\$[a-z][a-z0-9]*/g) || []).filter((x) => x !== '$preview');
    if (left.length) throw new Error('unknown name in ' + f + ': ' + [...new Set(left)].join(' '));
    // the board's own name, and every board it draws or links to, in this set
    t = t.replace(/T3(?=[A-Z])/g, prefix).replace(/(['"])Main\.dc\.html/g, '$1' + prefix + 'Main.dc.html');
    const name = (stem === 'Main' ? prefix + 'Main' : stem.replace(/^T3/, prefix));
    fs.writeFileSync(path.join(out, name + '.dc.html'), t);
    built[name] = { w: Number(size[0]), h: Number(size[1]) };
  });
  return tok;
};
const tokNew = build('N3', true, null);
build('P3', false, rules.today.pieces);
// the boards that show one screen in one of its states
const rows = JSON.parse(read('_rows.json'));
const wrap = (file, screen, start, title, ground) => {
  const body = '<div style="min-height: 900px; background: ' + ground + '">\n<dc-import name="' + screen + '"' + (start ? ' start="' + start + '"' : '') + ' hint-size="100%,900px"></dc-import>\n</div>';
  fs.writeFileSync(path.join(out, file + '.dc.html'), page(title, '<style>body{margin:0;background:' + ground + '}</style>', body, JSON.stringify({ $preview: { width: 1440, height: 900 } }), 'renderVals() {\nreturn {};\n}'));
  built[file] = { w: 1440, h: 900 };
};
const n3 = (s) => (s === 'Main' ? 'N3Main' : s.replace(/T3(?=[A-Z])/, 'N3'));
rows.forEach((r) => r.states.filter((s) => s[1]).forEach((s) => wrap(n3(s[0]), n3(s[5] || r.screen), s[1], 'New UI concept · ' + r.title.replace(/:.*$/, '') + ': ' + s[2], tokNew.ground)));
// the board that says what the concept changes
fs.writeFileSync(path.join(out, 'ConceptRules.dc.html'), fs.readFileSync(path.join(__dirname, 'ConceptRules.dc.html'), 'utf8').split('\r').join(''));
built.ConceptRules = rules.rulesBoard;
console.log(Object.keys(built).length + ' boards written; rules that matched: ' + report.length);
fs.writeFileSync(path.join(process.argv[2], 'report.txt'), report.join('\n') + '\n');
if (!process.argv[3]) process.exit(0);

// ---- the page "New UI concept": the rows of "Third look" once more, each with today's picture at its left
const c = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));
const PAGE = 'concept';
Object.keys(c.boards).forEach((k) => { if (c.boards[k].page === PAGE) delete c.boards[k]; });
Object.keys(c.notes).forEach((k) => { if (c.notes[k].page === PAGE) delete c.notes[k]; });
c.order = c.order.filter((f) => c.boards[f]);
c.noteOrder = (c.noteOrder || []).filter((k) => c.notes[k]);
if (!c.pages.some((p) => p.id === PAGE)) c.pages.push({ id: PAGE, name: 'New UI concept' });
const DX = 1520; const DY = 1340;
const abc = 'abcdefghijklmnopqrstuvwxyz';
const letter = (k) => (k < 26 ? abc[k] : abc[Math.floor(k / 26) - 1] + abc[k % 26]);
const put = (f, b) => { const key = f + '.dc.html'; if (c.boards[key]) throw new Error('placed twice: ' + f); if (!built[f]) throw new Error('not built: ' + f); c.boards[key] = { ...b, page: PAGE }; c.order.push(key); };
const note = (id, n) => { c.notes[id] = { ...n, page: PAGE }; c.noteOrder.push(id); };
put('ConceptRules', { x: 0, y: 0, w: rules.rulesBoard.w, h: rules.rulesBoard.h, title: 'What the interface skills change' });
let y = rules.rulesBoard.h + 560;
rows.forEach((r, i) => {
  const head = (i + 1) + ' · ' + r.title;
  const screen = n3(r.screen);
  const today = r.screen === 'Main' ? 'P3Main' : r.screen.replace(/^T3/, 'P3');
  if (built[today]) put(today, { x: -DX, y, w: built[today].w, h: built[today].h, title: 'Today · ' + r.title.replace(/:.*$/, ''), ...(r.press ? { is_interactive: true, expand: 'fill' } : {}) });
  put(screen, { x: 0, y, w: built[screen].w, h: built[screen].h, title: head, ...(r.press ? { is_interactive: true, expand: 'fill' } : {}) });
  const flat = r.states.filter((s) => !s[4] && !rules.skip.includes(s[0]));
  let tall = Math.max(900, built[screen].h);
  flat.forEach((s, k) => {
    const f = n3(s[0]);
    tall = Math.max(tall, built[f].h);
    put(f, { x: (k + 1) * DX, y, w: built[f].w, h: built[f].h, title: (i + 1) + letter(k) + ' · ' + s[2], ...(s[3] ? { is_interactive: true, expand: 'fill' } : {}) });
  });
  const level = {}; let deepest = 0;
  r.states.filter((s) => s[4]).forEach((s) => {
    const k = flat.findIndex((p) => p[1] === s[4]);
    if (k < 0) throw new Error('no state ' + s[4] + ' to stand under');
    level[k] = (level[k] || 1) + 1; deepest = Math.max(deepest, level[k] - 1);
    put(n3(s[0]), { x: (k + 1) * DX, y: y + 980 * (level[k] - 1), w: 1440, h: 900, title: (i + 1) + letter(k) + '.' + level[k] + ' · ' + s[2], ...(s[3] ? { is_interactive: true, expand: 'fill' } : {}) });
  });
  note('conceptrow' + (i + 1), { x: 0, y: y - 262, text: head, kind: 'title1', maxW: 6000, w: 240, color: 'gray' });
  y += DY + Math.max(980 * deepest, tall - 900);
});
const pieceY = y + 200;
let px = 0;
Object.keys(built).filter((f) => !c.boards[f + '.dc.html']).sort().forEach((f) => {
  put(f, { x: px, y: pieceY, w: built[f].w, h: built[f].h, title: 'Piece · ' + f });
  px += built[f].w + 160;
});
note('concepthead', { kind: 'title1', maxW: 6000, w: 240, x: 0, y: -640, text: 'New UI concept: the same Branchy with the rules of the interface skills applied' });
note('conceptnote', { fill: 'gray', w: 420, x: -620, y: -660, text: rules.pageNote });
note('conceptpieces', { fill: 'gray', w: 420, x: 0, y: pieceY - 170, text: 'Pieces the screens share. N3 is the concept, P3 is the picture as it is today.' });
fs.writeFileSync(path.join(out, 'canvas.json'), JSON.stringify(c));
console.log('page "New UI concept": ' + Object.values(c.boards).filter((b) => b.page === PAGE).length + ' boards; all boards: ' + Object.keys(c.boards).length);
