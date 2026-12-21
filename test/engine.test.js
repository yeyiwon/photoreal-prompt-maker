const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../engine.js');

const im = (name, role = 'source', x = {}) => ({ id: name, name, role, w: 2880, h: 1440, size: 1e6, hash: name, ...x });
const run = (request, images = [im('a.png')], x = {}) => E.build({ request, images, ...x });
const warns = (o) => o.notices.map((n) => n.text).join('\n');
const covers = [1, 2, 3, 4, 5, 6, 7, 8, 10, 11].map((n) => im(`cover${n}`, 'artwork'));

const CASES = {
  bookstore: run('SketchUp 서점 원본을 실사로 바꿔줘. 구도와 가구는 고정하고 오전 자연광으로'),
  exterior: run('건물 외관을 흐린 날 자연광으로 실사화해줘. 파사드 개구부와 매스는 고정'),
  furniture: run('형태와 다리 구조는 고정하고 목재와 패브릭만 실사화'),
  package: run('패키지 형태와 로고를 고정하고 광고 사진처럼', [im('box'), im('logo', 'artwork')]),
  photo: run('이 사진의 조명만 저녁으로 바꿔줘'),
  hero: run('', [im('skp'), im('render', 'style'), ...covers.slice(0, 3), im('009', 'display')], { preset: 'hero' }),
  shelf: run('', [im('render', 'target'), im('skp')], { preset: 'shelf' }),
  cover: run('', [im('render', 'target'), ...covers, im('009', 'display')], { preset: 'cover' }),
};

test('모든 케이스: 중복 줄, 카메라 수치, generate/create, 빈 번호가 없다', () => {
  for (const [k, o] of Object.entries(CASES)) {
    assert.ok(o.prompt, k);
    const lines = o.prompt.split('\n').filter((l) => l.startsWith('- '));
    assert.equal(new Set(lines).size, lines.length, `${k} 중복`);
    assert.doesNotMatch(o.prompt, /\d\s?mm\b|f\/\d|\bgenerate\b|\bcreate\b|undefined|NaN|\bnull\b/i, k);
    const max = o.attachments.length;
    for (const [, n] of o.prompt.matchAll(/Images? (\d+)/g)) assert.ok(+n >= 1 && +n <= max, `${k} Image ${n}`);
    assert.ok(o.rules.length > 3, k);
  }
});

test('편집 범위와 대상을 요청에서 찾는다', () => {
  const want = { bookstore: ['realize', 'books'], exterior: ['realize', 'exterior'], furniture: ['material', 'furniture'], package: ['realize', 'package'], photo: ['relight', 'general'] };
  for (const [k, [scope, subject]] of Object.entries(want)) {
    assert.equal(CASES[k].analysis.scope.id, scope, k);
    assert.equal(CASES[k].analysis.subject.id, subject, k);
  }
  assert.equal(run('배경만 흰색 배경으로 바꿔줘').analysis.scope.id, 'background');
  assert.equal(run('왼쪽 의자를 제거해줘').analysis.scope.id, 'local');
  assert.equal(run('표지를 원본으로 교체해줘').analysis.scope.id, 'artwork');
  assert.equal(run('Change only the lighting to overcast').analysis.scope.id, 'relight');
});

test('건축 외관: 개구부와 매스를 고정하고 흐린 빛을 쓴다', () => {
  assert.match(CASES.exterior.prompt, /massing, roofline, façade openings/);
  assert.match(CASES.exterior.prompt, /overcast daylight/);
  assert.doesNotMatch(CASES.exterior.prompt, /sunset|late-morning/);
});

test('가구: 목재와 패브릭만 바꾸고 조명은 고정한다', () => {
  assert.match(CASES.furniture.prompt, /only the wood and fabric surfaces/);
  assert.match(CASES.furniture.prompt, /leg count and leg shape/);
  assert.equal(CASES.furniture.analysis.locks.lighting, true);
});

