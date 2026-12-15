// Third look: builds the artboard files from the short sources in t3-src. A source has parts that begin with a line
// "@title", "@size", "@props", "@plain" (no shared styles), "@css", "@body", "@logic". The colours and curves of the look
// are written as $names in the sources and become plain values here, so every board carries the same ones.
// usage: node t3-build.js
const fs = require('fs');
const path = require('path');
const src = path.join(__dirname, 't3-src');
const out = path.join(__dirname, 'branchy-v2', 'project');
const tok = {
  ground: '#08090a', panel: '#0f1011', lift: '#131416', raised: '#17181b', pick: '#1d1e22', hair: '#1c1d21', frame: '#2a2c31', strong: '#3b3e45',
  t1: '#f7f8f8', t2: '#d4d5d9', t3: '#9c9da1', t4: '#85878f', green: '#4cc38a', red: '#eb5757', gtint: 'rgba(76,195,138,.13)', rtint: 'rgba(235,87,87,.14)',
  out: 'cubic-bezier(.23,1,.32,1)',
  font: "'Inter', 'Segoe UI', system-ui, sans-serif", serif: "'Cormorant Garamond', Georgia, serif", mono: "'IBM Plex Mono', Consolas, monospace"
};
const names = Object.keys(tok).sort((a, b) => b.length - a.length);
const re = new RegExp('\\$(' + names.join('|') + ')\\b', 'g');
const fonts = '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@500;600&amp;family=Inter:wght@400;500;600&amp;family=IBM+Plex+Mono:wght@400;500&amp;display=swap">';
const shared = fs.readFileSync(path.join(src, '_shared.css'), 'utf8').split('\r').join('').split('\n').map((l) => l.trim()).filter(Boolean).join('\n');
const page = (title, helm, body, props, logic) => ['<!doctype html>', '<html lang="en">', '<head>', '<meta charset="utf-8">', '<title>' + title + '</title>', '<script src="./support.js"></script>', '</head>', '<body>', '<x-dc>', '<helmet>', helm, '</helmet>', body, '</x-dc>',
  '<script type="text/x-dc" data-dc-script data-props=\'' + props + '\'>', 'class Component extends DCLogic {', logic, '}', '</script>', '</body>', '</html>', ''].join('\n');
let made = 0;
fs.readdirSync(src).filter((f) => f.endsWith('.txt')).forEach((f) => {
  const text = fs.readFileSync(path.join(src, f), 'utf8').split('\r').join('');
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
  if (left.length) console.log('UNKNOWN NAME in', f, [...new Set(left)].join(' '));
  fs.writeFileSync(path.join(out, f.replace('.txt', '.dc.html')), t);
  made += 1;
});
// the boards that show one screen in one of its states
const rows = JSON.parse(fs.readFileSync(path.join(src, '_rows.json'), 'utf8'));
const wraps = rows.reduce((all, r) => all.concat(r.states.filter((s) => s[1]).map((s) => [s[0], s[5] || r.screen, s[1], r.title.replace(/:.*$/, '') + ', third look: ' + s[2]])), []);
wraps.forEach((w) => {
  const body = '<div style="min-height: 900px; background: ' + tok.ground + '">\n<dc-import name="' + w[1] + '" start="' + w[2] + '" hint-size="100%,900px"></dc-import>\n</div>';
  fs.writeFileSync(path.join(out, w[0] + '.dc.html'), page(w[3], '<style>body{margin:0;background:' + tok.ground + '}</style>', body, JSON.stringify({ $preview: { width: 1440, height: 900 } }), 'renderVals() {\nreturn {};\n}'));
  made += 1;
});
console.log(made + ' boards written');
