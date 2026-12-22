// 새 화면이 지키기로 한 약속: node --test simple/simple.test.js  (ffmpeg가 필요하다)
const test = require('node:test'); const assert = require('node:assert'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const { missing } = require('../test/fixtures.js'); const compose = require('./compose.js'); const region = require('./region.js');
const at = (f) => path.join(__dirname, '..', f);
const SEEN = 'v2/benchmark/seen/S1-lounge.json'; const PROMPT = (k) => `v2/benchmark/prompts/S1-lounge-${k}.txt`; const SCENES = ['S1-lounge', 'S2-aerial', 'S3-ceiling']; const RESULTS = ['A', 'B', 'B2', 'B3', 'C', 'C2', 'C3', 'D', 'D2', 'D3'];
const noSeen = missing(SEEN); const noC = missing(SEEN, PROMPT('C')); // 자료가 없으면 아래 두 값을 쓰는 시험은 건너뛴다
const state = noSeen ? null : { images: [{ id: 'a', name: 'c', role: 'source', w: 2880, h: 1442, seen: JSON.parse(fs.readFileSync(at(SEEN))) }] };
const C = noC ? null : fs.readFileSync(at(PROMPT('C')), 'utf8').trim();
const parts = (p) => p.split('\n\n'); const changed = (p) => parts(p).map((s, i) => (s === parts(C)[i] ? '' : s.slice(0, 2))).filter(Boolean);
const load = (f, w, h) => ({ width: w, height: h, data: execFileSync('ffmpeg', ['-v', 'error', '-i', at(f), '-vf', `scale=${w}:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8 }) });
const KEEP = [{ glass: 'glass' }, { lamps: 'lamps' }];
const TUNE = [{ light: 'overcast' }, { light: 'morning' }, { exposure: 'brighter' }, { light: 'overcast', exposure: 'brighter' }, { tone: 'warm' }, { texture: 'quiet' }, { texture: 'clear' }, { reflection: 'matte' }, { shadow: 'gentle' }, { indirect: 'lifted' }];

test('아무것도 고르지 않으면 STEP 02에서 시험한 C와 같다', { skip: noC }, () => { assert.equal(compose(state), C); assert.equal(compose(state, { empty: 'yes', text: 'exact', glass: 'free' }), C); });
test('실사화 조절은 보존 문장을 건드리지 않는다', { skip: noC }, () => TUNE.forEach((p) => { const c = changed(compose(state, p)); assert.ok(c.length, JSON.stringify(p)); assert.ok(c.every((n) => ['05', '06', '07'].includes(n)), `${JSON.stringify(p)} ${c}`); }));
test('지킬 것의 답은 실사화 문장을 건드리지 않는다', { skip: noC }, () => KEEP.forEach((p) => { const c = changed(compose(state, p)); assert.equal(c.length, 1); assert.ok(['02', '04'].includes(c[0])); }));
test('모두 골라도 장면의 개수나 물체 목록은 들어가지 않는다', { skip: noSeen }, () => { const p = compose(state, Object.assign({}, ...KEEP, ...TUNE)); assert.doesNotMatch(p, /Fixed:|Present:|\b(?:two|three|four|twelve) /); });
test('누른 면과 빈 곳 후보가 세 장면에서 맞다', { skip: missing(...SCENES.map((f) => `v2/benchmark/images/${f}-source.png`)) }, () => {
  const want = { 'S1-lounge': [601, [[500, 115], [1100, 70]], [600, 50]], 'S2-aerial': [675, [[600, 40], [700, 655]], [600, 450]], 'S3-ceiling': [675, [], [1000, 130]] };
  for (const [f, [h, blank, solid]] of Object.entries(want)) {
    const im = load(`v2/benchmark/images/${f}-source.png`, 1200, h); const got = region.suggest(im); const hit = ([x, y]) => got.some((r) => r.on[y * 1200 + x]);
    assert.equal(got.length, blank.length, f); assert.ok(blank.every(hit), f); assert.ok(!hit(solid), f);
    if (f === 'S1-lounge') { const band = region(im, 600, 50); assert.ok(band.on[20 * 1200 + 400] && !band.on[115 * 1200 + 500] && !band.on[30 * 1200 + 1000]); }
  }
});

test('이전 방식은 B와 같다', { skip: missing(SEEN, PROMPT('B')) }, () => assert.equal(compose(state, { engine: 'before' }), fs.readFileSync(at(PROMPT('B')), 'utf8').trim()));
test('창의 자리는 사용자가 고른 쪽을 따른다', { skip: noC }, () => {
  assert.equal(compose(state, { window: 'left' }), C);
  const right = compose(state, { window: 'right' }); assert.match(right, /existing glazing on the right/); assert.doesNotMatch(right, /glazing on the left/);
  assert.doesNotMatch(compose(state, { window: 'none' }), /glazing/);
  const blind = { images: [{ id: 'a', name: 'c', role: 'source', w: 2880, h: 1442 }] };
  assert.match(compose(blind, { window: 'left' }), /entering through the existing glazing on the left/); assert.match(compose(blind), /no visible source/);
});
test('저녁을 고르면 이미 있는 조명을 지키는 문장만 04에 더한다', { skip: noC }, () => { const p = compose(state, { light: 'dusk' }); assert.deepEqual(changed(p), ['04', '06']); assert.equal(p.replace('Light fixtures already on the ceiling keep their count, size and position. ', '').split('\n\n')[3], parts(C)[3]); });

test('분석이 있든 없든 화면에서 고를 수 있는 모든 빛과 창의 조합에서 글이 나온다', { skip: missing(...SCENES.map((f) => `v2/benchmark/seen/${f}.json`)) }, () => {
  const seen = SCENES.map((f) => JSON.parse(fs.readFileSync(at(`v2/benchmark/seen/${f}.json`), 'utf8')));
  for (const s of [undefined, ...seen]) for (const light of ['soft', 'overcast', 'morning', 'dusk']) for (const exposure of ['same', 'brighter']) for (const window of [undefined, 'left', 'front', 'right', 'none']) for (const engine of ['new', 'before']) {
    const p = compose({ images: [{ id: 'a', name: 'c', role: 'source', w: 1920, h: 1080, seen: s }] }, { light, exposure, window, engine }); const why = [s?.kind, light, exposure, window, engine].join(' ');
    assert.ok(p.length > 1000, why); if (engine === 'new') { assert.match(p, /02 GEOMETRY PRESERVATION/, why); assert.equal(/Light:.*(?:existing glazing)/.test(p), window === undefined ? s === seen[0] : window !== 'none', why); }
  }
});

const { inspect } = require('./check.js');
test('라운지 결과 10장: 조명이 생긴 A와 D만 지적하고, 누른 유리에서는 풍경이 생긴 것만 지적한다', { skip: missing('v2/benchmark/images/S1-lounge-source.png', ...RESULTS.map((k) => `step02/results/${k}.png`)) }, () => {
  const source = load('v2/benchmark/images/S1-lounge-source.png', 1200, 601); const marks = region.suggest(source); const glass = [region(source, 245, 90), region(source, 245, 10)];
  for (const k of RESULTS) {
    const result = load(`step02/results/${k}.png`, 1200, 601); const lit = 'AD'.includes(k[0]);
    assert.equal(inspect({ source, result, marks }).length > 0, lit, `${k} 천장`);
    assert.equal(inspect({ source, result, marks: glass }).some((n) => n.fix === 'background'), k[0] !== 'D', `${k} 유리`);
  }
  assert.deepEqual(inspect({ source, result: source, marks: [...marks, ...glass], surfaces: region.surfaces(source) }), []);
});
test('서버는 두 화면의 정한 파일만 내준다', async () => {
  const { server } = require('../server.js'); await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); const url = `http://127.0.0.1:${server.address().port}`;
  const code = async (p, o) => (await fetch(url + p, { redirect: 'manual', ...o })).status;
  try { assert.deepEqual(await Promise.all([code('/'), code('/simple/'), code('/simple/app.js'), code('/style.css'), code('/status'), code('/simple/server.js'), code('/simple/../server.js'), code('/step02/REPORT.md'), code('/status', { headers: { origin: 'http://example.com' } })]), [200, 200, 200, 200, 200, 404, 404, 404, 403]); } finally { server.close(); server.closeAllConnections(); }
});
