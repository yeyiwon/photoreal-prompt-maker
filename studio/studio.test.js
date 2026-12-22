// 스튜디오: 변환(계층, 태그, 숨김, 위치), 묶어 그리기, 자료 PNG, 서버 보호, 비교 엔진 연결
const test = require('node:test'); const assert = require('node:assert/strict'); const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const http = require('node:http'); const zlib = require('node:zlib'); const { spawnSync } = require('node:child_process'); const { registerHooks } = require('node:module'); const { pathToFileURL } = require('node:url');
const { findPython } = require('../server.js'); const { server } = require('./server.js'); const python = findPython(); const ROOT = path.join(__dirname, '..');
const url = (f) => pathToFileURL(path.join(__dirname, f)).href;
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: url('vendor/three/three.module.js'), format: 'module', shortCircuit: true } : s.startsWith('three/addons/') ? { url: url(`vendor/three/${s.slice(6)}`), format: 'module', shortCircuit: true } : c.parentURL?.includes('/studio/') && s.startsWith('.') ? { url: new URL(s, c.parentURL).href, format: 'module', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u.includes('/studio/vendor/') || /studio\/(model|maps)\.js$/.test(u) ? { format: 'module', source: fs.readFileSync(new URL(u)), shortCircuit: true } : next(u, c)) });
const MAKE = `
import struct, sys, zlib
sys.path.insert(0, sys.argv[1])
from openskp.create import create
b = create()
red = b.add_material("Red", (200, 10, 10))
chunk = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
pic = b.add_texture_material_bytes("Pic", b"\\x89PNG\\r\\n\\x1a\\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(b"\\0\\1\\2\\3")) + chunk(b"IEND", b""), filename="pic.png")
wall = b.add_layer("Wall")
with b.add_component_definition("Sign") as s:
    s.add_face([(0, 0, 0), (10, 0, 0), (10, 0, 10), (0, 0, 10)], material=pic, front_uv=[((0, 0, 0), (0, 0)), ((10, 0, 0), (1, 0)), ((0, 0, 10), (0, 1))])
with b.add_component_definition("Tile") as d:
    d.add_face([(0, 0, 0), (100, 0, 0), (100, 100, 0), (0, 100, 0)], material=red)
b.add_instance(d, name="one", layer=wall)
b.add_instance(d, name="two", translation=(0, 0, 100))
b.add_instance(d, name="ghost", translation=(0, 0, 900), hidden=True)
b.add_instance(s, name="sign")
b.save(sys.argv[2])
`;
const ask = (method, route, body, headers = {}) => new Promise((ok, no) => { const q = http.request({ port: server.address().port, host: '127.0.0.1', path: route, method, headers }, (r) => { const parts = []; r.on('data', (d) => parts.push(d)); r.on('end', () => ok({ status: r.statusCode, body: Buffer.concat(parts) })); }).on('error', no); q.end(body); });

test.before(() => new Promise((r) => { server.listen(0, '127.0.0.1', r); })); test.after(() => { server.close(); server.closeAllConnections(); });

