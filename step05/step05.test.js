// node --test step05/step05.test.js
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const http = require('node:http');
const Judge = require('./judge.js'); const Area = require('../step04/area.js'); const { PLANTED } = require('../step04/evaluate.js');
const { missing } = require('../test/fixtures.js');
// evaluate.js는 정답표(truth.json)를 읽어야 열린다. 자료가 없으면 열지 않고, 그 자료를 쓰는 시험만 건너뛴다.
const TRUTH = 'step05/truth.json'; const SOURCE = 'v2/benchmark/images/S1-lounge-source.png'; const result = (k) => (/^[GF]/.test(k) ? `step04/runs/${k}.png` : `step02/results/${k}.png`);
const need = (...keys) => missing(TRUTH, SOURCE, ...keys.map(result)); const Ev = missing(TRUTH) ? null : require('./evaluate.js');
const read = (k) => Ev.load(Ev.file(k)); const source = need() ? null : Ev.load(Ev.scene('S1-lounge'));
const ALL = ['A', 'B', 'C', 'D', 'B2', 'B3', 'C2', 'C3', 'D2', 'D3', 'G1', 'G2', 'G3', 'F1', 'F2', 'F3']; // evaluate.js의 KEYS
const kinds = (r, level) => r.items.filter((t) => t.level === level).map((t) => t.kind);

test('같은 이미지에서는 아무것도 의심하지 않는다', { skip: need() }, async () => { const s = await source; assert.deepStrictEqual(Judge.judge(s, s).items, []); });
test('지워진 천장 경계선은 그 결과에서만 짚는다', { skip: need('F2', 'F3') }, async () => {
  const s = await source; const [bad, good] = [Judge.judge(s, await read('F2')), Judge.judge(s, await read('F3'))];
  const t = bad.items.find((i) => i.kind === 'line'); assert.ok(t && t.level === 'high' && t.box[1] > 0.1 && t.box[1] + t.box[3] < 0.35); assert.ok(!good.items.some((i) => i.kind === 'line'));
});
test('새 조명은 조명이 생긴 결과에서만 짚는다', { skip: need('D2', 'G3') }, async () => { const s = await source; assert.ok(kinds(Judge.judge(s, await read('D2')), 'high').includes('dots')); assert.ok(!Judge.judge(s, await read('G3')).items.some((t) => t.kind === 'dots')); });
test('넓게 바뀐 곳이 스스로를 정상이라고 가르치지 않는다', { skip: need('C') }, async () => { // 남색은 거의 그 수납장에만 있다
  const [, , vf] = PLANTED.find(([n]) => n === '남색 수납장 지우기'); const r = Judge.judge(await source, await Ev.load(Ev.file('C'), vf)); assert.ok(r.items.some((t) => t.level !== 'low' && t.box[0] < 0.5 && t.box[0] + t.box[2] > 0.5 && t.box[1] < 0.42 && t.box[1] + t.box[3] > 0.4));
});
test('항목마다 근거가 있고, 고치는 글은 그 자리만 가리킨다', { skip: need('F2') }, async () => {
  const state = { images: [{ id: 'a', name: 'x.png', role: 'source', w: 1600, h: 801 }] };
  for (const t of Judge.judge(await source, await read('F2')).items) { assert.ok(t.why && Judge.SAY[t.kind] && Judge.LEVELS[t.level]); if (t.kind === 'camera' || t.kind === 'light') continue; const f = Area.repair(state, Judge.FIX[t.kind], t.box); assert.ok(f.prompt.includes(Area.range(t.box))); }
});
test('서버는 이 컴퓨터의 이 화면만 받고, 정한 파일만 내준다', async () => {
  const { server } = require('./server.js'); await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); }); const { port } = server.address();
  const get = (path, headers = {}) => new Promise((ok) => { http.get({ host: '127.0.0.1', port, path, headers: { host: `localhost:${port}`, ...headers } }, (r) => { r.resume(); ok(r.statusCode); }); });
  try { assert.strictEqual(await get('/step05/'), 200); for (const f of ['/step05/server.js', '/step05/look.swift', '/package.json', '/../etc/passwd', '/step05/truth.json']) assert.strictEqual(await get(f), 404, f); assert.strictEqual(await get('/step05/', { host: 'evil.test' }), 403); assert.strictEqual(await get('/look', { origin: 'https://evil.test' }), 403); } finally { server.close(); }
  const html = fs.readFileSync(`${__dirname}/index.html`, 'utf8'); const own = fs.readFileSync(`${__dirname}/server.js`, 'utf8'); for (const [, f] of html.matchAll(/(?:src|href)="(?!data:)([^"]+)"/g)) assert.ok(own.includes(`'${require('path').posix.join('step05', f)}'`), f);
});
test('저장한 채점 결과가 지금 엔진의 결과와 같다', { timeout: 400000, skip: missing('step05/evaluation.json', TRUTH, SOURCE, 'v2/benchmark/images/S2-aerial-source.png', 'v2/benchmark/images/S3-ceiling-source.png', ...ALL.map(result)) }, async () => { const { out } = await Ev.run(); assert.deepStrictEqual(JSON.parse(JSON.stringify(out)), JSON.parse(fs.readFileSync(`${__dirname}/evaluation.json`, 'utf8'))); });
