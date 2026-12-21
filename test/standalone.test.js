// 자동 분석 없이, 그리고 사용자의 키로 분석할 때
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const E = require('../engine.js');
const cloud = require('../cloud.js');

const TITLES = ['TASK GOAL', 'PRESERVE MODELING', 'CAMERA ANGLE', 'MATERIAL & TEXTURE', 'LIGHTING & MOOD', 'ADDITIONAL OR CUSTOM DETAILS', 'RENDERING STYLE', 'NEGATIVE PROMPT', 'OUTPUT SPEC'];
const build = (im) => E.build({ request: '', images: [{ name: 'a.png', role: 'source', w: 1600, h: 900, hash: 'x', note: '', ...im }], tool: 'chatgpt', preset: 'auto', scope: 'auto', subject: 'auto', kind: 'auto', locks: {}, picks: [], surfaces: {} });

test('분석도 선택도 없이 이미지 한 장으로 한 줄과 아홉 항목을 만든다', () => {
  for (const hand of [undefined, { view: 'room', ceiling: true }, { view: 'room' }, { view: 'outside' }, { view: 'top' }, { view: 'front' }, { view: 'angle' }]) {
    const out = build({ hand });
    assert.ok(out.line.length > 40);
    assert.deepEqual(out.prompt.split('\n\n').map((p) => p.split('\n')[0]), TITLES, JSON.stringify(hand));
    assert.doesNotMatch(out.prompt + out.line, /book|shel(f|ves)|undefined|null/i, '보지 않은 것을 적지 않는다');
  }
});

test('직접 고른 화면과 천장만 프롬프트에 들어간다', () => {
  assert.match(build({ hand: { view: 'room', ceiling: true } }).prompt, /- Ceiling: keep every plane/);
  assert.doesNotMatch(build({ hand: { view: 'room' } }).prompt, /- Ceiling: keep every plane/);
  assert.match(build({ hand: { view: 'room' }, added: ['왼쪽 창'] }).prompt, /windows on the left/i);
});

const SEEN = { subject: 'library', kind: 'computer 3D model without realistic light', view: 'perspective view inside a room', items: [{ thing: 'table', side: 'left', depth: 'front' }], relation: { things: 'chairs', relation: 'standing alone', anchor: 'table' }, materials: ['wood'], glazing: 'left', shelves: { holds: 'no shelves', gaps: 'no' }, seating: 'cannot tell', ceiling: { visible: 'no ceiling', shape: 'no ceiling' }, texts: [] };
async function mock(reply, run) {
  const got = [];
  const server = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { got.push({ path: req.url, auth: req.headers.authorization, body: JSON.parse(b) }); const [code, body] = reply(got.length); res.writeHead(code, { 'content-type': 'application/json' }).end(JSON.stringify(body)); }); });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  try { return await run({ key: 'test-key', model: 'm', url: `http://127.0.0.1:${server.address().port}/v1` }, got); } finally { server.close(); server.closeAllConnections(); }
}
test('키로 분석하면 원본과 반전본을 저장하지 않는 요청으로 보내고, 답을 엔진이 읽는다', () => mock(
  () => [200, { output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: JSON.stringify(SEEN) }] }] }],
  async (options, got) => {
    const seen = await cloud.look(['data:image/png;base64,AA', 'data:image/png;base64,BB'], options);
    assert.deepEqual(got.map((g) => [g.path, g.auth, g.body.store, g.body.model]), Array(2).fill(['/v1/responses', 'Bearer test-key', false, 'm']));
    assert.deepEqual(got.map((g) => g.body.input[0].content[1].image_url).sort(), ['data:image/png;base64,AA', 'data:image/png;base64,BB']);
    assert.equal(E.readSeen(seen).view, 'room');
  },
));
test('키가 틀리거나 한도가 차면 이유를 알리고 키는 적지 않는다', async () => {
  for (const [code, error, want] of [[401, 'invalid_api_key', /키를 다시 확인/], [429, 'insufficient_quota', /잔액/], [404, 'model_not_found', /‘m’ 모델/], [500, '', /500/]]) {
    await mock(() => [code, { error: { code: error, message: 'test-key' } }], (options) => assert.rejects(cloud.look(['a', 'b'], options), (e) => e.shown && want.test(e.message) && !e.message.includes('test-key')));
  }
});
