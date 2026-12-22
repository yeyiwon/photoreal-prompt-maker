// 가짜 모델로 흐름과 규칙을 확인한다. 실제 모델의 품질은 smart/README.md의 실행 기록으로 따로 본다.
const test = require('node:test'); const assert = require('node:assert/strict'); const http = require('node:http');
let reply = () => ({}); const asked = [];
const fake = http.createServer((req, res) => { if (req.url === '/api/tags') return res.end(JSON.stringify({ models: [{ name: 'qwen3:8b' }] })); let b = ''; req.on('data', (d) => { b += d; }); return req.on('end', () => { const q = JSON.parse(b); asked.push(q); const a = reply(q, Object.keys(q.format.properties)); if (a === null) { res.statusCode = 500; return res.end('{"error":"model crashed"}'); } return res.end(JSON.stringify({ model: 'fake', message: { content: typeof a === 'string' ? a : JSON.stringify(a), thinking: 't' }, eval_count: 1, prompt_eval_count: 1, total_duration: 1e9 })); }); });
// 기존 정밀 분석용 모의 서버. 저메모리 경로는 test/memory.test.js에서 검증한다.
process.env.PHOTOREAL_MEMORY = 'normal';
let T; let S;
test.before(async () => { await new Promise((r) => { fake.listen(0, '127.0.0.1', r); }); process.env.OLLAMA_URL = `http://127.0.0.1:${fake.address().port}`; T = require('./think.js'); S = require('./server.js'); await new Promise((r) => { S.server.listen(0, '127.0.0.1', r); }); });
test.after(() => { fake.close(); fake.closeAllConnections(); S.server.close(); S.server.closeAllConnections(); });

const pass = (items, more = {}) => ({ items: items.map(([thing, side]) => ({ thing, side, depth: 'front' })), relation: { things: 'x', relation: 'standing alone', anchor: 'y' }, materials: ['wood'], glazing: 'none', shelves: { holds: 'no shelves', gaps: 'no' }, seating: 'no seating', ceiling: { visible: 'no ceiling', shape: 'no ceiling' }, subject: 'room', ...more });
const look = { subject: 'room', kind: 'computer 3D model without realistic light', view: 'perspective view inside a room', original: pass([['sofa', 'left'], ['table', 'center']]), mirrored: pass([['sofa', 'right'], ['table', 'center']]), texts: [] };
const see = { whole: { place: 'Room', evidence: 'a sofa', camera: 'eye level', layout: 'sofa by a wall', light: 'none', unfinished: 'flat' }, areas: [{ parts: [{ thing: 'sofa', colour: 'grey', surface: 'smooth' }, { thing: 'chandelier', colour: 'gold', surface: 'shiny' }], bare: 'none' }, null, null, null, null, null], again: [{ parts: [{ thing: 'sofa', colour: 'grey', surface: 'smooth' }], bare: 'none' }, null, null, null, null, null], texts: [] };
const E = (what_ko, en, evidence = ['E2']) => ({ what_ko, why_ko: '큼', evidence, en });
const plan = (more = {}) => ({ scene_ko: '방', strategy_ko: '빛', scene_en: 'A quiet room with a sofa and one long bare wall.', structure: [E('벽', 'The long wall runs straight to its far end.')], things: [E('소파', 'The sofa stays one solid piece with its present seat.')], surfaces: [E('천', 'The upholstery of the sofa shows a fine weave.')], light: [E('빛', 'Daylight falls across the seating and fades towards the rear.')], risks: [E('빈 벽', 'The long wall stays bare, without any pictures.')], unsure: [], ...more });
const SAID = (more = {}) => ({ purpose_ko: '말하지 않음', scope: 'the whole picture', wishes: [], vague: [], conflicts: [], ...more });
const at = (q) => (text) => Number(new RegExp(`\\[(\\d+)\\] [^\\n]*${text}`).exec(q.messages[1].content)?.[1] || 0); // 검토 글에서 문장 번호를 찾는다
const answers = (over = {}) => (q, keys) => { if (keys.includes('conflicts')) return over.intent || SAID(); if (keys.includes('scene_ko')) return over.reason || plan(); if (keys.includes('problems')) return over.review?.(q, at(q)) || { problems: [], wishes: Array(q.format.properties.wishes.minItems).fill({ sentence: 1 }) }; const n = q.format.properties[keys[0]].minItems; return { [keys[0]]: Array(n || 0).fill('').map((_, i) => over.revise?.(q, i) ?? '') }; };

