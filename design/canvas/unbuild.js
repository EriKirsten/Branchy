// Turns the published board files back into the short sources in t3-src (the reverse of t3-build.js), so the work can go
// on after the scratch folder was cleared. The colours and fonts become $names again. Then it builds every source and
// compares the result with the published file, byte for byte.
// usage: node unbuild.js <folder with the published project files>
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const from = process.argv[2];
const src = path.join(__dirname, 't3-src');
const out = path.join(__dirname, 'branchy-v2', 'project');
fs.mkdirSync(src, { recursive: true }); fs.mkdirSync(out, { recursive: true });
const tok = {
  ground: '#08090a', panel: '#0f1011', lift: '#131416', raised: '#17181b', pick: '#1d1e22', hair: '#1c1d21', frame: '#2a2c31', strong: '#3b3e45',
  t1: '#f7f8f8', t2: '#d4d5d9', t3: '#9c9da1', t4: '#85878f', green: '#4cc38a', red: '#eb5757', gtint: 'rgba(76,195,138,.13)', rtint: 'rgba(235,87,87,.14)',
  out: 'cubic-bezier(.23,1,.32,1)',
  font: "'Inter', 'Segoe UI', system-ui, sans-serif", serif: "'Cormorant Garamond', Georgia, serif", mono: "'IBM Plex Mono', Consolas, monospace"
};
const names = Object.keys(tok).sort((a, b) => tok[b].length - tok[a].length);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const back = (t) => {
  if (/\$[a-z][a-z0-9]*\b/.test(t.replace(/\$preview|\$\{|\$&|\$1|\$\)/g, ''))) { /* a dollar name of its own would be turned into a colour by the build */ }
  names.forEach((n) => { t = t.replace(new RegExp(esc(tok[n]) + '(?![0-9A-Za-z_])', 'g'), () => '$' + n); });
  return t;
};
const cut = (t, a, b) => { const i = t.indexOf(a); if (i < 0) throw new Error('no ' + a); const j = t.indexOf(b, i + a.length); if (j < 0) throw new Error('no ' + b); return t.slice(i + a.length, j); };
const boards = fs.readdirSync(from).filter((f) => f.endsWith('.dc.html') && !/^PopT3|^T3Check/.test(f));
const read = (f) => fs.readFileSync(path.join(from, f), 'utf8').split('\r').join('');
// the shared styles: the whole style of a board that has none of its own
const sharedLit = cut(read('T3From.dc.html'), '<style>\n', '\n</style>').replace(/\n+$/, '');
fs.writeFileSync(path.join(src, '_shared.css'), back(sharedLit) + '\n');
let made = 0;
boards.forEach((f) => {
  const t = read(f);
  const helm = cut(t, '<helmet>\n', '\n</helmet>');
  const plain = helm.indexOf('<link ') !== 0;
  let css = cut(helm, '<style>\n', '\n</style>');
  if (!plain) { if (css.indexOf(sharedLit) !== 0) throw new Error('shared styles differ in ' + f); css = css.slice(sharedLit.length).replace(/^\n/, ''); }
  const body = cut(t, '</helmet>\n', '\n</x-dc>');
  const props = JSON.parse(cut(t, "data-props='", "'>"));
  const logic = cut(t, 'class Component extends DCLogic {\n', '\n}\n</script>');
  const size = props.$preview || { width: 1440, height: 900 };
  const list = Object.keys(props).filter((k) => k !== '$preview');
  const parts = ['@title ' + cut(t, '<title>', '</title>')];
  if (size.width !== 1440 || size.height !== 900) parts.push('@size ' + size.width + ' ' + size.height);
  if (list.length) parts.push('@props ' + list.join(' '));
  if (plain) parts.push('@plain');
  if (css.trim()) parts.push('@css\n' + back(css));
  parts.push('@body\n' + back(body));
  parts.push('@logic\n' + back(logic));
  fs.writeFileSync(path.join(src, f.replace('.dc.html', '.txt')), parts.join('\n') + '\n');
  made += 1;
});
console.log(made + ' sources written');
console.log(execFileSync('node', [path.join(__dirname, 't3-build.js')]).toString().trim().split('\n').slice(-3).join('\n'));
let same = 0; const bad = [];
fs.readdirSync(from).filter((f) => f.endsWith('.dc.html')).forEach((f) => {
  const a = read(f); const p = path.join(out, f);
  if (!fs.existsSync(p)) { bad.push(f + ' (not built)'); return; }
  const b = fs.readFileSync(p, 'utf8').split('\r').join('');
  if (a === b) same += 1; else { let i = 0; while (i < a.length && a[i] === b[i]) i += 1; bad.push(f + ' @' + i + ' published: ' + JSON.stringify(a.slice(i - 30, i + 50)) + ' built: ' + JSON.stringify(b.slice(i - 30, i + 50))); }
});
console.log(same + ' built files equal the published ones; different: ' + (bad.length ? '\n' + bad.join('\n') : 'none'));
