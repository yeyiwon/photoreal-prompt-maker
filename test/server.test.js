const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { server } = require('../server.js');

test('다른 출처, 다른 호스트, 공개하지 않은 파일을 막는다', async () => {
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const { port } = server.address();
  const status = (path, headers = {}, method = 'GET') => new Promise((ok, no) => { http.request({ port, host: '127.0.0.1', path, method, headers }, (r) => { r.resume(); ok(r.statusCode); }).on('error', no).end(); });
  try {
    assert.equal(await status('/'), 200);
    assert.equal(await status('/status'), 200);
    assert.equal(await status('/cloud', {}, 'POST'), 400, '키가 없으면 보내지 않는다');
    assert.equal(await status('/cloud', { origin: 'https://example.com', 'x-openai-key': 'x' }, 'POST'), 403);
    assert.equal(await status('/analyze', { origin: 'https://example.com' }, 'POST'), 403);
    assert.equal(await status('/', { host: 'example.com' }), 403);
    for (const p of ['/server.js', '/cloud.js', '/../package.json', '/test/seen/lounge.json', '/.build/vision']) assert.equal(await status(p), 404, p);
  } finally { server.close(); server.closeAllConnections(); }
});
