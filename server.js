// 화면 파일을 내주고, /analyze는 이미지를 이 Mac의 Apple 모델로 보고, /cloud는 사용자가 자기 키를 넣었을 때만 OpenAI에 묻고, /open은 스케치업 파일을 읽는다.
// /sketchup은 SketchUp에 열린 현재 화면을 PNG로 받는다. /cloud 말고는 받은 파일을 밖으로 보내지 않는다. 스케치업 파일은 임시 폴더에 두었다가 읽은 뒤 지운다.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const sketchup = require('./sketchup.js');
const cloud = require('./cloud.js');

const PORT = Number(process.env.PORT ?? 4173); // 0이면 빈 포트를 쓴다
const OPENAI = process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1';
const ROOT = __dirname;
const SRC = path.join(ROOT, 'vision/main.swift');
const BIN = path.join(ROOT, '.build/vision');
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const PUBLIC = ['index.html', 'style.css', 'rules.js', 'library.js', 'engine.js', 'viewer.js', 'app.js',
  'simple/index.html', 'simple/app.js', 'simple/compose.js', 'simple/region.js', 'simple/check.js', 'v2/prompt.js', 'v2/edges.js', 'step02/measure.js'];
const MAX = 30e6;
const MAX_MODEL = 600e6;
const BRIDGE = Number(process.env.SKETCHUP_MCP_PORT) || 9876;

// 분석을 쓸 수 없는 이유. 쓸 수 있으면 빈 문자열.
let problem = '';
function prepare(src = SRC, bin = BIN) {
  if (process.platform !== 'darwin') return 'macOS에서만 분석할 수 있습니다.';
  // 배포본에는 미리 만든 분석기만 있고 소스가 없다.
  if (fs.existsSync(src) && (!fs.existsSync(bin) || fs.statSync(bin).mtimeMs < fs.statSync(src).mtimeMs)) {
    console.log('이미지 분석기를 준비합니다. 처음 한 번만 걸립니다.');
    fs.mkdirSync(path.dirname(bin), { recursive: true });
    const built = spawnSync('xcrun', ['swiftc', '-O', '-parse-as-library', src, '-o', bin], { encoding: 'utf8' });
    if (built.status !== 0) { console.error(built.stderr || built.error); return 'macOS 27과 Xcode 27이 있어야 이미지 분석기를 준비할 수 있습니다.'; }
  }
  const check = spawnSync(bin, ['--check'], { encoding: 'utf8' });
  try { if (JSON.parse(check.stdout).ok) return ''; } catch { /* 아래 안내로 */ }
  return 'macOS 27 이상에서 Apple Intelligence를 켜야 이미지를 분석할 수 있습니다.';
}

// skp/read.py에는 numpy와 함께 묶인 shapely를 쓸 수 있는 Python 3.13이 필요하다. Blender 안의 Python이 이 조건에 맞는다.
let python = '';
function findPython() {
  const app = '/Applications/Blender.app/Contents/Resources';
  let inside = []; try { inside = fs.readdirSync(app).map((v) => path.join(app, v, 'python/bin/python3.13')).filter((p) => fs.existsSync(p)); } catch { /* Blender가 없거나 읽을 수 없다 */ }
  // 시스템의 python3은 개발 도구 설치 창을 띄울 수 있어 부르지 않는다.
  return [...inside, 'python3.13'].find((p) => spawnSync(p, ['-I', '-B', READ, '--check']).status === 0) || '';
}
const READ = path.join(ROOT, 'skp/read.py');
function open(req, res, json) {
  python ||= findPython();
  if (!python) { req.resume(); return json(503, { problem: '스케치업 파일을 읽으려면 Blender 5 이상이 설치되어 있어야 합니다. 지금은 캡처 이미지로 올려 주세요.' }); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skp-')); const from = path.join(dir, 'model.skp'); const to = path.join(dir, 'model.bin');
  const clean = () => fs.rm(dir, { recursive: true, force: true }, () => {});
  res.on('close', clean);
  let size = 0; let tooBig = false;
  const out = fs.createWriteStream(from).on('error', () => {}); // 쓰지 못하면 아래에서 읽기 실패로 알린다
  req.on('data', (d) => { size += d.length; if (size > MAX_MODEL) tooBig = true; else if (!out.write(d)) { req.pause(); out.once('drain', () => req.resume()); } });
  req.on('end', () => out.end(() => {
    if (tooBig) return json(413, { problem: '파일이 600MB를 넘어 열 수 없습니다.' });
    const child = spawn(python, ['-I', '-B', READ, from, to]); let error = '';
    const stop = () => child.kill(); const timer = setTimeout(stop, 300000); res.on('close', stop);
    child.stderr.on('data', (d) => { error = (error + d).slice(-2000); });
    child.on('error', (e) => { error = String(e); });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (res.destroyed) return;
      if (code !== 0) { console.error(error); json(422, { problem: whyNot(error) }); return; }
      res.writeHead(200, { 'content-type': 'application/octet-stream', 'content-length': fs.statSync(to).size });
      fs.createReadStream(to).pipe(res);
    });
  }));
  return undefined;
}

