const fs = require('fs');
// README 데모: 견본 열람실 12 x 8 m, 높이 4.2 m. 개인 자료 없이 상자로만 만든다
const WALL = [0.93, 0.92, 0.9], OAK = [0.62, 0.5, 0.38], STEEL = [0.18, 0.18, 0.18], GLASS = [0.62, 0.72, 0.78], STONE = [0.8, 0.78, 0.74];
const boxes = [[0, -0.05, 0, 12, 0.1, 8, STONE, 'floor']];
const add = (...b) => boxes.push(b);
// 뒷벽(z=-4): 창 넷, 창틀 하부 0.6 m, 창 높이 3 m
add(0, 0.3, -4, 12, 0.6, 0.25, WALL, 'back wall sill band'); add(0, 3.9, -4, 12, 0.6, 0.25, WALL, 'back wall head band');
const winX = [-4.2, -1.4, 1.4, 4.2];
[-5.6, -2.8, 0, 2.8, 5.6].forEach((x) => add(x, 2.1, -4, x === -5.6 || x === 5.6 ? 0.8 : 1.2, 3, 0.25, WALL, 'back wall pier'));
winX.forEach((x) => { add(x, 2.1, -4, 1.6, 3, 0.03, GLASS, 'window glass'); add(x, 2.1, -3.95, 0.05, 3, 0.06, STEEL, 'window mullion'); add(x, 2.1, -3.95, 1.6, 0.05, 0.06, STEEL, 'window transom'); });
// 왼벽(x=-6)과 붙박이 책장
add(-6, 2.1, 0, 0.25, 4.2, 8, WALL, 'left wall');
for (let i = 0; i <= 8; i++) add(-5.7, 1.4, -3.4 + i * 0.85, 0.36, 2.8, 0.03, OAK, 'bookshelf fin');
[0.05, 0.5, 0.95, 1.4, 1.85, 2.3, 2.78].forEach((y) => add(-5.7, y, -0.0, 0.36, 0.03, 6.8, OAK, 'bookshelf board'));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const y of [0.05, 0.5, 0.95, 1.4, 1.85, 2.3]) for (let i = 0; i < 8; i++) { const z0 = -3.4 + i * 0.85 + 0.05; let z = z0; while (z < z0 + 0.72) { const w = 0.12 + rnd() * 0.16; if (rnd() < 0.18) { z += w; continue; } const h = 0.26 + rnd() * 0.12; const g = 0.25 + rnd() * 0.5; add(-5.7, y + 0.015 + h / 2, Math.min(z + w / 2, z0 + 0.74 - w / 2), 0.26, h, w - 0.01, [g, g * 0.97, g * 0.92], 'books'); z += w; } }
// 오른벽(x=6): 허리 높이까지만, 안이 보이게
add(6, 0.55, 0, 0.25, 1.1, 8, WALL, 'right wall low');
// 기둥 둘
[-2.5, 2.5].forEach((x) => add(x, 2.1, 0.6, 0.4, 4.2, 0.4, WALL, 'column'));
// 긴 열람 책상과 의자 열
add(0, 0.74, -0.8, 6, 0.05, 1.1, OAK, 'reading table top');
[[-2.8, -1.25], [2.8, -1.25], [-2.8, -0.35], [2.8, -0.35]].forEach(([x, z]) => add(x, 0.36, z, 0.05, 0.72, 0.05, STEEL, 'table leg'));
for (const x of [-2.25, -1.15, 0, 1.15, 2.25]) for (const side of [-1, 1]) { const z = -0.8 + side * 0.85; add(x, 0.45, z, 0.45, 0.04, 0.45, OAK, 'chair seat'); add(x, 0.75, z + side * 0.21, 0.45, 0.6, 0.03, OAK, 'chair back'); [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]].forEach(([a, b]) => add(x + a, 0.22, z + b, 0.025, 0.44, 0.025, STEEL, 'chair leg')); }
// 선형 조명
add(0, 2.9, -0.8, 5, 0.05, 0.12, STEEL, 'linear pendant'); [-2.2, 2.2].forEach((x) => add(x, 3.55, -0.8, 0.01, 1.3, 0.01, STEEL, 'pendant cord'));
// 천장(바깥 하늘이 보이지 않게)
add(0, 4.25, 0, 12.25, 0.1, 8.25, WALL, 'ceiling');
// 창가 벤치
add(0, 0.22, -3.55, 9, 0.44, 0.5, OAK, 'window bench');
const P = [], N = [], I = [], meshes = [], nodes = [], materials = [], views = [], accessors = []; let bin = Buffer.alloc(0);
const push = (arr, type, comp, count, target, minmax) => { const b = comp === 5125 ? Buffer.from(new Uint32Array(arr).buffer) : Buffer.from(new Float32Array(arr).buffer); views.push({ buffer: 0, byteOffset: bin.length, byteLength: b.length, target }); bin = Buffer.concat([bin, b]); accessors.push({ bufferView: views.length - 1, componentType: comp, count, type, ...minmax }); return accessors.length - 1; };
const F = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
for (const [cx, cy, cz, sx, sy, sz, color, name] of boxes) {
  const pos = [], nor = [], idx = []; const h = [sx / 2, sy / 2, sz / 2];
  for (const [n, u, v] of F) { const base = pos.length / 3; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { for (let k = 0; k < 3; k++) { pos.push((n[k] + u[k] * a + v[k] * b) * h[k]); nor.push(n[k]); } } idx.push(base, base + 1, base + 2, base, base + 2, base + 3); }
  const mn = [0, 1, 2].map((k) => -h[k]), mx = h;
  const p = push(pos, 'VEC3', 5126, pos.length / 3, 34962, { min: mn, max: mx }); const nn = push(nor, 'VEC3', 5126, nor.length / 3, 34962); const ii = push(idx, 'SCALAR', 5125, idx.length, 34963);
  materials.push({ name, pbrMetallicRoughness: { baseColorFactor: [...color, 1], metallicFactor: 0, roughnessFactor: 0.8 } });
  meshes.push({ name, primitives: [{ attributes: { POSITION: p, NORMAL: nn }, indices: ii, material: materials.length - 1 }] }); nodes.push({ name, mesh: meshes.length - 1, translation: [cx, cy, cz] });
}
const json = { asset: { version: '2.0', generator: 'readme demo' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, materials, accessors, bufferViews: views, buffers: [{ byteLength: bin.length }] };
let j = Buffer.from(JSON.stringify(json)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 0x20)]); const b = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
const head = Buffer.alloc(12); head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + j.length + 8 + b.length, 8);
const ch = (buf, type) => { const c = Buffer.alloc(8); c.writeUInt32LE(buf.length, 0); c.write(type, 4); return Buffer.concat([c, buf]); };
fs.writeFileSync(process.argv[2], Buffer.concat([head, ch(j, 'JSON'), ch(b, 'BIN\0')])); console.log('ok', boxes.length);
