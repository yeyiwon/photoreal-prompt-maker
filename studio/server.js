// 스튜디오를 이 컴퓨터에서만 연다: node studio/server.js → http://localhost:4176/
// /open은 .skp를 공통 모델 자료로 바꾼다. 받은 파일은 임시 폴더에 두었다가 바로 지우고 밖으로 보내지 않는다.
const http = require('node:http'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const { spawn } = require('node:child_process');
const { pipeline } = require('node:stream/promises'); const { Transform } = require('node:stream');
const { findPython } = require('../server.js');
const PORT = Number(process.env.PORT ?? 4176); const MAX = 600e6; const READ = path.join(__dirname, 'skp.py');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.zip': 'application/zip' };
const FILES = new Set(['index.html', 'studio.css', 'app.js', 'model.js', 'engine.js', 'maps.js', 'compare.js', 'handoff.js', 'facts.js', 'skp-worker.js', 'skp-web.zip']);
// 프롬프트와 비교 엔진은 기존 파일을 그대로 쓴다
const LIB = new Set(['rules.js', 'library.js', 'engine.js', 'v2/prompt.js', 'v2/edges.js', 'step02/measure.js', 'simple/compose.js', 'simple/region.js', 'simple/check.js', 'step04/area.js', 'step04/detect.js', 'step05/judge.js']);
const WHY = { 'not-skp': 'SketchUp 파일이 아니거나 앞부분이 손상된 파일입니다.', version: '아직 읽을 수 없는 새 SketchUp 형식입니다. SketchUp에서 2027 이하 버전으로 저장해 주세요.' };
let python;

async function open(req, res, json) {
  python ??= findPython(); if (!python) { req.resume(); return json(503, { problem: '.skp 파일을 읽으려면 Blender 5가 설치되어 있어야 합니다. .glb 파일은 지금도 열 수 있습니다.' }); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-')); const from = path.join(dir, 'model.skp'); const to = path.join(dir, 'model.bin');
  try {
    let size = 0; const limit = new Transform({ transform(d, _, next) { size += d.length; next(size > MAX ? Error('big') : null, d); } });
    try { await pipeline(req, limit, fs.createWriteStream(from)); } catch (e) { if (e.message !== 'big') throw e; return json(413, { problem: '파일이 600MB를 넘어 열 수 없습니다.' }); }
    let error = ''; const child = spawn(python, ['-I', '-B', READ, from, to]); const stop = () => child.kill(); const timer = setTimeout(stop, 300000); res.on('close', stop);
    child.stderr.on('data', (d) => { error = (error + d).slice(-2000); });
    const code = await new Promise((ok) => { child.on('close', ok); child.on('error', () => ok(-1)); }); clearTimeout(timer); res.off('close', stop);
    if (res.destroyed) return undefined;
    if (code !== 0) { let why = {}; try { why = JSON.parse(error.trim().split('\n').pop()); } catch { console.error(error); } return json(422, { problem: WHY[why.code] || '파일이 손상되었거나 읽을 수 없는 내용이 있어 열지 못했습니다.' }); }
    res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(to).size }); await pipeline(fs.createReadStream(to), res);
  } catch (e) { if (!res.headersSent) json(500, { problem: '파일을 여는 중에 멈췄습니다. 다시 시도해 주세요.' }); console.error(e.code || e.message); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  return undefined;
}
const server = http.createServer((req, res) => {
  const json = (code, body) => { if (!res.destroyed) res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body)); };
  const host = req.headers.host || ''; const { port } = server.address(); // 다른 웹사이트가 이 주소로 요청하지 못하게 한다
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(host) || (req.headers.origin && req.headers.origin !== `http://${host}`)) { req.resume(); return json(403, { problem: '이 컴퓨터에서 연 화면만 쓸 수 있습니다.' }); }
  return handle(req, res, req.url.split('?')[0], json);
});
// 주소 확인이 끝난 요청을 처리한다. 프롬프트 제작기 서버(smart/server.js)도 /studio/ 아래를 이것으로 연다
function handle(req, res, url, json) {
  if (url === '/open' && req.method === 'POST') return open(req, res, json);
  const name = url === '/' ? 'index.html' : url.slice(1); const lib = name.startsWith('lib/') && LIB.has(name.slice(4)); const ok = lib || FILES.has(name) || (/^vendor\/three\/[\w./]+\.js$/.test(name) && !name.includes('..'));
  const file = lib ? path.join(__dirname, '..', name.slice(4)) : path.join(__dirname, name);
  if (req.method !== 'GET' || !ok || !fs.existsSync(file)) { req.resume(); return res.writeHead(404).end(); }
  res.writeHead(200, { 'content-type': `${TYPES[path.extname(file)]}; charset=utf-8`, 'cache-control': 'no-cache' }); return fs.createReadStream(file).pipe(res);
}
if (require.main === module) {
  server.on('error', (e) => { console.error(e.code === 'EADDRINUSE' ? `${PORT}번 포트를 이미 쓰고 있습니다.` : e); process.exit(1); });
  server.listen(PORT, '127.0.0.1', () => console.log(`http://localhost:${server.address().port}/ 에서 열렸습니다.`));
}
module.exports = { server, handle };
