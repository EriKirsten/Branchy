// Round 34: on the page "Third look" every link, import and state must resolve inside the page, and no boards overlap.
// It also writes the list of files to publish (r34-files.json): every board file of the third look.
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'branchy-v2', 'project');
const c = JSON.parse(fs.readFileSync(path.join(dir, 'canvas.json'), 'utf8'));
const files = Object.keys(c.boards).filter((f) => c.boards[f].page === 'third');
let bad = 0;
files.forEach((f) => {
  const t = fs.readFileSync(path.join(dir, f), 'utf8');
  (t.match(/[A-Za-z0-9]+\.dc\.html/g) || []).forEach((h) => {
    if (!fs.existsSync(path.join(dir, h))) { bad += 1; console.log('LINK', f, h); } else if (!c.boards[h] || c.boards[h].page !== 'third') { bad += 1; console.log('LEAVES THE LOOK', f, h); }
  });
  (t.match(/<dc-import name="([A-Za-z0-9]+)"/g) || []).forEach((m) => {
    const n = m.split('"')[1] + '.dc.html';
    if (!fs.existsSync(path.join(dir, n))) { bad += 1; console.log('IMPORT', f, n); } else if (!c.boards[n] || c.boards[n].page !== 'third') { bad += 1; console.log('IMPORT LEAVES', f, n); }
  });
  const w = t.match(/<dc-import name="([A-Za-z0-9]+)" start="([a-z0-9]+)"/);
  if (w) { const s = fs.readFileSync(path.join(dir, w[1] + '.dc.html'), 'utf8'); const pre = s.match(/const pre = \{([\s\S]*?)\};\n/); if (!pre || !pre[1].includes(w[2] + ':')) { bad += 1; console.log('STATE', f, w[2]); } }
  if (/Not drawn in this look/.test(t)) console.log('says "not drawn":', f, (t.match(/Not drawn in this look[^"<]*/g) || []).length);
});
const bs = files.map((f) => ({ f, ...c.boards[f] }));
bs.forEach((a, i) => bs.slice(i + 1).forEach((b) => { if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) { bad += 1; console.log('OVERLAP', a.f, b.f); } }));
const map = {};
files.forEach((f) => { map['project/' + f] = 'project/' + f; });
fs.writeFileSync(path.join(__dirname, 'r34-files.json'), JSON.stringify(map));
console.log(files.length, 'boards on the third look checked,', bad, 'bad');
