// Serves the app under /workout-log/, as GitHub Pages does.
// A `release=2` cookie changes sw.js and app.js, to act out a new release.
const http = require('http'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
http.createServer((req, res) => {
  const p = new URL(req.url, 'http://x').pathname;
  if (p === '/other/') return res.writeHead(200, { 'Content-Type': 'text/html' }).end('<link rel="icon" href="data:,">other app');
  const file = path.normalize(path.join(root, p.replace(/^\/workout-log\//, '') || 'index.html'));
  if (!p.startsWith('/workout-log/') || !file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return res.writeHead(404).end();
  let body = fs.readFileSync(file);
  if (/release=2/.test(req.headers.cookie || '')) {
    if (p.endsWith('/sw.js')) body = body.toString().replace(/const VERSION = '.*?'/, "const VERSION = 'release2'");
    if (p.endsWith('/app.js')) body = body + '\nwindow.release = 2;';
  }
  res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'max-age=600' }).end(body);
}).listen(8321);
