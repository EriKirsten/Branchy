// Draws a board to plain HTML from its source, for looking at it without the canvas: the logic is run once, the holes are
// filled, the loops and conditions are unfolded and imported pieces are drawn in place. Nothing can be pressed in the result
// and nothing moves; it shows the layout and the look of one state.
// usage: node render-static.js <Screen> <state,state,...>   (an empty name is the default state)
const fs = require('fs');
const path = require('path');
const dir = path.join(__dirname, 'branchy-v2', 'project');
const out = path.join(__dirname, 'render-out');
class DCLogic {}
global.document = { getElementById: () => null };
global.setTimeout = () => 0;
global.setInterval = () => 0;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const styles = [];
const comps = {};
const load = (name) => {
  if (comps[name]) return comps[name];
  const text = fs.readFileSync(path.join(dir, name + '.dc.html'), 'utf8');
  const m = text.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/);
  const Comp = new Function('DCLogic', m[1] + '\nreturn Component;')(DCLogic);
  let body = text.slice(text.indexOf('<x-dc>') + 6, text.indexOf('</x-dc>'));
  const h = body.match(/<helmet>([\s\S]*?)<\/helmet>/);
  if (h) { if (!styles.includes(h[1])) styles.push(h[1]); body = body.replace(h[0], ''); }
  comps[name] = { Comp, body };
  return comps[name];
};
const look = (pathStr, scopes) => {
  if (pathStr === 'true') return true;
  if (pathStr === 'false') return false;
  const parts = pathStr.split('.');
  let v;
  for (let i = scopes.length - 1; i >= 0; i -= 1) { if (Object.prototype.hasOwnProperty.call(scopes[i], parts[0])) { v = scopes[i][parts[0]]; break; } }
  for (let i = 1; i < parts.length; i += 1) v = v == null ? undefined : v[parts[i]];
  return v;
};
const fill = (s, scopes) => s.replace(/\{\{([\w.]+)\}\}/g, (all, p) => { const v = look(p, scopes); return v == null || typeof v === 'function' || typeof v === 'object' ? '' : esc(v); });
// the end of the element that opens at `from` (which points at "<tag"), counting the same tag nested inside it
const endOf = (s, from, tag) => {
  let depth = 0; let i = from;
  const open = '<' + tag; const close = '</' + tag + '>';
  while (i < s.length) {
    const a = s.indexOf(open, i); const b = s.indexOf(close, i);
    if (b < 0) throw new Error('unclosed ' + tag);
    if (a >= 0 && a < b && /[\s>]/.test(s.charAt(a + open.length))) { depth += 1; i = a + open.length; } else { depth -= 1; i = b + close.length; if (depth === 0) return { inner: b, end: i }; }
  }
  throw new Error('unclosed ' + tag);
};
const attr = (tagText, name) => { const m = tagText.match(new RegExp('\\s' + name + '="([^"]*)"')); return m ? m[1] : undefined; };
const expand = (s, scopes, depth) => {
  let res = ''; let i = 0;
  while (i < s.length) {
    const cands = ['<sc-for ', '<sc-if ', '<dc-import '].map((t) => ({ t, at: s.indexOf(t, i) })).filter((c) => c.at >= 0).sort((a, b) => a.at - b.at);
    if (!cands.length) { res += fill(s.slice(i), scopes); break; }
    const c = cands[0];
    res += fill(s.slice(i, c.at), scopes);
    const gt = s.indexOf('>', c.at);
    const tagText = s.slice(c.at, gt + 1);
    if (c.t === '<dc-import ') {
      const close = s.indexOf('</dc-import>', gt);
      const name = attr(tagText, 'name');
      const props = {};
      (tagText.match(/\s[\w-]+="[^"]*"/g) || []).forEach((a) => { const k = a.trim().split('=')[0]; if (k !== 'name' && k !== 'hint-size') props[k.replace(/-([a-z])/g, (x, y) => y.toUpperCase())] = fill(a.slice(a.indexOf('"') + 1, -1), scopes).replace(/&amp;/g, '&'); });
      res += depth > 4 ? '' : draw(name, props, depth + 1);
      i = close + '</dc-import>'.length;
      continue;
    }
    const tag = c.t === '<sc-for ' ? 'sc-for' : 'sc-if';
    const e = endOf(s, c.at, tag);
    const inner = s.slice(gt + 1, e.inner);
    if (tag === 'sc-if') {
      const v = look((attr(tagText, 'value') || '').replace(/[{}]/g, ''), scopes);
      if (v) res += expand(inner, scopes, depth);
    } else {
      const list = look((attr(tagText, 'list') || '').replace(/[{}]/g, ''), scopes);
      const as = attr(tagText, 'as');
      (Array.isArray(list) ? list : []).forEach((item) => { res += expand(inner, scopes.concat({ [as]: item }), depth); });
    }
    i = e.end;
  }
  return res;
};
const draw = (name, props, depth) => {
  const c = load(name);
  const inst = new c.Comp();
  inst.props = props || {};
  inst.state = {};
  inst.setState = () => {};
  let v;
  try { if (inst.componentDidMount) { /* not run: nothing moves here */ } v = inst.renderVals(); } catch (e) { return '<div style="color:#ff8f96">' + esc(name + ': ' + e.message) + '</div>'; }
  return expand(c.body, [v], depth || 0);
};
const page = (name, start) => {
  
  let html = draw(name, start ? { start } : {}, 0);
  html = html.replace(/<textarea([^>]*?)\svalue="([^"]*)"([^>]*)><\/textarea>/g, '<textarea$1$3>$2</textarea>');
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>' + esc(name + ' ' + (start || 'default')) + '</title>' + styles.join('\n') + '</head><body style="margin:0;width:1440px">' + html + '</body></html>';
};
const name = process.argv[2];
const starts = (process.argv[3] || '').split(',');
if (!fs.existsSync(out)) fs.mkdirSync(out);
starts.forEach((start) => {
  const file = path.join(out, name + '-' + (start || 'default') + '.html');
  fs.writeFileSync(file, page(name, start));
  console.log('drew', file);
});
