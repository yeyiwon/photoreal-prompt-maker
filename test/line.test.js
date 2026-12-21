const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const { MODELS } = require('../rules.js');

const im = (name, role = 'source', x = {}) => ({ id: name, name, role, w: 2880, h: 1440, size: 1e6, hash: name, ...x });
const run = (request, images = [im('a.png')], x = {}) => E.build({ request, images, ...x });
const line = (...a) => run(...a).line;

const REQUESTS = [
  '', '의자 형태와 다리 구조는 고정하고 오크 목재와 패브릭만 실사화', 'SketchUp 서점 원본을 실사로 바꿔줘. 구도와 가구는 고정하고 오전 자연광으로',
  '건물 외관을 흐린 날 자연광으로 실사화해줘. 파사드 개구부와 매스는 고정', '패키지 형태와 로고를 고정하고 광고 사진처럼', '손그림 스케치를 실사로 바꿔줘',
  '이 사진의 조명만 저녁으로 바꿔줘', '거실을 새로운 구도로 실사화해줘', '배경만 흰색 배경으로 바꿔줘', '왼쪽 의자를 제거해줘', '벽을 흰색으로 바꿔줘',
  '표지 글자가 뭉개졌어', '구도가 틀어졌어', '왼쪽 책장이 플라스틱처럼 보여', '조명이 너무 과해', '1970년대 홍콩 느낌으로 실사화',
];

