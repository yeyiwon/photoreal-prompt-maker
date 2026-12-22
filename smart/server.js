// 자동 추론 화면: node smart/server.js → http://localhost:4173/smart/
// 기존 서버(server.js)를 그대로 쓰고 그 앞에 /think, /fix, /korean만 더한다. 이미지는 저장하지 않고, 이 컴퓨터 안의 모델(Apple, Ollama)에만 보낸다.
// 이미지는 Mac에서는 Apple 모델로, Apple 모델을 쓸 수 없으면(Windows, 리눅스 등) Ollama 비전 모델(smart/eye.js)로 본다. VISION=ollama이면 Mac에서도 Ollama로 본다.
const fs = require('node:fs'); const path = require('node:path'); const { spawn } = require('node:child_process'); const { createHash } = require('node:crypto');
const { server, prepare, start } = require('../server.js'); const Think = require('./think.js'); const Studio = require('../studio/server.js'); const Eye = require('./eye.js');
const ROOT = path.join(__dirname, '..'); const BUILD = path.join(ROOT, '.build'); const MAX = 60e6;
const BINS = { look: 'vision', see: 'smart-see' };
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript' };
const promptFiles = ['index.html','studio.css','compiler.mjs','review.mjs','app.mjs',
  ...'architecture edit product portrait video motion carousel ux web game research marketing cloud'.split(' ').map(k=>'domains/'+k+'.mjs')];
const FILES = [...promptFiles.map(name=>'smart/prompt/'+name), 'smart/frame.js', 'smart/review.js', 'smart/covers.js', 'smart/cover-net.js', 'smart/index.html', 'smart/app.js', 'smart/smart.css', 'step04/area.js', 'step04/detect.js', 'step05/judge.js'];

let blind = ''; // Apple 모델로 이미지를 볼 수 없는 이유
let ollama = false; // true면 Ollama 비전 모델로 본다
const vision = () => require('./providers.js').visionAdapter({ native: !ollama, local: Eye, run });
const eyeReady = () => vision().ready();
const run = (bin, input, signal) => new Promise((ok, no) => {
  const child = spawn(path.join(BUILD, BINS[bin]), { signal, timeout: 240000 }); let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stdin.on('error', () => {}); child.on('error', no);
  child.on('close', () => { let r; try { r = JSON.parse(out); } catch { r = { error: 'failed' }; } if (r.error) no(new Error(r.error === 'unreadable' ? '이미지를 읽지 못했습니다.' : `이미지 분석이 끝나지 않았습니다. (${r.error})`)); else ok(r); }); child.stdin.end(input);
});
const { lowMemory } = require('./providers.js');
const quickMode = body => lowMemory && ollama && body.quick === true && !body.detailed;
const photoOnly = body => quickMode(body) && !body.said && !String(body.request || '').trim();
// 완료된 글만 프로세스 안에 잠시 보관한다. 키에는 원본 이미지 대신 관찰과 추론 입력만 쓴다.
const written = new Map();
const visionId = () => ollama ? Eye.digest() : 'apple';
function writingKey(input, imageKey) {
  if (!imageKey || !Think.digest() || !visionId()) return null;
  return createHash('sha256').update(JSON.stringify([visionId(), Think.digest(), imageKey, input])).digest('hex');
}
const SEEN = new Map(); // 최근 20장의 분석 결과. 서버를 끄면 사라진다
const image = (s) => { const b = Buffer.from(String(s || ''), 'base64'); if (b.length < 100) throw new Error('이미지가 없습니다.'); return b; };

