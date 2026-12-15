// Version 2, round 36: lays the canvas out from t3-src/_rows.json. One page, "Third look".
// A state whose fifth value names another state of the same row is another version of it and stands below that one (a second
// below the first); the rows after it move down. After "z" the boards of a row are lettered "aa", "ab", ...
// usage: node merge-v9.js <canvas.json as published>
// It writes canvas.json, and r36-files.json: every file to publish, with null for every published board that leaves.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'branchy-v2', 'project');
const c = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const before = Object.keys(c.boards);
const keepNotes = {};
Object.keys(c.notes).forEach((k) => { if (!/^third/.test(k)) keepNotes[k] = c.notes[k]; });
c.boards = {};
c.notes = { ...keepNotes };
c.pages = [{ id: 'third', name: 'Third look' }];
c.launch = { view: 'canvas', page: 'third' };
const DX = 1520;
const DY = 1340;
const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 't3-src', '_rows.json'), 'utf8'));
const abc = 'abcdefghijklmnopqrstuvwxyz';
const letter = (k) => (k < 26 ? abc[k] : abc[Math.floor(k / 26) - 1] + abc[k % 26]);
const put = (f, b) => { if (c.boards[f]) throw new Error('placed twice: ' + f); c.boards[f] = { ...b, page: 'third' }; };
const order = [];
const noteOrder = [];
let y = 0;
rows.forEach((r, i) => {
  const head = (i + 1) + ' · ' + r.title;
  if (r.check) {
    put(r.check + '.dc.html', { x: -(r.checkW + 160), y, w: r.checkW, h: r.checkH + 24, title: 'Checklist · ' + (i === 0 ? 'the whole canvas, and what has no row yet' : r.title.replace(/:.*$/, '')) });
    order.push(r.check + '.dc.html');
  }
  const sizeOf = (f) => { const t = fs.readFileSync(path.join(dir, f + '.dc.html'), 'utf8'); const m = t.match(/"\$preview":\{"width":(\d+),"height":(\d+)\}/); return m ? { w: Number(m[1]), h: Number(m[2]) } : { w: 1440, h: 900 }; };
  const b = { x: 0, y, ...sizeOf(r.screen), title: head };
  if (r.press) { b.is_interactive = true; b.expand = 'fill'; }
  put(r.screen + '.dc.html', b);
  order.push(r.screen + '.dc.html');
  const flat = r.states.filter((s) => !s[4]);
  let tall = Math.max(900, b.h);
  flat.forEach((s, k) => {
    const sz = sizeOf(s[0]);
    const sb = { x: (k + 1) * DX, y, w: sz.w, h: sz.h, title: (i + 1) + letter(k) + ' · ' + s[2] };
    if (s[3]) { sb.is_interactive = true; sb.expand = 'fill'; }
    tall = Math.max(tall, sz.h);
    put(s[0] + '.dc.html', sb);
    order.push(s[0] + '.dc.html');
  });
  const under = r.states.filter((s) => s[4]);
  const level = {};
  let deepest = 0;
  under.forEach((s) => {
    const k = flat.findIndex((p) => p[1] === s[4]);
    if (k < 0) throw new Error('no state ' + s[4] + ' to stand under');
    level[k] = (level[k] || 1) + 1;
    deepest = Math.max(deepest, level[k] - 1);
    const sb = { x: (k + 1) * DX, y: y + 980 * (level[k] - 1), w: 1440, h: 900, title: (i + 1) + letter(k) + '.' + level[k] + ' · ' + s[2] };
    if (s[3]) { sb.is_interactive = true; sb.expand = 'fill'; }
    put(s[0] + '.dc.html', sb);
    order.push(s[0] + '.dc.html');
  });
  c.notes['thirdrow' + (i + 1)] = { x: 0, y: y - 262, text: head, kind: 'title1', maxW: 6000, w: 240, color: 'gray', page: 'third' };
  noteOrder.push('thirdrow' + (i + 1));
  y += DY + Math.max(980 * deepest, tall - 900);
});
const pieceY = y + 200;
put('T3Rail.dc.html', { x: 0, y: pieceY, w: 240, h: 900, title: 'Piece · The left side', is_interactive: true });
put('T3Face.dc.html', { x: 400, y: pieceY, w: 96, h: 96, title: 'Piece · The face of a model, and what it does' });
put('T3Models.dc.html', { x: 620, y: pieceY, w: 300, h: 440, title: 'Piece · The list of models', is_interactive: true });
put('T3Look.dc.html', { x: 1040, y: pieceY, w: 520, h: 320, title: 'Piece · One appearance on a small window' });
put('T3Viewer.dc.html', { x: 1680, y: pieceY, w: 1440, h: 900, title: 'Piece · A file opened: the viewer every screen uses', is_interactive: true, expand: 'fill' });
order.push('T3Rail.dc.html', 'T3Face.dc.html', 'T3Models.dc.html', 'T3Look.dc.html', 'T3Viewer.dc.html');
c.notes.thirdhead = { kind: 'title1', maxW: 6000, w: 240, x: 0, y: -640, text: 'Branchy: the page as a panel, faces that show what their agent does', page: 'third' };
c.notes.thirdnote = { fill: 'gray', w: 420, x: -620, y: -660, text: 'Example data; nothing is built yet. Press Play on a screen before you click in it; the faces move by themselves. Each row is one screen with its states to the right of it, and its checklist to the left. Board 1b shows every movement by itself, 1c the appearances. Where a board has another version to compare, it stands right under the first.', page: 'third' };
c.notes.thirdcheck = { kind: 'title1', maxW: 2200, w: 240, x: -1600, y: -262, text: 'Checklists: what the old Branchy does, and whether it is here', color: 'gray', page: 'third' };
c.notes.thirdpieces = { fill: 'gray', w: 420, x: 0, y: pieceY - 170, text: 'Pieces the screens share.', page: 'third' };
c.order = order;
c.noteOrder = Object.keys(keepNotes).concat(['thirdhead', 'thirdnote', 'thirdcheck'], noteOrder, ['thirdpieces']);
const missing = Object.keys(c.boards).filter((f) => !fs.existsSync(path.join(dir, f)));
fs.writeFileSync(path.join(dir, 'canvas.json'), JSON.stringify(c, null, 2) + '\n');
const files = {};
Object.keys(c.boards).forEach((f) => { files['project/' + f] = 'project/' + f; });
before.filter((f) => !c.boards[f]).forEach((f) => { files['project/' + f] = null; });
fs.writeFileSync(path.join(__dirname, 'r36-files.json'), JSON.stringify(files));
const bs = Object.keys(c.boards).map((f) => ({ f, ...c.boards[f] }));
let over = 0;
bs.forEach((a, i) => bs.slice(i + 1).forEach((b) => { if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) { over += 1; console.log('OVERLAP', a.f, b.f); } }));
console.log(Object.keys(c.boards).length, 'boards;', before.filter((f) => !c.boards[f]).length, 'published boards leave:', before.filter((f) => !c.boards[f]).join(' ') || 'none', '; kept notes of his:', Object.keys(keepNotes).length, '; missing files:', missing.join(', ') || 'none', '; overlaps:', over);