test('항상 영문 한 줄이고, 없는 첨부를 부르지 않으며, 장황한 표현이 없다', () => {
  for (const r of REQUESTS) {
    const l = line(r);
    assert.ok(l && !l.includes('\n') && l.endsWith('.'), r);
    assert.equal((l.match(/\. /g) || []).length, 0, r);
    assert.ok(l.split(' ').length <= 48, `${l.split(' ').length}단어: ${l}`);
    assert.doesNotMatch(l, /\bImages? \d/, `원본 한 장인데 번호를 부름: ${l}`);
    assert.doesNotMatch(l, /reference|undefined|\d ?mm|f\/\d|8k|masterpiece|ultra|highly detailed|you are|\bgenerate\b/i, r);
    assert.doesNotMatch(l.replace(/"[^"]*"/g, ''), /[가-힣]/, r);
  }
});

test('예시로 주신 가구 문장과 같은 형식이다', () => {
  assert.equal(line(REQUESTS[1]), 'Photorealize the uploaded chair with natural oak grain and woven upholstery, keeping its exact silhouette, proportions, leg structure, camera angle, and background.');
});

test('빈 요청은 구도와 형태를 유지한 자연스러운 실사다', () => {
  assert.equal(line(''), 'Photorealize the uploaded image as a natural photograph, keeping its exact shapes, object placement, camera position, framing, and perspective.');
});

test('구도 고정과 새 구도는 결과가 다르다', () => {
  const fixed = run('거실 구도는 고정하고 실사화해줘');
  const fresh = run('거실을 새로운 구도로 실사화해줘');
  assert.match(fixed.line, /keeping its exact .*camera position, framing, and perspective/);
  assert.equal(fixed.analysis.viewOptions.length, 0);
  assert.ok(!fixed.references.some((r) => r.role === 'composition'));
  assert.match(fresh.line, /reframed as a diagonal view from the entrance/);
  assert.doesNotMatch(fresh.line, /camera position|perspective/);
  assert.equal(fresh.analysis.viewOptions.length, 2);
  assert.match(line('거실을 새로운 구도로 실사화해줘', undefined, { view: 1 }), /straight-on eye-level view/);
  assert.equal(run('거실을 새로운 구도로 실사화해줘', undefined, { locks: { camera: true } }).analysis.viewOptions.length, 0);
  assert.equal(run('패키지를 새 구도로 실사화').analysis.viewOptions[0].ko, '왜곡이 적은 정면');
  assert.ok(!fresh.notices.some((n) => /도로/.test(n.text)));
});

test('사용자가 지정한 빛이 기본 스타일보다 우선한다', () => {
  const o = run('저녁 조명으로', [im('a')], { preset: 'hero' });
  assert.match(o.line, /dusk light/);
  assert.doesNotMatch(o.line, /morning/);
});

test('추천만 한 참고 이미지는 프롬프트에 없고, 추가하면 번호와 역할이 생긴다', () => {
  const o = run('의자를 오크 목재로 실사화');
  assert.equal(o.references[0].role, 'material');
  assert.match(o.references[0].shot, /결 방향/);
  assert.doesNotMatch(o.line, /Image \d/);
  const with2 = run('의자를 오크 목재로 실사화', [im('a'), im('oak', 'material')]);
  assert.match(with2.line, /the chair in Image 1 .*using Image 2 only for material finish/);
  assert.ok(!with2.references.some((r) => r.role === 'material'));
  const swapped = run('의자를 오크 목재로 실사화', [im('oak', 'material'), im('a')]);
  assert.match(swapped.line, /the chair in Image 2 .*using Image 1 only for material finish/);
  assert.deepEqual(swapped.attachments.map((a) => a.name), ['oak', 'a']);
});

test('참고 이미지 추천은 두 장까지고 조명 참조는 전용이라고 쓴다', () => {
  for (const r of REQUESTS) assert.ok(run(r).references.length <= 2, r);
  assert.match(run('이 사진의 조명만 저녁으로 바꿔줘').references[0].controls, /조명 참조 전용/);
  assert.match(run('', []).references[0].shot, /같은 카메라와 비율/);
  assert.equal(run('패키지 로고를 고정하고 실사화').references[0].role, 'artwork');
});

test('문제를 알려주면 그 영역만 고치고 전체를 다시 실사화하지 않는다', () => {
  for (const r of ['표지 글자가 뭉개졌어', '로고가 깨졌어', '왼쪽 책장이 플라스틱처럼 보여', '구도가 틀어졌어', '조명이 너무 과해']) {
    const l = line(r);
    assert.doesNotMatch(l, /photoreali[sz]e|entire|whole/i, r);
    assert.match(l, /\bonly\b/, r);
    assert.match(l, /unchanged/, r);
  }
  assert.match(line('왼쪽 책장이 플라스틱처럼 보여'), /the bookshelves on the left/);
  for (const id of Object.keys(E.FAILURES)) {
    const f = E.buildFix({ request: '서점을 실사로', images: [im('skp'), im('c', 'artwork')] }, [id]);
    assert.doesNotMatch(f.line, /photoreali[sz]e|undefined/i, id);
    for (const [, n] of f.line.matchAll(/Image (\d+)/g)) assert.ok(+n <= f.attachments.length, id);
  }
  const t = E.buildFix({ request: '서점을 실사로', images: [im('skp'), im('c', 'artwork')] }, ['text'], { region: '오른쪽 진열대' });
  assert.match(t.line, /on the display units on the right in Image 1 with the supplied artwork in Image 2/);
});

test('추천은 ChatGPT가 기본이고 API 모델 ID는 API 쪽에만 있다', () => {
  for (const r of REQUESTS) {
    const { recommend } = run(r);
    assert.match(recommend.name, /^ChatGPT/);
    const { api, ...ui } = recommend;
    assert.doesNotMatch(JSON.stringify(ui), /gpt-image-/);
    assert.ok(api.every((m) => /^gpt-image-/.test(m.id) && m.first && m.docs.length));
  }
  assert.equal(run('의자를 실사로').recommend.alternative, null);
  assert.equal(run('왼쪽 의자를 제거해줘').recommend.alternative, MODELS.alternatives.fill);
  assert.equal(run('사진 조명을 왼쪽에서 들어오는 자연광으로 바꿔줘').recommend.alternative, MODELS.alternatives.relight);
});

test('옮기지 못한 요청은 버리지 않고 원문으로 남긴다', () => {
  const o = run('1970년대 홍콩 느낌으로 실사화');
  assert.match(o.line, /"1970년대 홍콩 느낌으로 실사화"/);
  assert.ok(o.notices.some((n) => /원문/.test(n.text)));
  assert.match(line('실사로 바꿔줘, 사람은 넣지 마'), /with no people added/);
  assert.doesNotMatch(line('Make it photorealistic but keep the camera'), /"/);
});

test('쓸 곳이 같은 참고 이미지는 번호를 묶어 한 번만 말한다', () => {
  const refs = Array.from({ length: 13 }, (_, i) => im(`r${i}`, 'style'));
  const l = line('', [im('a'), ...refs]);
  assert.match(l, /using Images 2–14 only for lighting,/);
  assert.equal((l.match(/only for/g) || []).length, 1);
});

test('요청에 쓴 장소만 쓰고 파일명으로 업종을 단정하지 않는다', () => {
  assert.match(line('거실을 실사화해줘', [im('07_서가.png')]), /the uploaded living room/);
  assert.match(line('실사화해줘', [im('07_서가.png')]), /the uploaded image as/);
});

test('오크 목재를 두 재질로 세지 않는다', () => {
  const o = E.buildFix({ request: '의자를 오크 목재로 실사화', images: [im('a')] }, ['plastic'], {});
  assert.doesNotMatch(o.line, /oak and wood/);
  assert.match(o.line, /oak/);
});
