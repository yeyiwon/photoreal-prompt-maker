// 전문 프롬프트: 아홉 항목의 순서, 화면에 있는 것만 쓰기, 프리셋
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const L = require('../library.js');
const { missing } = require('./fixtures.js');
const need = (...names) => missing(...names.map((n) => `test/seen/${n}.json`));
const load = (n) => structuredClone(require(`./seen/${n}.json`));
const TITLES = ['TASK GOAL', 'PRESERVE MODELING', 'CAMERA ANGLE', 'MATERIAL & TEXTURE', 'LIGHTING & MOOD', 'ADDITIONAL OR CUSTOM DETAILS', 'RENDERING STYLE', 'NEGATIVE PROMPT', 'OUTPUT SPEC'];
const FRAME = { ceiling: 0.1, floor: 0.17, column: 0.02, light: 0.01, glass: 0.18, front: 0.14, rear: 0.07, seat: 0.1, shelf: 0.05, step: true, contact: true, pitch: 1.7, high: 1.5, planes: 1 };
const image = (n, x = {}) => ({ id: 'a', name: 'capture.png', role: 'source', w: 1920, h: 1080, seen: load(n), ...x });
const run = (n, x = {}, state = {}, more = []) => E.build({ request: '', images: [image(n, x), ...more], tool: 'chatgpt', locks: {}, ...state });
const ALL = ['bookstore', 'lounge', 'facade', 'plan', 'corner', 'chair34', 'package', 'patio', 'store'];

test('어떤 이미지든 같은 아홉 항목이 같은 순서로 나오고, 빈 항목이 없다', { skip: need(...ALL) }, () => {
  for (const n of ALL) {
    const { prompt } = run(n);
    const titles = prompt.split('\n').filter((l) => !/^(?:- |\d+\. )/.test(l) && l);
    assert.deepEqual(titles, TITLES, n);
    prompt.split('\n\n').forEach((s) => assert.ok(s.split('\n').length > 1, `${n}: ${s}`));
    assert.doesNotMatch(prompt, /undefined|null|\b[48]K\b|masterpiece|\d ?mm\b/i, n);
  }
});

test('천장 문장은 천장이 보이는 시점에만 나온다', { skip: need('lounge') }, () => {
  const eye = run('lounge', { frame: FRAME, above: false }); const top = run('lounge', { frame: { ...FRAME, ceiling: 0, step: false, contact: false, pitch: -35, high: 12 }, above: true });
  assert.match(eye.prompt, /Ceiling: keep every visible plane, the height difference.*where the columns meet the ceiling/);
  assert.match(top.prompt, /No ceiling over the space/);
  assert.doesNotMatch(top.prompt, /^- Ceiling:|step edges|height difference/m);
  const flat = run('lounge', { frame: { ...FRAME, step: false }, above: false });
  assert.doesNotMatch(flat.prompt, /each step|step edges|different heights/);
  // 그림만 본 천장은 단차가 있는지 단정하지 않는다
  const seen = load('lounge'); [seen.original, seen.mirrored].forEach((p) => { p.ceiling = { visible: 'part of the picture', shape: 'one flat plane' }; });
  const drawn = run('lounge', { seen });
  assert.match(drawn.prompt, /Ceiling: keep every plane as shown.*any difference in height/);
  assert.doesNotMatch(drawn.prompt, /Do not add steps/);
  const chosen = run('lounge', { frame: { ...FRAME, ceiling: 0, step: false, contact: false }, above: false }, { picks: ['ceiling-depth'] });
  assert.doesNotMatch(chosen.prompt + chosen.line, /ceiling planes|step/);
  assert.ok(chosen.notices.some((x) => /천장/.test(x.text)));
});

test('잠근 구도에서는 천장을 더 보이게 하라는 요청도 재구도 지시로 바뀌지 않는다', { skip: need('lounge') }, () => {
  const o = run('lounge', { frame: FRAME, above: false }, { request: '천장이 더 보이게, 흐린 날', locks: { camera: true } });
  assert.doesNotMatch(o.prompt + o.line, /zoom|look(?:ing)? up|widen|extend the frame|천장/i);
  assert.match(o.prompt, /overcast/);
  assert.ok(o.notices.some((x) => /시점/.test(x.text)));
  const live = run('lounge', { live: true }, { request: '천장이 더 보이게' });
  assert.ok(live.notices.some((x) => /SketchUp에서 새 시점을 선택하고 다시 가져오세요/.test(x.text)));
});