test('칸에서 두 번 보고 전체에서도 본 것만 확인된 근거가 되고, 한 번 본 것에 기댄 판단은 불확실로 옮긴다', async () => {
  const ev = T.evidence(look, see); const of = (w) => ev.find((e) => e.text.includes(w) && e.where === 'upper left'); assert.equal(of('sofa').sure, true); assert.equal(of('chandelier').sure, false);
  reply = answers({ reason: plan({ things: [...plan().things, E('샹들리에', 'The chandelier stays', [of('chandelier').id, 'E99'])] }) });
  const r = await T.make({ look, see, w: 1600, h: 900 }); assert.deepEqual(r.plan.things.map((k) => k.what_ko), ['소파']); assert.deepEqual(r.plan.unsure.map((u) => [u.what_ko, u.evidence.length]), [['샹들리에', 1]]); assert.doesNotMatch(r.prompt, /chandelier/); assert.match(r.prompt, /02 GEOMETRY[^]*The long wall runs straight[^]*03 CAMERA/); assert.equal(r.left.length, 0);
});
test('설계를 바꾸는 요구가 원본 보존과 부딪치면 묻고, 허락하면 예외 문장과 함께 넣는다', async () => {
  const wishes = [{ said: '조명을 달아 줘', means_ko: '조명 추가', about_en: 'lamp', kind: 'add, remove or move something', instruction_en: 'Add a lamp on the ceiling' }, { said: '원본은 바꾸지 마', means_ko: '보존', about_en: 'everything', kind: 'protect the original', instruction_en: 'Keep the original' }];
  reply = answers({ intent: SAID({ wishes: structuredClone(wishes) }) });
  const a = await T.make({ look, see, w: 1600, h: 900, request: '조명을 달아 줘. 원본은 바꾸지 마' }); assert.deepEqual(a.plan.wishes.map((w) => w.decision), ['ask', 'keep']); assert.equal(a.plan.conflicts.length, 1);
  reply = answers({ review: (q, n) => ({ problems: [], wishes: [{ sentence: n('Permitted change') }] }) });
  const b = await T.make({ look, see, w: 1600, h: 900, said: SAID({ wishes: [{ ...wishes[0], decision: 'apply' }] }) }); assert.match(b.prompt, /Add a lamp on the ceiling/); assert.match(b.prompt, /permitted change is the only exception/); assert.equal(b.wishes[0].done, true);
});
test('렌즈, 과장, 개수, 지어낸 물체, 색 단정을 잡고 끝까지 남으면 뺀다. 검증된 보존 문장은 늘 그대로다', async () => {
  const list = (...x) => x.map((en) => E('것', en)); const reason = plan({ surfaces: list('Shot on a 24mm lens in 8K.', 'The fireplace glows softly.', 'The upholstery of the sofa shows a fine weave.'), structure: list('Seats stand in a circle with equal gaps.', 'The left wall is cut off.', 'The sofa stays in a row facing the window wall.', 'The round sofa keeps its present seat and back.'), things: list('The wooden sofa keeps its present seat and back.', 'The sofa seen from above keeps its present seat.', 'Keep the three sofas sharp.', 'The marble counter gleams.', 'The sofa at the lower right stays.'), risks: list('The sofa keeps its seat as in Image 2.', 'The sofa keeps its wooden frame.', 'The wall keeps its framing as in Image 16.', 'The ceiling\'s upper left, centre and right sections stay distinct.', 'The office glows softly near the wall.', 'Low light slips under the canopy from the left, catches the bench seats first.', 'The wall must feel exactly as the architect remembers it.', 'The long wall stays smooth with no shadows on it.', 'The sofa keeps its thin legs and its present seat.', 'The shelves stay bare and no books appear on them.', 'The shelves at the left keep their empty compartments.', 'The sofa keeps its fabric, matching the long wall.', 'The sofa shows its weave with no added textures or patterns.', 'The white walls show texture.') });
  reply = answers({ reason }); const r = await T.make({ look, see, w: 1600, h: 900 }); const rules = new Set(r.rounds[0].map((x) => x.rule)); for (const k of ['lens', 'hype', 'claim', 'count', 'flat', 'copied', 'vague', 'blank']) assert.ok(rules.has(k), k);
  const gone = /Image 2|Image 16|sections stay distinct|wooden frame|wooden sofa|from above|24mm|8K|fireplace|no shadows|legs|no books|empty compartments|matching|no added|marble|circle|cut off|white walls|three sofas|office|canopy|lower right|in a row|round sofa/; assert.doesNotMatch(r.prompt, gone); assert.match(r.prompt, /fine weave/); assert.match(r.prompt, /Keep the camera of Image 1/); assert.equal(r.left.length, 0);
  assert.ok(r.patched.length >= 4); assert.equal(r.rounds.length, 1); // 2.1: 고쳐 쓰지 않고 뺀다
});
test('2.1: 의도는 생각 없이, 장면 추론은 생각하며 한 번씩만 묻고, AI 검토와 고쳐 쓰기는 부르지 않으며, 한 번만 본 것은 추론에 주지 않는다', async () => {
  reply = answers(); asked.length = 0; const r = await T.make({ look, see, w: 1600, h: 900, request: '밝게' });
  assert.deepEqual(asked.map((q) => [Object.keys(q.format.properties)[0], q.think]), [['purpose_ko', false], ['scene_ko', true]]); assert.doesNotMatch(asked[1].messages[1].content, /chandelier/); assert.match(r.prompt, /fine weave/);
});
test('범위, 요청한 빛, 보호 대상이 고정된 자리에 들어간다', async () => {
  const lit = T.core(1600, 900, { scope: 'only the materials', wishes: [{ decision: 'keep', about_en: 'light', kind: 'protect the original', instruction_en: 'Keep the light exactly as it is' }] }); assert.doesNotMatch(lit.objects.lines.join(' '), /Only the light/); // 빛을 지키라면서 빛만 바꿔도 된다고 쓴 일이 있었다
  const keep = { said: '책장은 절대 바꾸지 마', means_ko: '', about_en: 'bookshelves', kind: 'protect the original', instruction_en: 'Keep the bookshelves unchanged' }; const floor = { said: '바닥은 나무로', means_ko: '', about_en: 'floor', kind: 'change a material or colour', instruction_en: 'Change the floor to oak' }; const dusk = { said: '해질녘', means_ko: '', about_en: 'light', kind: 'light or mood', instruction_en: 'Use warm sunset light' };
  reply = answers({ intent: SAID({ wishes: structuredClone([keep, floor, dusk]) }) }); const a = await T.make({ look, see, w: 1600, h: 900, request: 'x' });
  assert.deepEqual(a.plan.wishes.map((w) => w.decision), ['keep', 'apply', 'apply']); assert.match(a.prompt, /Protected by request: bookshelves/); assert.match(a.prompt, /Permitted change[^\n]*floor . Change the floor to oak/); assert.match(a.prompt, /- Light: use warm sunset light\./); assert.doesNotMatch(a.prompt, /neutral white balance/);
  reply = answers({ intent: SAID({ scope: 'only the light', wishes: structuredClone([dusk]) }) }); const b = await T.make({ look, see, w: 1600, h: 900, request: '조명만 해질녘으로' }); assert.match(b.prompt, /change only its light/); assert.match(b.prompt, /Materials, textures and colours stay/);
});
test('모델이 실패하면 규칙으로 대신 만들지 않고 실패라고 알린다', async () => {
  reply = () => null; await assert.rejects(T.make({ look, see, w: 1600, h: 900 }), /model crashed/); reply = () => '{"scene_ko": "끊'; await assert.rejects(T.make({ look, see, w: 1600, h: 900 }), /두 번 모두 읽지 못했습니다/);
  let n = 0; const ok = answers(); reply = (q, k) => (n++ ? ok(q, k) : '{"scene_ko": 1}'); const r = await T.make({ look, see, w: 1600, h: 900 }); assert.equal(r.log[0].broken, true); assert.equal(r.left.length, 0); // 한 번 깨진 답은 다시 물어 이어 간다
});
test('부분 수정 글은 고칠 자리만, 전체 재생성 글은 처음 글에 예방 문장을 더하고, 구도가 달라지면 전체를 권한다', async () => {
  const s = (spot, problem) => ({ spot, problem }); const spot = (box, kind = 'born') => ({ kind, level: 'mid', why: '', box, before: null, after: null });
  reply = () => ({ spots: [s(1, 'light added'), s(2, 'only light or noise'), s(9, 'object added')] }); const spots = [spot([0.1, 0.1, 0.2, 0.2]), spot([0.5, 0.5, 0.2, 0.2]), spot([0.7, 0.1, 0.1, 0.1], 'line')]; const base = T.render(Object.fromEntries(T.PARTS.map((k) => [k, []])), T.core(1600, 900));
  const r = await T.repair({ spots, base }); assert.equal(r.advice, 'partial'); assert.match(r.partial, /10% to 30% of the width and 10% to 30% of the height[^\n]*Remove every light/); assert.doesNotMatch(r.partial, /50% to 70%/); assert.match(r.whole, /08 NEGATIVE CONSTRAINTS\n- In the upper left: the bare surface stays bare/); assert.match(r.whole, /Keep the camera of Image 1/);
  assert.deepEqual(r.spots.map((x) => x.problem), ['light added', 'only light or noise', 'structure changed']); // 모델이 빠뜨린 자리는 잰 종류로 채운다
  reply = () => ({ spots: [s(1, 'only light or noise')] }); assert.equal((await T.repair({ spots: [spot([0.1, 0.1, 0.2, 0.2], 'dots')], base })).spots[0].problem, 'light added'); // 잰 것과 어긋난 판단은 받지 않는다
  reply = () => ({ instructions_en: ['Remove the view outside the window.'] }); const w = await T.repair({ spots: [], request: '창밖 풍경 없애 줘', base }); assert.match(w.partial, /- Remove the view outside/); assert.match(w.whole, /- Remove the view outside/); reply = () => ({ instructions_en: [''] }); await assert.rejects(T.repair({ spots: [], request: '창밖 풍경 없애 줘', base }), /영어로 옮기지 못했습니다/);
  reply = () => ({ spots: [] }); const c = await T.repair({ spots: [spot([0, 0, 1, 1], 'camera'), ...spots.slice(1)], base }); assert.equal(c.advice, 'whole'); assert.match(c.whole, /Pay most attention to the camera/); assert.doesNotMatch(c.partial, /across the frame/);
});
test('한국어 풀이는 고정 문장을 사람이 옮긴 글로 채우고 장면 문장과 보호 지시만 모델에 묻는다', async () => {
  const w = (kind, instruction_en, decision = 'apply') => ({ said: '말', kind, about_en: 'floor', instruction_en, decision }); let sent; reply = (q) => { sent = JSON.parse(q.messages[1].content); return { texts: sent.map(() => '장면 문장이다.') }; };
  for (const s of [{}, { wishes: [w('light or mood', 'Use warm light')] }, { wishes: [w('change a material or colour', 'Use oak'), w('protect the original', 'Keep the shelf.', 'keep'), w('other', 'Treat as a shop')] }, { wishes: [w('change structure or camera', 'Move the camera back')] }, { wishes: [w('change structure or camera', 'Lower the ceiling')] }, { wishes: [w('add, remove or move something', 'Add people')] }, { scope: 'only the light' }, { scope: 'only the materials' }]) {
    const d = Object.fromEntries(T.PARTS.map((k) => [k, []])); d.task = ['The floor shines.']; const r = await T.korean({ prompt: T.render(d, T.core(1600, 900, s)), plan: s }); assert.deepEqual(sent.filter((t) => t !== 'Keep the shelf.'), ['The floor shines.']); assert.doesNotMatch(r.text, /[A-Za-z]{2}/); if (sent.includes('Keep the shelf.')) assert.match(r.text, /- 요청으로 보호: 장면 문장이다\. 빛이 닿는 모습만 달라질 수 있다\./);
  }
});
test('다른 출처와 공개하지 않은 파일을 막고, 기존 화면도 그대로 연다', async () => {
  const ask = (url, headers = {}, method = 'GET') => new Promise((ok, no) => { http.request({ port: S.server.address().port, host: '127.0.0.1', path: url, headers, method }, (r) => { r.resume(); ok(r.statusCode); }).on('error', no).end(); });
  assert.equal(await ask('/think', { origin: 'https://example.com' }, 'POST'), 403); assert.equal(await ask('/smart/', { host: 'evil.test' }), 403); for (const [u, c] of [['/', 302], ['/smart/', 200], ['/smart/app.js', 200], ['/simple/', 200], ['/index.html', 200], ['/smart/think.js', 404], ['/smart/server.js', 404], ['/smart/../server.js', 404], ['/server.js', 404]]) assert.equal(await ask(u), c, u);
});
test('모델이 문장 앞에 붙인 번호는 프롬프트에 들어가지 않는다', () => { assert.equal(T.tidy('5. The table stays round.'), 'The table stays round.'); assert.equal(T.tidy('3D model view'), '3D model view'); });
test('허락한 추가와 부딪치는 장면 문장을 잡는다', () => { const j = T.lint({ task: [], geometry: [], camera: [], objects: [], material: [], light: [], photo: [], avoid: ['The upper right ceiling stays intact without added elements.'], verify: [] }, [], { wishes: [{ decision: 'apply', said: '천장에 조명', kind: 'add, remove or move something', about_en: 'ceiling', instruction_en: 'Add a few lights to the ceiling' }] }, T.core(1600, 900)); assert.ok(j.some((x) => x.rule === 'wish'), JSON.stringify(j)); });
test('2.1: 근거 번호를 지울 때 ‘as in’을 함께 지우고, ‘확인되지 않으면’에 기댄 문장은 뺀다', () => {
  assert.equal(T.tidy('The sofas stay apart as in E5, and the plants remain as in E6 and E35.'), 'The sofas stay apart, and the plants remain.');
  assert.deepEqual(T.draft({ scene_en: 'A room.', structure: [], things: [], surfaces: [], risks: [{ en: 'The tables may merge into one row if not confirmed.' }] }).avoid, []);
});
test('2.1: ‘이전 결과처럼’은 원본(Image 1)을 지키라는 말로 바꾸고, 같은 것을 두 번 지키라고 쓰지 않는다', async () => {
  const w = (kind, instruction_en) => ({ said: '이전 결과에서 천장과 가구가 변경됐으니 수정해 줘', means_ko: '', about_en: 'ceiling and furniture', kind, instruction_en });
  reply = answers({ intent: SAID({ wishes: [w('protect the original', 'Keep the ceiling and furniture exactly as in the previous result'), w('other', 'Make sure the ceiling and furniture remain unchanged from the previous result')] }) });
  const r = await T.make({ look, see, w: 1600, h: 900, request: '이전 결과에서 천장과 가구가 변경됐으니 수정해 줘' });
  assert.equal(r.prompt.match(/Protected by request: ceiling and furniture/g).length, 1); assert.match(r.prompt, /as in Image 1/); assert.doesNotMatch(r.prompt, /previous|Also requested/);
});

