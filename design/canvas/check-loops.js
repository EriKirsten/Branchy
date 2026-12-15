// For one screen: every {{alias.prop}} inside an <sc-for> must exist on the items of that list, in every given state.
// It walks the template with a stack of open loops, so an alias that is used by several loops is checked against the right list.
const fs = require('fs'); const path = require('path');
const dir = path.join(__dirname, 'branchy-v2', 'project');
class DCLogic {}
global.document = { getElementById: () => null };
const name = process.argv[2]; const starts = (process.argv[3] || '').split(',');
const text = fs.readFileSync(path.join(dir, name + '.dc.html'), 'utf8');
const m = text.match(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/);
const Comp = new Function('DCLogic', m[1] + '\nreturn Component;')(DCLogic);
const body = text.slice(text.indexOf('<x-dc>'), text.indexOf('</x-dc>'));
// tokens: loop opens, loop closes, holes
const re = /<sc-for list="\{\{([\w.]+)\}\}" as="(\w+)"|<\/sc-for>|\{\{([\w.]+)\}\}/g;
const uses = []; // { chain: [{list, as}], alias, prop }
const stack = []; let x;
while ((x = re.exec(body))) {
  if (x[2]) { stack.push({ list: x[1], as: x[2] }); continue; }
  if (x[0] === '</sc-for>') { stack.pop(); continue; }
  const parts = x[3].split('.');
  if (parts.length < 2) continue;
  const at = stack.map((s) => s.as).lastIndexOf(parts[0]);
  if (at < 0) continue;
  uses.push({ chain: stack.slice(0, at + 1).map((s) => ({ ...s })), prop: parts.slice(1).join('.') });
}
let bad = 0; let seen = 0;
const itemsOf = (v, chain) => {
  // every item reachable through the chain of loops
  let scopes = [{}];
  let items = [];
  chain.forEach((lp) => {
    const next = [];
    scopes.forEach((sc) => {
      const p = lp.list.split('.');
      let src = p[0] in sc ? sc[p[0]] : v[p[0]];
      for (let i = 1; i < p.length && src != null; i += 1) src = src[p[i]];
      (Array.isArray(src) ? src : []).forEach((it) => next.push({ ...sc, [lp.as]: it }));
    });
    scopes = next;
    items = next.map((sc) => sc[lp.as]);
  });
  return items;
};
const said = new Set();
starts.forEach((start) => {
  const inst = new Comp(); inst.props = { start }; inst.state = {}; inst.setState = (p) => { inst.state = { ...inst.state, ...p }; };
  let v; try { v = inst.renderVals(); } catch (e) { bad += 1; console.log('ERROR', start, e.message); return; }
  uses.forEach((u) => {
    itemsOf(v, u.chain).forEach((it) => {
      seen += 1;
      let val = it;
      u.prop.split('.').forEach((k) => { val = val == null ? undefined : val[k]; });
      const key = u.chain.map((c) => c.list).join(' > ') + ' .' + u.prop;
      if (val === undefined && !said.has(key)) { said.add(key); bad += 1; console.log('MISSING', key, 'in state', JSON.stringify(start)); }
    });
  });
});
console.log(name, 'loop holes looked at', seen, 'times,', bad, 'missing');