test('모델 파일에 적힌 책장은 그림에서 놓쳐도 들어가고, 용도 이름은 지어내지 않는다', { skip: need('lounge') }, () => {
  const seen = load('lounge'); [seen.original, seen.mirrored].forEach((p) => { p.items = p.items.filter((i) => !/shel|book/.test(i.thing)); p.shelves.holds = 'there are no shelves'; });
  seen.subject = seen.mirrored.subject = 'living room';
  assert.match(run('lounge', { seen, frame: FRAME }).prompt, /the bookshelves/);
  const without = run('lounge', { seen });
  assert.doesNotMatch(without.prompt, /shel[fv]/i);
  assert.doesNotMatch(without.line, /living room/);
});

test('표지를 첨부하지 않으면 표지 파일을 말하지 않고, 첨부하면 번호가 붙는다', { skip: need('bookstore') }, () => {
  const hero = { picks: ['reading-hero'] };
  assert.doesNotMatch(run('bookstore', {}, hero).prompt, /Image 2|artwork|supplied/);
  const cover = { id: 'b', name: 'cover.png', role: 'artwork', w: 900, h: 1200 };
  assert.match(run('bookstore', {}, hero, [cover]).prompt, /Image 2/);
});

test('서점이 아닌 프로젝트에 서점 문장이 섞이지 않는다', { skip: need('facade', 'patio', 'chair34', 'package', 'corner') }, () => {
  for (const n of ['facade', 'patio', 'chair34', 'package', 'corner']) assert.doesNotMatch(run(n).prompt, /book|shel[fv]|reading/i, n);
});

test('대표컷 프리셋은 좌석이 없으면 좌석을 말하지 않는다', { skip: need('lounge') }, () => {
  const pick = { picks: ['reading-hero'] };
  assert.match(run('lounge', { frame: FRAME }, pick).prompt, /sofas around the table/);
  const seen = load('lounge'); [seen.original, seen.mirrored].forEach((p) => { p.items = []; p.seating = 'none'; p.relation.relation = 'none'; });
  assert.doesNotMatch(run('lounge', { seen, frame: { ...FRAME, seat: 0, front: 0 } }, pick).prompt, /sofa|seating|chair/);
});

test('부위별 마감은 적은 곳만 들어간다', { skip: need('lounge') }, () => {
  const p = run('lounge', {}, { surfaces: { floor: '반사 유광 강화마루', wall: '' } }).prompt;
  assert.match(p, /Floor: glossy reflective laminate wood flooring/);
  assert.doesNotMatch(p, /^- Walls:/m);
});

test('고친 항목과 더한 항목이 두 형식에 모두 반영된다', { skip: need('lounge') }, () => {
  const o = run('lounge', { added: ['reception desk'], dropped: ['plant'] });
  for (const t of [o.prompt, o.line]) { assert.match(t, /reception desk/); assert.doesNotMatch(t, /the plants/); }
});

test('조명만 바꾸면 전문 프롬프트에서도 조명 항목만 달라진다', { skip: need('lounge') }, () => {
  const parts = (request) => run('lounge', {}, { request }).prompt.split('\n\n');
  const [a, b] = [parts('흐린 날'), parts('직접 측광')];
  const changed = a.map((s, i) => (s === b[i] ? '' : s.split('\n')[0])).filter(Boolean);
  assert.ok(changed.includes('LIGHTING & MOOD'));
  assert.ok(changed.every((t) => ['LIGHTING & MOOD', 'OUTPUT SPEC'].includes(t)), changed.join());
});

test('프리셋 자료가 온전하다', () => {
  assert.equal(new Set(L.ITEMS.map((x) => x.id)).size, L.ITEMS.length);
  for (const x of L.ITEMS) { assert.ok(x.ko && x.en && x.does && x.when && L.CATS[x.cat], x.id); assert.doesNotMatch(JSON.stringify(x), /masterpiece|\b[48]K\b/i); }
  assert.ok(L.search('흐린', '').length && L.search('overcast', '').length);
  assert.ok(L.clashes(L.BY_ID['ceiling-depth'], L.BY_ID['shelf-layout']));
});
