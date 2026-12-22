// 프롬프트 글의 규칙만 시험한다. 통과했다고 실사 이미지가 좋다는 뜻은 아니다.
const test = require('node:test'); const assert = require('node:assert');
const V2 = require('./prompt.js'); const X = require('./edges.js'); const { missing } = require('../test/fixtures.js');
const im = (x = {}) => ({ id: 'a', name: 'x.png', role: 'source', w: 1920, h: 1080, ...x });
const build = (state = {}, scene) => V2.build({ request: '', images: [im()], ...state }, scene);

test('세 장면 모두 아홉 단계이고 렌즈, 재구도, 과장 표현이 없다', { skip: missing(...['S1-lounge', 'S2-aerial', 'S3-ceiling'].map((f) => `v2/benchmark/seen/${f}.json`)) }, () => {
  require('./make.js').forEach(({ id, prompts }) => ['C', 'D'].forEach((k) => {
    const p = prompts[k]; const l = V2.lint(p);
    assert.deepEqual([l.lens, l.hype, l.reframe], [[], [], []], `${id} ${k}`);
    assert.equal(p.match(/^0\d /gm).length, 9);
    const lines = p.split('\n').filter((t) => t.startsWith('- ')); assert.equal(new Set(lines).size, lines.length, '겹치는 문장');
    assert.doesNotMatch(p, /undefined|null|\.\.|,\s*,/);
  }));
});
test('확인하지 않은 물체를 지어내지 않는다', () => {
  assert.doesNotMatch(build().prompt, /sofa|shel(f|ves) (on|behind)|column|window|tree|Present:|Fixed:/i);
});
test('카메라를 고정한 문장은 한 곳에만 있고 새 시점은 허락할 때만 들어간다', () => {
  assert.match(build().prompt, /Keep the camera of Image 1/);
  const out = build({ allow: [{ area: 'camera', change: 'eye-level view from the entrance' }] });
  assert.doesNotMatch(out.prompt, /Keep the camera of Image 1/); assert.match(out.prompt, /eye-level view from the entrance/);
});
test('허락한 부위만 풀고, 고정한 항목과 부딪치면 넣지 않고 알린다', () => {
  const ok = build({ allow: [{ area: 'material', part: 'floor', change: 'light oak boards' }] });
  assert.match(ok.prompt, /floor – light oak boards/); assert.match(ok.prompt, /then 04, then 05/); assert.equal(ok.conflicts.length, 0);
  const no = build({ allow: [{ area: 'material', part: 'floor', change: 'light oak boards' }], locks: { material: true } });
  assert.doesNotMatch(no.prompt, /oak/); assert.equal(no.conflicts.length, 1);
  const lens = build({ allow: [{ area: 'light', change: 'morning light, 24mm wide-angle' }] });
  assert.doesNotMatch(lens.prompt, /24mm/); assert.match(lens.conflicts[0], /구도/);
});
test('맡지 않은 작업은 빈 결과와 이유를 준다', () => {
  for (const s of [{ images: [] }, { images: [im(), im({ id: 'b' })] }, { request: '배경만 바꿔줘' }, { request: '의자 추가해줘' }]) { const o = build(s); assert.equal(o.prompt, '', JSON.stringify(s)); assert.ok(o.conflicts.length); }
});
test('윤곽 비교가 밀림과 확대를 찾는다', () => {
  const W = 320; const H = 160;
  const draw = (dx, k) => { const data = new Uint8ClampedArray(W * H * 4).fill(255);
    [[30, 20, 60, 90], [120, 40, 50, 80], [200, 15, 80, 40], [210, 90, 60, 50], [100, 130, 70, 18]].forEach(([x, y, w, h]) => {
      const f = (v, c) => Math.round((v - c) * k + c); for (let v = f(y, H / 2); v < f(y + h, H / 2); v++) for (let u = f(x, W / 2) + dx; u < f(x + w, W / 2) + dx; u++) data.fill(40, (v * W + u) * 4, (v * W + u) * 4 + 3); });
    return { data, width: W, height: H }; };
  const a = draw(0, 1); const same = X.drift(a, a); assert.deepEqual([same.x, same.y, same.scale], [0, 0, 0]);
  assert.ok(Math.abs(X.drift(a, draw(6, 1)).x - 6 / W * 100) < 0.5);
  assert.ok(Math.abs(X.drift(a, draw(0, 1.05)).scale - 5) < 1.5);
});
