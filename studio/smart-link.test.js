// 프롬프트 제작기 서버가 3D 화면을 같은 주소(/studio/)로 열고, 서버 파일은 막는지
const test = require('node:test'); const assert = require('node:assert/strict'); const http = require('node:http');
const { server } = require('../smart/server.js'); const { findPython } = require('../server.js');
const ask = (method, route, body) => new Promise((ok, no) => { const q = http.request({ port: server.address().port, host: '127.0.0.1', path: route, method }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => ok({ status: r.statusCode, body: Buffer.concat(parts) })); }); q.on('error', no); q.end(body); });
test.before(() => new Promise((r) => { server.listen(0, '127.0.0.1', r); })); test.after(() => { server.close(); server.closeAllConnections(); });
test('AI 서버가 3D 화면과 그 파일을 같은 주소로 연다', async () => {
  for (const [route, code] of [['/studio/', 200], ['/studio/app.js', 200], ['/studio/handoff.js', 200], ['/studio/skp-web.zip', 200], ['/studio/vendor/three/three.module.js', 200], ['/studio/lib/step05/judge.js', 200], ['/studio/server.js', 404], ['/studio/skp.py', 404], ['/studio/lib/server.js', 404], ['/smart/', 200]]) assert.equal((await ask('GET', route)).status, code, route);
  assert.equal((await ask('GET', '/studio')).status, 302);
});
test('3D 화면의 .skp 읽기 요청이 스튜디오 변환기로 간다', { skip: findPython() ? false : 'Blender 5의 Python이 없음' }, async () => {
  const r = await ask('POST', '/studio/open', 'not a model'); assert.equal(r.status, 422); assert.match(JSON.parse(r.body).problem, /SketchUp 파일이 아니거나/);
});