test('패키지: 로고 원본을 쓰고 보존을 보장한다고 말하지 않는다', () => {
  assert.match(CASES.package.prompt, /Place the artwork from Image 2/);
  assert.match(warns(CASES.package), /보장할 수 없습니다/);
  assert.match(warns(run('로고를 고정하고 광고 사진처럼')), /교체용 원본 그래픽을 추가/);
});

test('기존 사진: 조명만 풀고 나머지는 고정한다', () => {
  const free = Object.entries(CASES.photo.analysis.locks).filter(([, v]) => !v).map(([k]) => k);
  assert.deepEqual(free, ['lighting']);
  assert.doesNotMatch(CASES.photo.prompt, /PHOTOGRAPHIC DETAIL/);
});

test('첨부 순서나 역할을 바꾸면 번호가 따라온다', () => {
  const a = im('skp'); const b = im('render', 'style'); const c = im('cover', 'artwork');
  assert.match(run('실사로', [a, b, c]).prompt, /Image 2: reference for light/);
  const p = run('실사로', [c, b, a]).prompt;
  assert.match(p, /Image 1: finished print artwork/);
  assert.match(p, /Image 3: the image to edit/);
  assert.match(p, /crop and aspect ratio as Image 3/);
  assert.match(run('실사로', [a, { ...b, role: 'composition' }]).prompt, /aspect ratio as Image 2/);
});

test('구도를 고정한 채 새 시점을 요청하면 고정을 지키고 시점부터 바꾸라고 알린다', () => {
  const o = run('구도는 유지하고 시점을 위에서 본 각도로 바꿔줘');
  assert.equal(o.analysis.locks.camera, true);
  assert.match(o.prompt, /^- Camera: same position/m);
  assert.doesNotMatch(o.prompt, /위에서|from above|reframe/);
  assert.match(warns(o), /프롬프트에 넣지 않았습니다/);
  assert.doesNotMatch(warns(o), /도로 같은 구조물/);
});

test('사용자가 직접 고정한 항목은 요청보다 우선한다', () => {
  const o = run('실사로 바꾸고 저녁 조명으로', undefined, { locks: { lighting: true } });
  assert.doesNotMatch(o.prompt, /dusk light/);
  assert.match(o.prompt, /^- Lighting: /m);
  assert.match(warns(o), /직접 고정한/);
});

test('없는 창을 적으면 경고한다', () => {
  const o = run('정면 창에 바다 배경을 넣고 실사로 바꿔줘');
  assert.match(warns(o), /원본에 실제로 보이는지/);
  assert.match(o.prompt, /No windows, doors/);
});

test('참고 이미지가 없어도 완성된다', () => {
  assert.doesNotMatch(CASES.bookstore.prompt, /reference for|Image 2/);
});

test('구분색 옵션은 색상 고정을 푼다', () => {
  const o = run('실사로', undefined, { placeholderColors: true });
  assert.match(o.prompt, /temporary labels/);
  assert.doesNotMatch(o.prompt, /^- Colour:/m);
});

test('책장 보정: 편집 대상의 구도를 지키고 원본의 칸을 복원한다', () => {
  const p = CASES.shelf.prompt;
  assert.match(p, /aspect ratio as Image 1/);
  assert.match(p, /empty in Image 2 are empty again/);
  assert.match(p, /shelf heights and display frames match Image 2/);
  assert.match(warns(run('', [im('a')], { preset: 'shelf' })), /‘편집 대상’ 이미지가 필요/);
  assert.equal(run('', [im('a')], { preset: 'shelf' }).prompt, '');
});

test('표지 보정: 구도나 책장을 바꾸는 지시가 없고 009는 표지로 쓰지 않는다', () => {
  const change = CASES.cover.prompt.split('ADDITIONAL OR CUSTOM DETAILS')[1].split('RENDERING STYLE')[0];
  assert.doesNotMatch(change, /shel(f|ves|ving)|camera|crop the|recompose|Image 12/i);
  assert.match(CASES.cover.prompt, /Images 2–11: finished print artwork/);
  assert.match(CASES.cover.prompt, /Image 12: .*not a source for printed artwork/);
  const o = run('저녁 조명으로 바꿔줘', [im('r', 'target'), im('c', 'artwork')], { preset: 'cover' });
  assert.doesNotMatch(o.prompt, /저녁|dusk/);
  assert.match(warns(o), /따로 나눠/);
});

