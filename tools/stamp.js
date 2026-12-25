// Sets VERSION in sw.js from the contents of every file it caches, so phones notice each release.
// `node tools/stamp.js` updates it, `node tools/stamp.js --check` fails if it is out of date.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), file = path.join(root, 'sw.js');
const sw = fs.readFileSync(file, 'utf8');
const list = [...sw.match(/const FILES = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map(m => m[1] === './' ? 'index.html' : m[1]);
const hash = crypto.createHash('sha256');
for (const f of list) hash.update(f).update(fs.readFileSync(path.join(root, f)));
hash.update(sw.replace(/const VERSION = '.*?'/, ''));
const version = hash.digest('hex').slice(0, 10), next = sw.replace(/const VERSION = '.*?'/, `const VERSION = '${version}'`);
if (process.argv.includes('--check')) {
  if (next !== sw) { console.error('sw.js VERSION is out of date. Run: node tools/stamp.js'); process.exit(1); }
} else fs.writeFileSync(file, next);
console.log('version', version);
