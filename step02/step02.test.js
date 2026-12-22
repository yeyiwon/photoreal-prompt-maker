// 측정이 실제로 잡는 것과 잡지 못하는 것을 고정한다. ffmpeg가 필요하다.
const test = require('node:test'); const assert = require('node:assert'); const path = require('path');
const M = require('./measure.js'); const SCENE = require('./scene.js'); const { load, SOURCE } = require('./check.js');
const { missing } = require('../test/fixtures.js');
const IMAGE = 'v2/benchmark/images/S1-lounge-source.png'; const RESULT = 'v2/benchmark/images/S1-lounge-past-result.png';
const PAST = path.join(__dirname, '../v2/benchmark/images/S1-lounge-past-result.png');
const flags = (f, more) => M.flags(M.compare(load(SOURCE), load(f, more), SCENE));
const cover = (x, y, w, h, fx, fy) => `,split[p][q];[q]crop=${w}:${h}:${fx}:${fy}[r];[p][r]overlay=${x}:${y}`; // 다른 자리를 복사해 덮는다

test('원본끼리는 아무것도 지적하지 않는다', { skip: missing(IMAGE) }, () => assert.deepEqual(flags(SOURCE), { lines: [], empty: [], colours: [] }));
test('과거 결과: 건축 선은 남고, 천장 조명과 탁자 위 책과 서가 색은 지적한다', { skip: missing(IMAGE, RESULT) }, () => {
  const f = flags(PAST); assert.deepEqual(f.lines, []);
  assert.deepEqual(f.empty, ['가운데 뒤쪽 빈 천장', '오른쪽 뒤쪽 빈 천장', '가운데 탁자 위']);
  assert.deepEqual(f.colours, ['오른쪽 낮은 서가 옆면', '왼쪽 높은 서가 옆면']);
});
for (const [name, patch] of [['가장 가까운 기둥', [1112, 146, 56, 100, 1172, 146]], ['가운데 뒤 기둥', [938, 185, 42, 80, 985, 185]], ['오른쪽 뒤 기둥', [1276, 185, 52, 80, 1335, 185]]]) test(`${name}을 지우면 찾아낸다`, { skip: missing(IMAGE, RESULT) }, () => assert.ok(flags(PAST, cover(...patch)).lines.includes(name)));
test('2% 밀린 구도와 다른 장면을 찾아낸다', { skip: missing(IMAGE, RESULT, 'v2/benchmark/images/S3-ceiling-source.png') }, () => {
  assert.ok(flags(PAST, ',crop=1568:801:0:0,pad=1600:801:32:0').lines.length >= 3);
  assert.ok(flags(path.join(path.dirname(SOURCE), 'S3-ceiling-source.png')).lines.length >= 6);
});

const S = require('./score.js'); const all = (n, more = {}) => ({ ...Object.fromEntries(S.ITEMS.map((t) => [t.id, n])), ...more });
test('배점 합은 100이고 원본 보존이 80이다', () => { assert.equal(S.grade(all(4)).score, 100); assert.equal(S.grade(all(4)).kept, 80); assert.equal(S.grade({}).score, null); });
test('구조가 바뀌면 나머지가 완벽해도 40점을 넘지 못한다', () => {
  for (const id of ['camera', 'structure', 'furniture', 'added', 'empty']) { const r = S.grade(all(4, { [id]: 1 })); assert.equal(r.score, 40); assert.ok(r.failed); }
  assert.equal(S.grade(all(4, { light: 0, photo: 0 })).failed, false);
});
test('차이가 있는 짝만 반복을 권한다', () => {
  const ok = S.grade(all(3)); const bad = S.grade(all(3, { structure: 0 }));
  assert.match(S.advice({ A: bad, B: bad, C: bad, D: ok }), /C와 D.*B와 D/); assert.match(S.advice({ A: ok, B: ok, C: ok, D: ok }), /차이가 없습니다/); assert.match(S.advice({ A: ok, B: bad, C: bad, D: bad }), /모두 실패/);
});
test('실제 네 장: 천장 조명이 생긴 A와 D만 빈 천장을 지적한다', { skip: missing(IMAGE, ...['A', 'B', 'C', 'D'].map((k) => `step02/results/${k}.png`)) }, () => {
  const ceiling = (k) => flags(path.join(__dirname, 'results', `${k}.png`)).empty.filter((n) => n.includes('천장')).length;
  assert.deepEqual(['A', 'B', 'C', 'D'].map(ceiling), [2, 0, 0, 2]);
});