function whyNot(error) {
  let why = {}; try { why = JSON.parse(error.trim().split('\n').pop()); } catch { /* 이유를 남기지 못하고 끝났다 */ }
  return {
    empty: '파일은 읽었지만 보이는 면이 없습니다. SketchUp에서 숨긴 태그를 켜고 다시 저장해 주세요.',
    'not-skp': 'SketchUp 파일이 아니거나 앞부분이 손상된 파일입니다.',
    version: `SketchUp ${2000 + why.version} 형식은 아직 지원하지 않습니다. SketchUp에서 2027 이하 버전으로 저장해 주세요.`,
  }[why.code] || '파일이 손상되었거나 읽을 수 없는 내용이 있어 열지 못했습니다. SketchUp에서 다시 저장하거나 캡처 이미지로 올려 주세요.';
}

let queue = Promise.resolve(); // 모델이 하나라 한 장씩 본다
function look(image, res) {
  return new Promise((done) => {
    if (res.destroyed) return done(null);
    const child = spawn(BIN); let out = '';
    const stop = () => child.kill();
    const timer = setTimeout(stop, 90000);
    res.on('close', stop);
    child.stdout.on('data', (d) => { out += d; });
    child.stdin.on('error', () => {});
    child.on('error', () => done({ error: 'failed' }));
    child.on('close', () => { clearTimeout(timer); res.off('close', stop); try { done(JSON.parse(out)); } catch { done({ error: 'failed' }); } });
    child.stdin.end(image);
  });
}

