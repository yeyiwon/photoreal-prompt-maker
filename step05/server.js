// 자동 분석 화면을 이 컴퓨터에서만 연다: node step05/server.js → http://localhost:4175/step05/
// /look은 이미지를 이 Mac의 Apple 모델로 본다. 받은 이미지는 저장하거나 밖으로 보내지 않는다.
const http = require('node:http'); const fs = require('node:fs'); const path = require('node:path'); const { spawn, spawnSync } = require('node:child_process');
const ROOT = path.join(__dirname, '..'); const SRC = path.join(__dirname, 'look.swift'); const BIN = path.join(ROOT, '.build/step05-look'); const PORT = Number(process.env.PORT ?? 4175); const MAX = 40e6;
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const PUBLIC = ['step05/index.html', 'step05/app.js', 'step05/judge.js', 'step04/detect.js', 'step04/area.js', 'style.css', 'rules.js', 'library.js', 'engine.js', 'v2/prompt.js', 'v2/edges.js', 'step02/measure.js', 'simple/compose.js', 'simple/region.js', 'simple/check.js'];

let problem = '';
function prepare() {
  if (process.platform !== 'darwin') return '나눠서 보기는 macOS에서만 됩니다.';
  if (!fs.existsSync(BIN) || fs.statSync(BIN).mtimeMs < fs.statSync(SRC).mtimeMs) {
    fs.mkdirSync(path.dirname(BIN), { recursive: true }); const built = spawnSync('xcrun', ['swiftc', '-O', '-parse-as-library', SRC, '-o', BIN], { encoding: 'utf8' });
    if (built.status !== 0) { console.error(built.stderr || built.error); return '나눠서 보기를 준비하려면 macOS 27과 Xcode 27이 있어야 합니다.'; }
  }
  try { if (JSON.parse(spawnSync(BIN, ['--check'], { encoding: 'utf8' }).stdout).ok) return ''; } catch { /* 아래 안내로 */ }
  return '나눠서 보려면 macOS 27에서 Apple Intelligence를 켜야 합니다.';
}
let queue = Promise.resolve(); // 모델이 하나라 한 번에 한 건씩 본다
const look = (body, res) => new Promise((done) => {
  if (res.destroyed) return done(null);
  const child = spawn(BIN); let out = ''; const stop = () => child.kill(); const timer = setTimeout(stop, 240000); res.on('close', stop);
  child.stdout.on('data', (d) => { out += d; }); child.stdin.on('error', () => {}); child.on('error', () => done({ error: 'failed' }));
  child.on('close', () => { clearTimeout(timer); res.off('close', stop); try { done(JSON.parse(out)); } catch { done({ error: 'failed' }); } }); child.stdin.end(body);
});
const server = http.createServer((req, res) => {
  const json = (code, body) => { if (!res.destroyed) res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body)); };
  const host = req.headers.host || ''; const { port } = server.address(); // 다른 웹사이트가 이 주소로 요청하지 못하게 한다
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(host) || (req.headers.origin && req.headers.origin !== `http://${host}`)) return json(403, { error: 'forbidden' });
  const url = req.url.split('?')[0];
  if (url === '/look' && req.method === 'GET') return json(200, { problem });
  if (url === '/look' && req.method === 'POST') {
    if (problem) { req.resume(); return json(503, { error: 'unavailable', problem }); }
    const parts = []; let size = 0; req.on('data', (d) => { size += d.length; if (size <= MAX) parts.push(d); });
    req.on('end', () => { if (size > MAX) return json(413, { error: 'too-large' }); queue = queue.then(() => look(Buffer.concat(parts), res)).then((r) => r && json(r.error ? 422 : 200, r)); return undefined; });
    return undefined;
  }
  const file = url.endsWith('/') ? `${url.slice(1)}index.html` : url.slice(1);
  if (req.method !== 'GET' || !PUBLIC.includes(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': `${TYPES[path.extname(file)]}; charset=utf-8`, 'cache-control': 'no-cache' }); return fs.createReadStream(path.join(ROOT, file)).pipe(res);
});
if (require.main === module) {
  problem = prepare(); if (problem) console.log(problem);
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `${PORT}번 포트를 이미 쓰고 있습니다.` : e); process.exit(1); });
  server.listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${server.address().port}/step05/ 에서 열렸습니다.`));
}
module.exports = { server };
