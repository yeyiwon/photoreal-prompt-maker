// 시험용 .skp를 만들어 서버로 열고, 단위, 축, 컴포넌트, 숨김, 장면이 맞는지 본다.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const { spawnSync } = require('node:child_process');
const { server, findPython } = require('../server.js');

const MAKE = `
import sys
sys.path.insert(0, sys.argv[1])
from openskp.create import create
b = create()
red = b.add_material("Red", (200, 10, 10))
with b.add_component_definition("Tile") as d:
    d.add_face([(0, 0, 0), (100, 0, 0), (100, 100, 0), (0, 100, 0)], material=red)
b.add_instance(d)
b.add_instance(d, translation=(0, 0, 100))
b.add_instance(d, translation=(0, 0, 900), hidden=True)
b.add_scene("Front", (50, -200, 50), (50, 0, 50), fov=40.0)
b.save(sys.argv[2])
`;
const python = findPython();

test('스케치업 파일을 읽고, 읽을 수 없는 파일은 알린다', { skip: python ? false : 'Blender 5의 Python이 없음' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skp-test-')); const file = path.join(dir, 'a.skp');
  const made = spawnSync(python, ['-I', '-B', '-c', MAKE, path.join(__dirname, '../skp/vendor'), file], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  await new Promise((r) => { server.listen(0, '127.0.0.1', r); });
  const post = (body, headers = {}) => new Promise((ok, no) => {
    http.request({ port: server.address().port, host: '127.0.0.1', path: '/open', method: 'POST', headers }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => ok({ status: r.statusCode, body: Buffer.concat(parts) })); }).on('error', no).end(body);
  });
  try {
    const { status, body } = await post(fs.readFileSync(file));
    assert.equal(status, 200);
    const head = JSON.parse(body.subarray(4, 4 + body.readUInt32LE(0)));
    const near = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-3, `${a} ≠ ${b}`));
    assert.equal(head.meshes.length, 1); // 같은 컴포넌트는 형상을 한 번만 담는다
    assert.equal(head.meshes[0].places.filter((p) => p.in[0]).reduce((n, p) => n + p.count, 0), 2); // 숨긴 것은 저장 화면에서 빠진다
    assert.equal(head.meshes[0].lineVertices, 8);
    const at = 4 + body.readUInt32LE(0) + head.meshes[0].places[0].start;
    near([0, 1].map((i) => body.readFloatLE(at + i * 64 + 13 * 4)).sort(), [0, 2.54]); // 100인치 위 = Y축 2.54m
    assert.equal(head.pages[0].name, 'Front'); near(head.pages[0].eye, [1.27, 1.27, 5.08]); near([head.pages[0].fov], [40]);
    assert.ok(head.materials.some((m) => m.color[0] > 0.7 && m.color[1] < 0.1));

    const broken = await post('not a model');
    assert.equal(broken.status, 422); assert.match(JSON.parse(broken.body).problem, /SketchUp 파일이 아니거나/);
    assert.equal((await post('x', { origin: 'https://example.com' })).status, 403);
  } finally { server.close(); server.closeAllConnections(); fs.rmSync(dir, { recursive: true, force: true }); }
});