const JOBS = {
  async brief(body, emit, signal) {
    const request = String(body.request || '').trim();
    if (!request || request.length > 4000) throw Error('요청을 1~4,000자로 입력하세요.');
    let observation = '';
    if (body.image) {
      if (!ollama || typeof body.image !== 'string' || body.image.length > 4e6) throw Error('사진 분석을 사용할 수 없습니다. 요청만 정리해 주세요.');
      try { observation = await Eye.describe(body.image, signal); }
      finally { await Eye.release(); }
    }
    signal.throwIfAborted();
    const result = await Think.brief(request, observation, signal);
    emit('done', { ...result, observation, model: Think.MODEL });
  },
  async letters({ image: img }, emit, signal) {
    if (ollama) throw new Error('이 환경에서는 영역별 글자 인식이 지원되지 않습니다.');
    const result = await run('see', JSON.stringify({ image: image(img).toString('base64'), boxes: [] }), signal);
    emit('done', result.texts);
  },
  async think(body, emit, signal) {
    const { seen, w, h, request = '', said, facts } = body;
    const quick = quickMode(body);
    if (!(w > 0 && h > 0)) throw new Error('이미지 크기를 알 수 없습니다.'); let { look, see, imageKey } = seen || {};
    if (seen && visionId() && seen.visionId !== visionId()) throw Error('이미지 모델이 변경되었습니다. 원본을 다시 열어 주세요.');
    if (seen && Boolean(see?.quick) !== quick) throw Error('분석 방식이 달라졌습니다. 화면을 새로 고쳐 주세요.');
    if (!look || !see) {
      // Ollama는 이미 잘라 놓은 JPEG만 읽는다. 중복 PNG를 받거나 다시 디코딩하지 않는다.
      const { cuts } = body;
      const b = ollama ? null : image(body.image);
      const hash = createHash('sha256');
      if (ollama) {
        if (!Array.isArray(cuts) || cuts.length !== (quick ? 2 : 14))
          throw Error('화면을 새로 고친 뒤 다시 시도해 주세요.');
        for (const c of cuts) {
          if (typeof c !== 'string' || c.length <= 100) throw Error('이미지 조각을 확인해 주세요.');
          hash.update(String(c.length) + ':').update(c);
        }
      } else hash.update(b);
      const key = visionId() + ':' + (quick ? 'quick:' : 'full:') + hash.digest('hex');
      imageKey = key;
      emit('stage', 'look'); const a = Date.now();
      // 빠른 분석과 정밀 분석은 서로 다른 관찰 기록을 쓴다.
      try {
        ({ look, see } = SEEN.get(key) || await (quick ? Eye.quick(cuts, signal) : vision().observe(b, cuts, signal)));
      } finally {
        // 긴 글쓰기 단계에는 분석 결과만 남긴다.
        body.cuts = body.image = undefined;
        if (ollama) await Eye.release();
      }
      signal?.throwIfAborted();
      if (!see.whole && !see.areas.some(Boolean)) throw new Error('이미지 분석 모델이 답하지 않았습니다. 다시 시도해 주세요.');
      SEEN.delete(key); SEEN.set(key, { look, see }); if (SEEN.size > 20) SEEN.delete(SEEN.keys().next().value); emit('seen', { look, see, imageKey, visionId: visionId(), seconds: Math.round((Date.now() - a) / 1000) });
    }
    if (photoOnly(body)) {
      const evidence = Think.evidence(look, see, facts);
      const scope = 'the whole picture';
      const prompt = require('./review.js').compile('', 'chatgpt', 'en', facts?.camera, scope, { plain: true, evidence, facts });
      emit('done', { quick: true, prompt, evidence, plan: { scope, wishes: [], conflicts: [] } });
      return;
    }
    const input = { look, see, request: String(request).slice(0, 2000), said, w, h, facts };
    const key = writingKey(input, imageKey);
    const cached = key && written.get(key);
    if (cached) {
      emit('done', { ...JSON.parse(cached), reused: true });
      return;
    }
    emit('stage', 'think');
    const result = await Think.make(input, emit, signal);
    signal?.throwIfAborted();
    if (key && key === writingKey(input, imageKey) && result.left?.length === 0 && result.plan?.conflicts?.length === 0 && result.wishes?.every(w => w.done)) {
      const json = JSON.stringify(result);
      if (Buffer.byteLength(json) <= 128 * 1024) {
        written.set(key, json);
        if (written.size > 4) written.delete(written.keys().next().value);
      }
    }
    emit('done', result);
  },
  async fix({ before, after, cuts = {}, spots = [], request = '', base = '' }, emit, signal) {
    const list = spots.slice(0, 6).filter((s) => Array.isArray(s.box) && s.box.length === 4 && s.box.every(Number.isFinite)); if (!list.length && !request.trim()) throw new Error('고칠 곳을 고르거나 고칠 점을 적어 주세요.');
    emit('stage', 'look'); const wide = ([x, y, a, b]) => { const m = 0.03; const l = Math.max(0, x - m); const t = Math.max(0, y - m); return [l, t, Math.min(1, x + a + m) - l, Math.min(1, y + b + m) - t]; }; const boxes = list.map((s) => wide(s.box));
    try {
      if (list.length) for (const [k, img] of [['before', before], ['after', after]]) {
        const r = await vision().regions(ollama ? null : image(img).toString('base64'), boxes, cuts[k], signal);
        list.forEach((s, i) => { s[k] = r.areas[i]; });
      }
    } finally { if (ollama) await Eye.release(); }
    emit('stage', 'think'); emit('done', await Think.repair({ spots: list, request: String(request).slice(0, 2000), base: String(base).slice(0, 20000) }, emit, signal));
  },
  async korean({ prompt = '', plan }, emit, signal) { emit('done', await Think.korean({ prompt: String(prompt).slice(0, 20000), plan }, emit, signal)); },
};