// Apple 모델이 없는 컴퓨터(Windows 등)용 Ollama 비전. 실제 비전 모델의 품질은 이 시험으로 알 수 없다
test('Ollama 비전: Apple 분석기와 같은 모양으로 내고 기존 판단 코드에 그대로 들어간다', async () => {
  const Eye = require('./eye.js'); const img = 'x'.repeat(200); const kinds = [];
  reply = (q, keys) => { const k = keys.includes('items') ? 'pass' : keys.includes('kind') ? 'kind' : keys.includes('texts') ? 'texts' : keys.includes('place') ? 'whole' : keys.includes('water') ? 'view' : 'area'; kinds.push(k);
    return { pass: pass([['sofa', 'left'], ['table', 'center'], ['lamp', 'right'], ['rug', 'center'], ['shelf', 'left']]), kind: { kind: 'computer 3D model without realistic light', view: 'perspective view inside a room' }, texts: { texts: [{ text: 'LIBRARY', large: true }, { text: ' ', large: false }] }, whole: see.whole, view: { look: 'a ceiling is over the room', view: 'inside a room with the camera standing in it', water: false }, area: see.areas[0] }[k]; };
  const n = asked.length; const { look: l, see: s } = await Eye.both(Array(14).fill(img));
  assert.deepEqual(kinds, ['kind', 'pass', 'pass', 'texts', 'whole', 'view', 'view', ...Array(12).fill('area')]);
  assert.ok(asked.slice(n).every((q) => q.model === Eye.MODEL && q.messages[1].images[0] === img && q.format.type === 'object'));
  assert.ok(require('../engine.js').readSeen(l)); assert.ok(T.evidence(l, s).length > 3);
  assert.equal(s.areas.length, 6); assert.equal(s.again.length, 6); assert.equal(s.views.length, 2); assert.deepEqual(l.texts, [{ text: 'LIBRARY', height: 0.05 }]);
  assert.deepEqual((await Eye.areas([img, img])).areas.length, 2);
  await assert.rejects(Eye.both(Array(13).fill(img)), /새로 고친/);
  assert.match(await Eye.ready(), /ollama pull qwen3-vl:8b-instruct/); // 가짜 Ollama에는 qwen3:8b만 있다
});
test('서버: Ollama 비전일 때 /ready가 브라우저에 칸 자르기를 알리고, 비전 모델이 없으면 시작하지 않는다', async () => {
  const get = (url, method = 'GET', body) => new Promise((ok, no) => { const r = http.request({ port: S.server.address().port, host: '127.0.0.1', path: url, method, headers: { host: `localhost:${S.server.address().port}` } }, (res) => { let t = ''; res.on('data', (d) => { t += d; }); res.on('end', () => ok({ code: res.statusCode, body: JSON.parse(t) })); }).on('error', no); r.end(body); });
  try {
    S.use(true); const r = await get('/ready'); assert.equal(r.body.cut, true); assert.equal(r.body.vision, 'qwen3-vl:8b-instruct'); assert.match(r.body.eye, /qwen3-vl:8b-instruct/);
    const t = await get('/think', 'POST', JSON.stringify({ image: 'x'.repeat(200), w: 10, h: 10 })); assert.equal(t.code, 503); assert.match(t.body.problem, /ollama pull/);
  } finally { S.use(false); }
  assert.equal((await get('/ready')).body.cut, false);
});

test('화분 일부만 보고 가지가 하나라고 단정하지 않는다', () => {
  const draft = Object.fromEntries(T.PARTS.map(k => [k, []]));
  draft.avoid.push('The plant at lower right stays as a single leafy branch with no added flowers or stems.');
  const issues = T.lint(draft, [{sure:true, text:'plant with leaves and a stem', where:'lower right'}], SAID(), T.core(1920,1080));
  assert.ok(issues.some(x => x.rule === 'count'));
  assert.ok(issues.some(x => x.rule === 'claim' && x.ko.includes('branch')));
});