test('표지를 바꾸면서 인쇄 그래픽 유지를 함께 지시하지 않는다', () => {
  assert.doesNotMatch(CASES.hero.prompt, /Printed graphics: lettering/);
  assert.match(CASES.hero.prompt, /not covered by the supplied artwork/);
});

test('중복 파일, 첨부 한도, 파일 크기를 경고하되 빼지 않는다', () => {
  const o = run('실사로', [im('a', 'source', { hash: 'x' }), im('b', 'style', { hash: 'x', size: 22.4e6 })], { tool: 'chatgpt' });
  assert.match(warns(o), /같은 파일이 1번\(모델링 캡처\), 2번/);
  assert.match(warns(o), /22\.4MB/);
  const many = run('', CASES.cover.analysis.images, { preset: 'cover', tool: 'gemini' });
  assert.match(warns(many), /한도 10장을 2장/);
  assert.equal(many.attachments.length, 12);
  assert.doesNotMatch(warns(run('', CASES.cover.analysis.images, { preset: 'cover', tool: 'gemini', limit: 12 })), /한도/);
});

test('지원하지 않는 해상도는 설정에 넣지 않는다', () => {
  for (const tool of ['gemini', 'chatgpt']) {
    const o = run('실사로', undefined, { tool, resolution: '4K' });
    assert.match(warns(o), /4K 출력 선택은 확인되지 않아/);
    assert.ok(!o.settings.some((s) => s.startsWith('출력 해상도')));
    assert.doesNotMatch(o.prompt, /4K/);
  }
  assert.ok(run('실사로', undefined, { tool: 'firefly', resolution: '4K' }).settings.some((s) => /Gemini 3\.1/.test(s)));
});

test('원본이 없으면 프롬프트를 만들지 않는다', () => {
  assert.equal(run('실사로', []).prompt, '');
  assert.equal(run('실사로', [im('a', 'style')]).prompt, '');
});

test('재편집은 실패한 조건만 고치고 나머지 고정을 유지한다', () => {
  const state = { request: '실사로 바꾸고 오전 자연광으로', images: [im('cover', 'artwork'), im('skp'), im('r', 'style')] };
  for (const id of Object.keys(E.FAILURES)) {
    const f = E.buildFix(state, [id]);
    assert.match(f.prompt, /Image 1: the existing result/, id);
    assert.match(f.prompt, /late-morning/, id);
    assert.doesNotMatch(f.prompt, /undefined|\bgenerate\b|\bcreate\b/i, id);
    const skp = f.attachments.find((a) => a.name === 'skp');
    assert.equal(Boolean(skp), Boolean(E.FAILURES[id].original), id);
    if (skp) assert.match(f.prompt, new RegExp(`Image ${skp.n}: the original design`), id);
  }
  const cam = E.buildFix(state, ['camera']).prompt;
  assert.match(cam, /Framing has drifted/);
  assert.doesNotMatch(cam.split('KEEP')[1], /^- Camera:/m);
  assert.match(cam, /^- Form:/m);
  assert.deepEqual(E.buildFix(state, ['text']).attachments.map((a) => a.role), ['target', 'artwork']);
  assert.equal(E.buildFix(state, []), null);
});

test('로고, 광고, 창고에서 문장을 자르지 않는다', () => {
  assert.equal(E.clauses('로고 크기와 광고 문구는 그대로 두고 재질만 실사로').length, 2);
  assert.equal(E.clauses('창고 건물을 실사로').length, 1);
});

test('Markdown에 프롬프트, 첨부 순서, 역할이 들어간다', () => {
  const md = E.toMarkdown(CASES.cover);
  assert.match(md, /\| 12 \| 009 \| 진열 참고 \|/);
  assert.ok(md.includes(CASES.cover.prompt));
});
