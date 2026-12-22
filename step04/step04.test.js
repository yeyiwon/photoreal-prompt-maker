const test = require('node:test'); const assert = require('node:assert/strict');
const control = require('./control.js'); const compose = require('../simple/compose.js');
const state = { images: [{ id: 'a', name: '라운지.png', role: 'source', w: 1600, h: 801 }] };
const { missing } = require('../test/fixtures.js'); const SEEN = 'v2/benchmark/seen/S1-lounge.json'; const noSeen = missing(SEEN);
const seen = noSeen ? null : { ...state, images: [{ ...state.images[0], seen: require(`../${SEEN}`) }] };
const CASES = [['분석 없음', state, false], ['분석 있음', seen, noSeen]]; // 분석 없는 쪽은 자료 없이도 돈다
const area = require('./area.js');
const part = (text, n) => text.split('\n\n').find((b) => b.startsWith(n));
const every = function* (keys = control.SETTINGS, pick = {}) { if (!keys.length) { yield pick; return; } for (const [id] of keys[0][3]) yield* every(keys.slice(1), { ...pick, [keys[0][0]]: id }); };

for (const [name, s, skip] of CASES) test(`모두 기본이면 시험한 C와 같다 (${name})`, { skip }, () => { const r = control(s); assert.equal(r.prompt, compose(s)); assert.deepEqual(r.effects, []); });

test('고를 수 있는 모든 조합에서 글이 나오고, 고른 설정은 빠짐없이 글을 바꾸며, 카메라와 금지 문장은 그대로다', () => {
  const base = control(state).prompt; let ok = 0; let blocked = 0;
  for (const pick of every()) {
    if (control.SETTINGS.some(([key]) => control.clash(pick, key, pick[key]))) { blocked++; continue; }
    if (ok++ % 7) continue; // 글 전체 비교는 일곱 개마다 한 번. 나머지 조합은 아래에서 두 개씩 모두 본다
    const { prompt } = control(state, pick); for (const n of ['01', '03', '08', '09']) assert.equal(part(prompt, n), part(base, n));
  }
  assert.ok(ok > 10000 && blocked > 10000);
});

for (const [name, s, skip] of CASES) test(`설정 두 개씩 모든 짝: 부딪히면 막고, 아니면 둘 다 글에 나타난다 (${name})`, { skip }, () => {
  const S = control.SETTINGS;
  S.forEach(([a, , ba, as], i) => S.slice(i + 1).forEach(([b, , bb, bs]) => as.forEach(([x]) => bs.forEach(([y]) => {
    const pick = { [a]: x, [b]: y }; if (x === 'dusk' && b !== 'lamps') pick.lamps = 'on';
    const why = S.map(([k]) => control.clash(pick, k, control.full(pick)[k])).find(Boolean);
    if (why) { assert.throws(() => control(s, pick), new RegExp(why.slice(0, 8))); return; }
    const { effects, prompt } = control(s, pick);
    for (const [k, v, base] of [[a, x, ba], [b, y, bb]]) if (v !== base) {
      const e = effects.find((q) => q.key === k); const silent = (k === 'window' && (v === 'none' || s === seen)); // 안 보이는 창은 쓸 말이 없다. 분석이 이미 본 창도 글이 같을 수 있다
      if (!silent) assert.ok(e.changes.length, `${k}=${v} 반영 안 됨`);
      e.changes.forEach((c) => { const block = prompt.split('\n\n')[c.at]; assert.equal(block.slice(c.start, c.end).trim(), c.to); });
    }
  }))));
});

test('부딪히는 짝은 어느 쪽에서 골라도 이유를 알려 준다', () => {
  for (const [a, v, b, vs, why] of control.CLASH) for (const w of vs) {
    const rest = b === 'tone' ? { lamps: 'on' } : {}; // 저녁은 조명을 켠 상태에서만 다른 이유를 볼 수 있다
    assert.equal(control.clash({ ...rest, [b]: w }, a, v), why); assert.equal(control.clash({ ...rest, [a]: v }, b, w), why);
  }
});

