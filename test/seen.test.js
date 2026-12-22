// test/seen/*.json은 vision/main.swift가 실제 이미지를 보고 낸 값이다.
const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');
const { missing } = require('./fixtures.js');
const need = (...names) => missing(...names.map((n) => `test/seen/${n}.json`));
const load = (n) => structuredClone(require(`./seen/${n}.json`));
const image = (seen, extra = {}) => ({ id: 'a', name: 'capture.png', role: 'source', w: 1600, h: 900, seen, ...extra });
const run = (request, n, more = [], extra = {}) => E.build({ request, images: [image(typeof n === 'string' ? load(n) : n, extra), ...more], tool: 'chatgpt', locks: {} });
const ALL = ['lounge', 'facade', 'plan', 'corner', 'chair34', 'chairfront', 'package', 'patio', 'store'];

test('같은 요청이라도 시점마다 보이는 것이 다르고, 구도 유지는 모두 들어간다', { skip: need(...ALL) }, () => {
  for (const request of ['', '흐린 날']) {
    const lines = ALL.map((n) => run(request, n).line);
    assert.equal(new Set(lines).size, ALL.length);
    lines.forEach((l) => { assert.match(l, /preserving the exact framing/); assert.doesNotMatch(l, /undefined|\n|8K|masterpiece|reframed|\d ?mm/i); });
  }
  assert.match(run('', 'lounge').line, /soft daylight through the glazing on the left.*sofas around the table, the bookshelves, and the plants/);
  assert.match(run('', 'facade').line, /massing, and layout, including the windows on the right and the door/);
  assert.match(run('', 'plan').line, /overhead 3D model view.*top-down angle/);
  assert.match(run('', 'chair34').line, /three-quarter angle/);
  assert.match(run('', 'chairfront').line, /straight-on front angle/);
});

test('두 번 본 답이 어긋나면 좌우와 물체를 쓰지 않는다', { skip: need('lounge') }, () => {
  const side = load('lounge'); side.mirrored.items.forEach((i) => { i.side = 'left'; }); side.mirrored.glazing = 'left';
  assert.doesNotMatch(run('', side).line, /on the left/);
  const none = load('lounge'); none.mirrored.items = []; none.mirrored.relation.relation = 'facing';
  assert.doesNotMatch(run('', none).line, /sofa|shel|including/);
  assert.equal(E.readSeen({ error: 'failed' }), null);
});

test('없는 물체는 두 번 다 나와도 위치가 어긋나면 쓰지 않는다', { skip: need('store', 'lounge') }, () => {
  // 서점 화면에는 조명이 없는데 두 답 모두 조명을 말했다. 위치는 왼쪽과 가운데로 어긋났다.
  const has = (pass) => load('store')[pass].items.some((i) => /lamp|light/.test(i.thing));
  assert.ok(has('original') && has('mirrored'));
  assert.doesNotMatch(run('', 'store').line, /lamp|light fixture/);
  assert.match(run('', 'store').line, /the bookshelves on the right, the empty shelf compartments, and the desks and chairs/);
  const closed = load('lounge'); closed.original.glazing = closed.mirrored.glazing = 'none';
  assert.doesNotMatch(run('', closed).line, /glaz|window|daylight/);
});

test('사용자가 뺀 항목은 문장과 추천에서 빠진다', { skip: need('lounge') }, () => {
  const o = run('', 'lounge', [], { dropped: ['glass'] });
  assert.doesNotMatch(o.line, /glass/);
  assert.equal(o.references.length, 0);
});

test('모델링 캡처는 “흐린 날”에 실사화하고, “빛만”이면 조명만 바꾼다. 기존 사진은 조명만 바꾼다', { skip: need('lounge', 'corner') }, () => {
  assert.match(run('흐린 날', 'lounge').line, /^Photorealize .*soft overcast daylight/);
  assert.match(run('빛만 수정해줘', 'lounge').line, /^Relight .*materials/);
  assert.match(run('흐린 날', 'corner').line, /^Relight this photo/);
});

test('참고 사진 추천이 이미지에 따라 다르다', { skip: need('lounge', 'package', 'chair34', 'facade') }, () => {
  const shots = (n, r = '') => run(r, n).references.map((x) => x.shot).join();
  assert.match(shots('lounge'), /왼쪽에서 빛이 들어오고/);
  assert.match(shots('package'), /정면 사진이나 인쇄 원본/);
  assert.match(shots('chair34'), /목재, 패브릭.*근접 사진/);
  assert.equal(shots('facade'), '');
});

test('재질은 사용자가 고르기 전에는 단정하지 않는다', { skip: need('chair34') }, () => {
  const before = run('', 'chair34');
  assert.doesNotMatch(before.line, /wood|fabric|upholstery/);
  assert.deepEqual(before.analysis.askMaterials.map((m) => m.id), ['wood', 'fabric']);
  assert.match(run('', 'chair34', [], { materials: ['wood'] }).line, /natural wood grain/);
});

test('참고 사진을 붙이면 역할과 번호가 들어가고 순서를 바꾸면 따라온다', { skip: need('lounge', 'package') }, () => {
  const light = { id: 'b', name: 'b.jpg', role: 'style', w: 10, h: 10 };
  assert.match(run('', 'lounge', [light]).line, /in Image 1 .*using Image 2 only for lighting/);
  const swapped = E.build({ request: '', images: [light, image(load('lounge'))], tool: 'chatgpt', locks: {} });
  assert.match(swapped.line, /in Image 2 .*using Image 1 only for lighting/);
  const art = { id: 'c', name: 'c.png', role: 'artwork', w: 10, h: 10 };
  const o = run('', 'package', [art]);
  assert.match(o.line, /supplied artwork from Image 2/); assert.doesNotMatch(o.line, /MORU/);
});