test('스케치업 모델의 이름, 태그, 숨김, 자리를 지키고 같은 물체는 한 번에 그린다', { skip: python ? false : 'Blender 5의 Python이 없음' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'studio-test-')); const file = path.join(dir, 'a.skp');
  try {
    const made = spawnSync(python, ['-I', '-B', '-c', MAKE, path.join(ROOT, 'skp/vendor'), file], { encoding: 'utf8' }); assert.equal(made.status, 0, made.stderr);
    const { status, body } = await ask('POST', '/open', fs.readFileSync(file)); assert.equal(status, 200, body.toString().slice(0, 200));
    globalThis.createImageBitmap = async () => ({ width: 1, height: 1 }); const { fromSkp, build } = await import(url('model.js')); const m = build(await fromSkp(body.buffer.slice(body.byteOffset, body.byteOffset + body.length))); const id = (n) => m.nodes.name.indexOf(n);
    assert.ok(id('one') > 0 && id('two') > 0 && id('ghost') > 0); assert.equal(m.layers[m.nodes.layer[id('one')]].name, 'Wall'); const tiles = m.draws.filter((d) => d.count !== 1); const counts = () => new Set(tiles.map((d) => d.count)); assert.ok(tiles.length > 0 && tiles.length <= 2, '앞면과 뒷면만');
    const sign = m.meshes[m.nodes.mesh[id('sign')]].find((p) => m.materials[p.material].name === 'Pic').geometry.attributes; for (let i = 0; i < sign.position.count; i++) assert.ok(Math.abs(sign.uv.getY(i) - (sign.position.getY(i) > 0.1 ? 0 : 1)) < 1e-4, '그림의 위쪽이 면의 위쪽에 온다'); assert.deepEqual([...counts()], [2]); // 숨긴 것은 그리지 않는다
    assert.ok(Math.abs(m.box.max.y - 2.54) < 1e-3 && Math.abs(m.box.max.x - 2.54) < 1e-3, '100인치 = 2.54m, 위쪽이 Y'); assert.ok(Math.abs(m.bounds(id('two')).min.y - 2.54) < 1e-3);
    m.layers.find((l) => l.name === 'Wall').hidden = true; m.refresh(); assert.deepEqual([...counts()], [1]); assert.ok(m.bounds(id('one')).isEmpty()); m.off.delete(id('ghost')); m.refresh(); assert.deepEqual([...counts()], [2]); assert.ok(Math.abs(m.box.max.y - 22.86) < 1e-3);
    assert.ok(m.paints(0).some((i) => m.materials[i].name === 'Red'));
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
test('읽을 수 없는 파일, 다른 출처, 공개하지 않은 파일을 막는다', async () => {
  if (python) { const r = await ask('POST', '/open', 'not a model'); assert.equal(r.status, 422); assert.match(JSON.parse(r.body).problem, /SketchUp 파일이 아니거나/); }
  assert.equal((await ask('POST', '/open', 'x', { origin: 'https://example.com' })).status, 403); assert.equal((await ask('GET', '/', null, { host: 'evil.test' })).status, 403);
  for (const [route, code] of [['/', 200], ['/app.js', 200], ['/vendor/three/three.module.js', 200], ['/lib/step05/judge.js', 200], ['/server.js', 404], ['/skp.py', 404], ['/lib/server.js', 404], ['/lib/../server.js', 404], ['/vendor/three/../../server.js', 404], ['/README.md', 404]]) assert.equal((await ask('GET', route)).status, code, route);
});
test('거리와 물체 번호를 PNG에 정확한 값으로 담는다', async () => {
  const maps = await import(url('maps.js')); const ids = new Float32Array([1, 1.234, 0, 1, 0, 0, 0, 0, 70000, 2, 0, 1, 3, 99, 0, 1]); // 아래 줄부터: [번호, 거리] 2×2
  const read = async (blob) => { const b = Buffer.from(await blob.arrayBuffer()); const n = b.indexOf('IDAT'); assert.equal(b.readUInt32BE(n + 4 + b.readUInt32BE(n - 4)), zlib.crc32(b.subarray(n, n + 4 + b.readUInt32BE(n - 4)))); return zlib.inflateSync(b.subarray(n + 4, n + 4 + b.readUInt32BE(n - 4))); };
  const d = await read(await maps.depth({ ids }, 2, 2)); assert.deepEqual([d.readUInt16BE(1), d.readUInt16BE(3), d.readUInt16BE(6), d.readUInt16BE(8)], [2000, 65535, 1234, 0]); // 위 줄이 먼저, 1mm 단위, 65.5m에서 멈춘다
  const o = await read(await maps.objects({ ids }, 2, 2)); assert.equal(o[1] * 65536 + o[2] * 256 + o[3], 70000);
});
test('거울로 뒤집은 물체도 제자리에 있고 앞면이 앞을 본다', async () => {
  const THREE = await import(url('vendor/three/three.module.js')); const { build } = await import(url('model.js')); const geometry = new THREE.PlaneGeometry(1, 1); geometry.translate(2, 0, 0);
  const m = build({ nodes: { name: ['a', 'b'], parent: [-1, 0], layer: [0, 0], mesh: [-1, 0], hidden: [0, 0] }, world: new Float32Array([...new THREE.Matrix4().elements, ...new THREE.Matrix4().makeScale(-1, 1, 1).elements]), layers: [{ name: '전체', hidden: false }], meshes: [[{ geometry, material: 0 }]], materials: [new THREE.MeshStandardMaterial()], cameras: [], info: {} });
  const [d] = m.draws; const at = new THREE.Matrix4(); d.getMatrixAt(0, at); m.group.updateMatrixWorld(); const p = new THREE.Vector3(2, 0, 0).applyMatrix4(at).applyMatrix4(d.matrixWorld); assert.ok(p.distanceTo(new THREE.Vector3(-2, 0, 0)) < 1e-6); assert.ok(d.matrixWorld.determinant() < 0); // three.js는 이 부호로 앞뒤를 정한다
});
test('웹용 읽기 코드 묶음이 지금 소스와 같다 (다르면 scripts/skp-web.sh로 다시 만든다)', () => {
  const zip = path.join(__dirname, 'skp-web.zip'); const list = spawnSync('unzip', ['-Z1', zip], { encoding: 'utf8' }).stdout.split('\n').filter((f) => f && !f.endsWith('/'));
  assert.ok(list.includes('studio/skp.py') && list.includes('skp/read.py')); assert.ok(!list.some((f) => /\.(so|dylib|pyc)$/.test(f)), 'Mac용 컴파일 파일이 들어가면 Pyodide에서 실패한다');
  for (const f of list) assert.ok(spawnSync('unzip', ['-p', zip, f]).stdout.equals(fs.readFileSync(path.join(ROOT, f))), `${f}가 묶음과 다름`);
});

test('저메모리 SKP 로딩은 원본 텍스처 크기와 순서를 유지하고 압축 데이터만 반환한다', async () => {
  const { fromSkp } = await import(url('model.js'));
  const saved = globalThis.createImageBitmap;
  let active=0, peak=0;
  globalThis.createImageBitmap=async blob=>{
    peak=Math.max(++active,peak);
    await new Promise(resolve=>setTimeout(resolve,3));
    active--;
    return {width:blob.size,height:512};
  };
  try {
    const textures=Array.from({length:7},(_,i)=>({start:64+20*i,size:10+i,type:'image/png'}));
    const header={nodes:{name:['root']},world:0,meshes:[],textures,info:{lostTextures:[]},
      materials:textures.map((_,texture)=>({texture,color:[1,1,1,1]}))};
    const data=Buffer.from(JSON.stringify(header));
    const length=Math.ceil(data.length/4)*4;
    const bytes=Buffer.alloc(length+4+64+20*textures.length,32);
    bytes.writeUInt32LE(length); data.copy(bytes,4);
    const model=await fromSkp(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),true);
    assert.equal(peak,2);
    assert.deepEqual(model.materials.map(m=>m.map.image.width),textures.map(t=>t.size));
    assert.equal(model.world.buffer.byteLength,length+4+64);
  } finally { globalThis.createImageBitmap=saved; }
});