test('보호 영역은 종류와 자리만 글로 쓰고, 개수는 쓰지 않으며, 표시가 없으면 글이 그대로다', () => {
  const { prompt } = control(state); assert.equal(area.protect(prompt, []), prompt);
  const got = area.protect(prompt, [{ type: 'text', box: [0.05, 0.1, 0.2, 0.1] }, { type: 'structure', box: [0.6, 0.1, 0.3, 0.7] }, { type: 'empty', box: [0, 0, 1, 0.2] }]);
  assert.match(part(got, '04'), /lettering in the upper left/); assert.match(part(got, '04'), /architectural parts? on the right/); assert.match(part(got, '04'), /Stays empty[^\n]*across the top/);
  for (const n of ['01', '02', '03', '05', '06', '07', '08', '09']) assert.equal(part(got, n), part(prompt, n));
  assert.doesNotMatch(got.replace(prompt, ''), /pixel|guarantee/i);
  const ring = area.protect(prompt, [{ type: 'empty', box: [0, 0, 1, 1], spot: [0.5, 0.05, 0, 0] }]); // 건물을 둘러싼 배경
  assert.match(ring, /Stays empty: the empty surface in the upper centre, only up to its own outline/); assert.doesNotMatch(ring, /across the frame/);
});

test('부분 수정 글은 고칠 자리를 한정하고, 나머지와 보호 영역을 지키라고 요청한다', () => {
  const box = [0.31, 0.12, 0.2, 0.1]; const keep = [{ type: 'logo', box: [0.8, 0.8, 0.1, 0.1] }];
  for (const [id] of area.PROBLEMS) {
    const { prompt, attachments } = area.repair(state, [id], box, keep);
    assert.match(part(prompt, 'FIX ONLY THIS'), /31% to 51% of the width and 12% to 22% of the height/);
    assert.match(part(prompt, 'KEEP'), /Outside this area/); assert.match(part(prompt, 'KEEP'), /logo in the lower right/);
    assert.doesNotMatch(part(prompt, 'KEEP') + part(prompt, 'OUTPUT'), /Image 2/); // 나머지는 받은 이미지가 기준이다
    if (prompt.includes('Image 2')) assert.equal(attachments.length, 2); else assert.equal(attachments.length, 1);
  }
  const over = area.repair(state, ['text'], box, [{ type: 'logo', box }]).prompt; // 고칠 자리와 겹친 보호 대상은 망가진 결과가 아니라 원본을 따른다
  assert.match(part(over, 'FIX ONLY THIS'), /the same as Image 2[^\n]*logo/); assert.doesNotMatch(part(over, 'KEEP'), /Extra care/);
  assert.equal(area.repair(state, [], box, []), null);
});

// 아래 시험은 STEP 02 이미지와 ffmpeg를 쓴다. 수치는 보고서에 적은 것과 같아야 한다.
test('변경 탐지: 보고서에 적은 수치가 그대로 나온다', { skip: missing('step04/evaluation.json', 'v2/benchmark/images/S1-lounge-source.png', ...['A', 'B', 'B2', 'B3', 'C', 'C2', 'C3', 'D', 'D2', 'D3'].map((k) => `step02/results/${k}.png`)) }, async () => {
  const r = await require('./evaluate.js').run(); assert.deepEqual(JSON.parse(JSON.stringify(r)), require('./evaluation.json'));
  assert.equal(r.same, 0); r.planted.forEach((p) => assert.equal(p.found, p.tried, p.name));
  assert.equal(r.outside['고른 곳 안만 바뀜'], 0); assert.ok(r.outside['다시 저장하고 고른 곳 안만 바뀜'] < 0.01); assert.ok(r.outside['통째로 다시 만든 이미지(C 1회차와 2회차)'] > 0.3);
});
