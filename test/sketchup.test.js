// SketchUp 브리지 연결. 실제 SketchUp 대신 su_mcp 1.9.0과 같은 규약으로 답하는 가짜 브리지를 쓴다.
const test = require('node:test');
const assert = require('node:assert/strict');
const net = require('node:net');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { capture } = require('../sketchup.js');
const PNG = Buffer.from('89504e470d0a1a0a00', 'hex');

async function bridge(over, run) {
  const seen = [];
  const support = fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-test-'));
  const server = net.createServer((s) => {
    let buf = '';
    s.on('error', () => {});
    s.on('data', (d) => {
      buf += d; if (!buf.includes('\n')) return;
      const req = JSON.parse(buf); seen.push(req);
      const say = (x) => s.end(`${JSON.stringify({ id: req.id, ...x })}\n`);
      if (over[req.cmd]) return over[req.cmd](say, req, s);
      if (req.cmd !== 'ping' && req.token !== 'good') return say({ ok: false, code: 'BAD_TOKEN', error: 'token' });
      if (req.cmd === 'ping') return say({ ok: true, result: { bridge: '1.9.0', sketchup: '26.0', model: '서점' } });
      if (req.cmd === 'model_info') return say({ ok: true, result: { title: '서점', path: '/a/서점.skp', top_level: { total: 3 }, scenes: ['입구'] } });
      fs.writeFileSync(req.params.path, PNG); return say({ ok: true, result: { ok: true } });
    });
  });
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const { port } = server.address();
  const old = path.join(support, 'SketchUp 2025/SketchUp/Plugins/su_mcp'); const now = path.join(support, 'SketchUp 2026/SketchUp/Plugins/su_mcp');
  for (const [dir, token] of [[old, 'stale'], [now, 'good']]) { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, `token_${port}.txt`), token); }
  try { await run(() => capture({ port, support, wait: 400 }), seen); } finally { server.close(); fs.rmSync(support, { recursive: true }); }
}

test('읽기와 PNG 내보내기만 보내고 카메라를 바꾸는 값은 보내지 않는다', () => bridge({}, async (go, seen) => {
  const got = await go();
  assert.deepEqual(got, { png: PNG, model: '서점', scene: '' }); // 장면 목록이 있어도 지금 장면이라고 하지 않는다
  assert.deepEqual([...new Set(seen.map((r) => r.cmd))], ['ping', 'model_info', 'export_png']);
  const shot = seen.find((r) => r.cmd === 'export_png');
  assert.deepEqual(Object.keys(shot.params).sort(), ['max_size', 'path']);
  assert.equal(fs.existsSync(path.dirname(shot.params.path)), false);
}));

const fails = (name, over, state) => test(name, () => bridge(over, async (go) => { await assert.rejects(go(), (e) => e.state === state && /[가-힣]/.test(e.message)); }));
fails('열린 모델이 없다', { ping: (say) => say({ ok: false, error: "NoMethodError: undefined method `title' for nil" }) }, 'no-model');
fails('빈 문서만 있다', { model_info: (say) => say({ ok: true, result: { title: '', path: '', top_level: { total: 0 } } }) }, 'no-model');
fails('같은 포트의 다른 프로그램', { ping: (say, r, s) => s.end('{"status":"error"}\n') }, 'off');
fails('SketchUp이 멈춰 답이 없다', { export_png: () => {} }, 'failed');
fails('파일을 만들지 못했다', { export_png: (say) => say({ ok: true, result: {} }) }, 'failed');
fails('브리지가 오류를 냈다', { export_png: (say) => say({ ok: false, error: 'IOError' }) }, 'failed');
fails('토큰이 맞지 않는다', { model_info: (say) => say({ ok: false, code: 'BAD_TOKEN', error: 'x' }) }, 'off');
test('브리지가 꺼져 있다', async () => { await assert.rejects(capture({ port: 1, wait: 400 }), (e) => e.state === 'off'); });