let queue = Promise.resolve(); // 모델이 하나라 한 번에 한 건씩 한다
const [old] = server.listeners('request'); server.removeAllListeners('request');
server.on('request', async (req, res) => {
  const url = req.url.split('?')[0]; const host = req.headers.host || ''; const { port } = server.address(); const json = (code, body) => { if (!res.destroyed) res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body)); };
  if (![`localhost:${port}`, `127.0.0.1:${port}`].includes(host) || (req.headers.origin && req.headers.origin !== `http://${host}`)) return json(403, { error: 'forbidden' }); // 다른 웹사이트가 이 주소로 요청하지 못하게 한다
  if (url === '/memory' && req.method === 'GET') return json(200, { lowMemory, nativeSkp: fs.existsSync(path.join(ROOT, 'studio', 'skp.py')) });
  if (url === '/ready' && req.method === 'GET') return json(200, { quick: lowMemory && ollama, eye: await eyeReady(), visionId: visionId(), mind: await Think.ready(), model: Think.MODEL, cut: ollama, vision: ollama ? Eye.MODEL : 'apple' });
  if (url === '/') return res.writeHead(302, { location: '/smart/' }).end();
  if (url === '/studio') return res.writeHead(302, { location: '/studio/' }).end();
  if (url.startsWith('/studio/')) return Studio.handle(req, res, url.slice(7), json); // 3D 구도 고르기. 캡처가 같은 주소의 프롬프트 화면으로 넘어온다
  const job = Object.hasOwn(JOBS, url.slice(1)) && JOBS[url.slice(1)];
  if (job && req.method === 'POST') {
    const parts = []; let size = 0; req.on('data', (d) => { size += d.length; if (size <= MAX) parts.push(d); });
    return req.on('end', async () => {
      if (size > MAX) return json(413, { problem: '이미지가 너무 큽니다.' });
      let body; try { body = JSON.parse(Buffer.concat(parts)); } catch { return json(400, { problem: '요청을 읽지 못했습니다.' }); }
      parts.length = 0;
      if (!body || typeof body !== 'object') return json(400, { problem: '요청 형식을 확인하세요.' });
      const why = (url !== '/korean' && (url !== '/brief' || body.image) && await eyeReady()) ||
        (url !== '/letters' && !(url === '/think' && photoOnly(body)) && await Think.ready());
      if (why) return json(503, { problem: why });
      if (res.destroyed) return;
      const stop = new AbortController(); res.on('close', () => stop.abort()); res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store' });
      const emit = (type, data) => { if (!res.destroyed) res.write(`${JSON.stringify({ type, data })}\n`); };
      const deadline = AbortSignal.timeout(lowMemory ? 1200000 : 480000);
      const signal = AbortSignal.any([stop.signal, deadline]);
      queue = queue.then(async () => {
        if (stop.signal.aborted) return;
        deadline.throwIfAborted();
        // 이전 요청의 해제가 실패했다면 다음 추론과 겹치지 않게 재확인한다.
        await Eye.release();
        await Think.release();
        let result;
        const forward = (type, data) => {
          if (type === 'done') result = data;
          else emit(type, data);
        };
        try { if (!signal.aborted) await job(body, forward, signal); }
        finally {
          try { await Think.release(); }
          catch (e) {
            // 완성된 글은 보존한다. 다음 작업은 해제가 확인될 때까지 시작하지 않는다.
            if (!result) throw e;
            emit('warning', e.message);
          }
        }
        if (result && !signal.aborted) emit('done', result);
        if (deadline.aborted) throw Error('작업 시간이 초과됐습니다. 다시 시도하거나 직접 설정을 사용하세요.');
      }).catch((e) => { if (!stop.signal.aborted) { emit('error', deadline.aborted || e.name === 'TimeoutError' ? '작업 시간이 초과됐습니다. 다시 시도하거나 직접 설정을 사용하세요.' : /[가-힣]/.test(e.message) ? e.message : '추론이 끝나지 않았습니다. 다시 시도해 주세요.'); } }).then(() => res.end()); return undefined;
    });
  }
  const file = url.endsWith('/') ? `${url.slice(1)}index.html` : url.slice(1);
  if (req.method === 'GET' && FILES.includes(file)) { res.writeHead(200, { 'content-type': `${TYPES[path.extname(file)]}; charset=utf-8`, 'cache-control': 'no-cache' }); return fs.createReadStream(path.join(ROOT, file)).pipe(res); }
  return old(req, res);
});
if (require.main === module) {
  blind = process.env.VISION === 'ollama' ? 'ollama' : prepare(path.join(__dirname, 'see.swift'), path.join(BUILD, 'smart-see'));
  ollama = Boolean(blind); console.log(ollama ? `이미지는 Ollama 비전 모델 ${Eye.MODEL}로 봅니다.` : '이미지는 이 Mac의 Apple 모델로 봅니다.');
  // cli.js stop이 이 프로그램만 끄도록 번호와 포트를 적어 둔다. 끝나면 지운다
  const RUN = path.join(ROOT, '.run', 'server.json');
  const track = !process.argv.includes('--test-server') && !process.argv.includes('--app');
  if (track) server.on('listening', () => { try { fs.mkdirSync(path.dirname(RUN), { recursive: true }); fs.writeFileSync(RUN, JSON.stringify({ pid: process.pid, port: server.address().port, started: new Date().toISOString() })); } catch { /* 못 적어도 실행에는 문제없다 */ } });
  if (track) process.on('exit', () => { try { if (JSON.parse(fs.readFileSync(RUN)).pid === process.pid) fs.rmSync(RUN); } catch { /* 이미 없다 */ } });
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => { console.log('프로그램을 끝냈습니다. 하던 작업은 브라우저에 남아 다음에 이어집니다.'); server.close(); process.exit(0); });
  start(false);
}
module.exports = { server, JOBS, use: (on) => { ollama = on; } };
