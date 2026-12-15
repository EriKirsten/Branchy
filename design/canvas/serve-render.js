// Serves the plain HTML drawings in render-out on this computer only, so they can be looked at in a browser.
const http = require('http');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, 'render-out');
http.createServer((req, res) => {
  const name = path.basename(decodeURIComponent((req.url || '/').split('?')[0])) || 'index.html';
  const file = path.join(root, name);
  if (name === 'index.html') {
    const list = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end('<body style="background:#111;color:#ddd;font:14px monospace">' + list.map((f) => '<a style="color:#b9a5ff;display:block" href="/' + f + '">' + f + '</a>').join('') + '</body>');
    return;
  }
  if (!fs.existsSync(file)) { res.writeHead(404); res.end('not found'); return; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(fs.readFileSync(file));
}).listen(5377, '127.0.0.1', () => console.log('drawings on http://localhost:5377'));