const server = http.createServer((req, res) => {
  const json = (code, body) => { if (!res.destroyed) res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body)); };
  // 다른 웹사이트가 이 주소로 요청하지 못하게 한다.
  const host = req.headers.host || '';
  const { port } = server.address();
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(host) || (req.headers.origin && req.headers.origin !== `http://${host}`)) return json(403, { error: 'forbidden' });
  const url = req.url.split('?')[0];
  if (url === '/status' && req.method === 'GET') return json(200, { vision: !problem, problem, skp: Boolean(python) });
  if (url === '/sketchup' && req.method === 'GET') return sketchup.ready({ port: BRIDGE }).then((ready) => json(200, { ready }));
  if (url === '/cloud' && req.method === 'POST') {
    const key = req.headers['x-openai-key']; const parts = []; let size = 0;
    if (!key) { req.resume(); return json(400, { problem: 'OpenAI 키를 먼저 넣어 주세요.' }); }
    const stop = new AbortController(); res.on('close', () => stop.abort());
    req.on('data', (d) => { size += d.length; if (size <= MAX) parts.push(d); });
    req.on('end', async () => {
      if (size > MAX) return json(413, { problem: '이미지가 너무 큽니다.' });
      try {
        const { images, model } = JSON.parse(Buffer.concat(parts));
        return json(200, await cloud.look(images, { key, model, url: OPENAI, signal: AbortSignal.any([stop.signal, AbortSignal.timeout(90000)]) }));
      } catch (e) { return json(502, { problem: e.shown ? e.message : 'OpenAI 분석이 끝나지 않았습니다. 다시 시도해 주세요.' }); }
    });
    return undefined;
  }
  if (url === '/analyze' && req.method === 'POST') {
    if (problem) return json(503, { error: 'unavailable', problem });
    const parts = []; let size = 0;
    req.on('data', (d) => { size += d.length; if (size <= MAX) parts.push(d); });
    req.on('end', () => {
      if (size > MAX) return json(413, { error: 'too-large' });
      queue = queue.then(() => look(Buffer.concat(parts), res)).then((seen) => seen && json(seen.error ? 422 : 200, seen));
    });
    return undefined;
  }
  if (url === '/open' && req.method === 'POST') return open(req, res, json);
  if (url === '/sketchup' && req.method === 'POST') {
    req.resume();
    return sketchup.capture({ port: BRIDGE }).then(({ png, model, scene }) => {
      if (!res.destroyed) res.writeHead(200, { 'content-type': 'image/png', 'x-model': encodeURIComponent(model), 'x-scene': encodeURIComponent(scene) }).end(png);
    }, (e) => { if (!e.state) console.error(e); json(503, { state: e.state || 'failed', problem: e.state ? e.message : 'SketchUp 화면을 가져오지 못했습니다. 다시 시도해 주세요.' }); });
  }
  const file = url.endsWith('/') ? `${url.slice(1)}index.html` : url.slice(1);
  if (req.method !== 'GET' || !PUBLIC.includes(file)) return res.writeHead(404).end();
  res.writeHead(200, { 'content-type': `${TYPES[path.extname(file)]}; charset=utf-8`, 'cache-control': 'no-cache' });
  return fs.createReadStream(path.join(ROOT, file)).pipe(res);
});

// 기본 브라우저로 연다. macOS는 open, Windows는 start, 리눅스는 xdg-open
function browse(at) { const [cmd, ...args] = process.platform === 'darwin' ? ['open'] : process.platform === 'win32' ? ['cmd', '/c', 'start', ''] : ['xdg-open']; spawn(cmd, [...args, at], { stdio: 'ignore', windowsHide: true }).on('error', () => console.log(`브라우저에서 ${at} 을 열어 주세요.`)).unref(); } // start의 빈 인자는 창 제목 자리다
// old: 예전 화면만 쓸 때. 새 화면(smart/server.js)은 이미지 분석을 따로 준비하므로 예전 분석기 안내를 찍지 않는다
function start(old = true) {
  problem = prepare();
  python = findPython();
  if (!python) console.log('스케치업 파일은 브라우저 안에서 읽습니다. 처음 한 번 인터넷에서 읽기 도구(약 10MB)를 받습니다.');
  if (problem && old) console.log(`이미지 분석을 쓸 수 없습니다. ${problem}`);
  server.on('error', async (e) => {
    if (e.code === 'EADDRINUSE' && process.argv.includes('--app')) return server.listen(0, '127.0.0.1');
    const at = `http://localhost:${PORT}`; // 이미 켜져 있는 이 프로그램이면 브라우저만 연다
    if (e.code === 'EADDRINUSE' && process.argv.includes('--open') && await fetch(`${at}/ready`, { signal: AbortSignal.timeout(3000) }).then((r) => r.ok, () => false)) { console.log('이미 켜져 있어 브라우저만 열었습니다.'); browse(`${at}/smart/`); return process.exit(0); }
    console.error(e.code === 'EADDRINUSE' ? `${PORT}번 포트를 다른 프로그램이 쓰고 있습니다. 그 프로그램을 끄거나 PORT를 바꿔 실행해 주세요.` : e); return process.exit(1);
  });
  server.listen(PORT, '127.0.0.1', () => {
    const at = `http://localhost:${server.address().port}`; console.log(`${at} 에서 열렸습니다.`);
    if (process.argv.includes('--open')) browse(old ? at : `${at}/smart/`);
    if (process.argv.includes('--easy')) browse(`${at}/simple/`);
    if (process.argv.includes('--app')) process.stdin.on('close', () => process.exit()).resume(); // 앱이 꺼지면 함께 끝난다
  });
}
if (require.main === module) start();
module.exports = { server, findPython, prepare, start };
