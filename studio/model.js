// 공통 모델 자료. .skp(서버가 바꿔 준 자료)와 .glb를 같은 모양으로 만들고, 반복되는 물체는 묶어서 그린다.
// 모델 = { nodes: {name, parent, layer, mesh, hidden}, world(행렬), layers, meshes: [[{geometry, material}]], materials, cameras, info }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export async function fromSkp(buffer, lowMemory = false) {
  const size = new DataView(buffer).getUint32(0, true); const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size))); const body = 4 + size;
  async function decode(t) {
    const image = await createImageBitmap(new Blob([new Uint8Array(buffer, body + t.start, t.size)], { type: t.type }), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }).catch(() => null); if (!image) return null;
    return Object.assign(new THREE.Texture(image), { flipY: false, colorSpace: THREE.SRGBColorSpace, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: 8, needsUpdate: true, userData: { cutout: t.type === 'image/png' } });
  }
  const textures = new Array(head.textures.length);
  // 16GB에서는 모든 텍스처를 한꺼번에 Blob으로 복사하지 않는다.
  let next = 0;
  async function consume() {
    while (next < textures.length) {
      const i = next++;
      textures[i] = await decode(head.textures[i]);
    }
  }
  await Promise.all(Array.from({ length: lowMemory ? Math.min(2, textures.length) : textures.length }, consume));
  // skp.py는 좌표와 행렬 뒤에 압축 텍스처를 붙인다. 디코딩 후에는 앞부분만 필요하다.
  if (lowMemory && head.textures.length && typeof buffer.transfer === 'function') {
    const end = body + head.textures[0].start;
    if (end === body + head.world + head.nodes.name.length * 64 && end < buffer.byteLength)
      buffer = buffer.transfer(end);
  }
  const materials = head.materials.map((m) => {
    const map = textures[m.texture] || null; const [r, g, b, a] = m.color; const x = new THREE.MeshStandardMaterial({ name: m.name, map, roughness: m.roughness, metalness: m.metalness, side: m.double ? THREE.DoubleSide : THREE.FrontSide, opacity: a, transparent: a < 0.99, alphaTest: map?.userData.cutout ? 0.4 : 0 });
    x.color.setRGB(r, g, b, THREE.SRGBColorSpace); if (a < 0.99) x.roughness = 0.05; return x;
  });
  const floats = (at, n) => new Float32Array(buffer, body + at, n); const meshes = head.meshes.map((parts) => parts.map((p) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(floats(p.positions, p.vertices * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(floats(p.normals, p.vertices * 3), 3));
    // SketchUp은 그림의 높이를 아래에서, WebGL에 올린 그림은 위에서부터 센다
    if (p.uvs >= 0) { const uv = floats(p.uvs, p.vertices * 2); for (let i = 1; i < uv.length; i += 2) uv[i] = 1 - uv[i]; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); } g.setIndex(new THREE.BufferAttribute(new Uint32Array(buffer, body + p.indices, p.count), 1)); return { geometry: g, material: p.material };
  }));
  const lost = textures.filter((t) => !t).length + head.info.lostTextures.length;
  return { nodes: head.nodes, world: floats(head.world, head.nodes.name.length * 16), layers: head.layers, meshes, materials, cameras: head.cameras, info: { format: head.info.format, warnings: [head.info.untested && '아직 확인하지 않은 새 SketchUp 버전입니다.', lost && `읽지 못한 텍스처가 ${lost}개 있습니다.`, head.info.unread && `읽지 못한 요소가 ${head.info.unread}개 있습니다.`].filter(Boolean) } };
}

export async function fromGlb(buffer) {
  const { scene, animations, cameras, parser } = await new GLTFLoader().parseAsync(buffer, '').catch((e) => { console.error(e); throw new Error(/draco|meshopt|ktx2/i.test(e.message) ? '압축(Draco, Meshopt, KTX2)된 .glb는 열 수 없습니다. 압축 없이 다시 내보내 주세요.' : '.glb 파일이 손상되었거나 다른 파일을 함께 쓰는 형식입니다. 텍스처를 포함한 .glb로 내보내 주세요.'); }); scene.updateMatrixWorld(true);
  const nodes = { name: [], parent: [], layer: [], mesh: [], hidden: [] }; const world = []; const meshes = []; const known = new Map(); const materials = []; let moving = animations.length > 0; let lights = 0;
  const walk = (o, parent) => {
    const me = nodes.name.length; let mesh = -1;
    if (o.isMesh) {
      const list = [].concat(o.material); const key = o.geometry.uuid + list.map((m) => m.uuid); if (o.isSkinnedMesh || o.geometry.morphAttributes.position) moving = true; if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
      if (!known.has(key)) { list.forEach((m) => { if (!materials.includes(m)) materials.push(m); }); known.set(key, meshes.push([{ geometry: o.geometry, material: materials.indexOf(list[0]) }]) - 1); } mesh = known.get(key);
    }
    if (o.isLight) lights++;
    nodes.name.push(o.userData.name || o.name || ''); nodes.parent.push(parent); nodes.layer.push(0); nodes.mesh.push(mesh); nodes.hidden.push(o.visible ? 0 : 1); world.push(...o.matrixWorld.elements); o.children.forEach((c) => walk(c, me));
  };
  walk(scene, -1); if (!meshes.length) throw new Error('보이는 면이 없는 파일입니다.');
  const eye = new THREE.Vector3(); const dir = new THREE.Vector3(); const up = new THREE.Vector3();
  return { nodes, world: new Float32Array(world), layers: [{ name: '전체', hidden: false }], meshes, materials, info: { format: `glTF ${parser.json.asset.version}`, warnings: [moving && '움직임은 쓰지 않고 멈춘 모양만 보여 줍니다.', lights && `파일 속 조명 ${lights}개는 가져오지 않았습니다.`].filter(Boolean) },
    cameras: cameras.filter((c) => c.isPerspectiveCamera).map((c) => { c.getWorldPosition(eye); c.getWorldDirection(dir); up.set(0, 1, 0).transformDirection(c.matrixWorld); return { name: c.name || '파일의 카메라', eye: eye.toArray(), target: eye.clone().addScaledVector(dir, 5).toArray(), up: up.toArray(), fov: c.fov }; }) };
}

// 뒤집어 놓은 물체는 면의 앞뒤가 바뀐다. 묶음 전체를 거울로 뒤집고 자리마다 되돌려 앞뒤를 맞춘다.
const MIRROR = new THREE.Matrix4().makeScale(-1, 1, 1);
export function build(model) {
  const { nodes, world, meshes, materials, layers } = model; const group = new THREE.Group(); const m = new THREE.Matrix4(); const sets = new Map(); const count = nodes.name.length;
  for (let i = 0; i < count; i++) if (nodes.mesh[i] >= 0 && meshes[nodes.mesh[i]].length) { const flip = m.fromArray(world, i * 16).determinant() < 0; const key = `${nodes.mesh[i]}${flip}`; if (!sets.has(key)) sets.set(key, { mesh: nodes.mesh[i], flip, ids: [] }); sets.get(key).ids.push(i); }
  const list = [...sets.values()]; const full = new THREE.Box3(); const box = new THREE.Box3();
  for (const s of list) {
    s.matrix = new THREE.InstancedBufferAttribute(new Float32Array(s.ids.length * 16), 16); s.nid = new THREE.InstancedBufferAttribute(new Float32Array(s.ids.length), 1);
    s.draws = meshes[s.mesh].map((p) => {
      const g = new THREE.BufferGeometry(); Object.entries(p.geometry.attributes).forEach(([k, a]) => g.setAttribute(k, a)); g.setIndex(p.geometry.index); g.setAttribute('nid', s.nid); p.geometry.computeBoundingBox(); g.boundingBox = p.geometry.boundingBox; g.computeBoundingSphere();
      const d = new THREE.InstancedMesh(g, materials[p.material], 0); d.instanceMatrix = s.matrix; const clear = materials[p.material].transparent; d.castShadow = !clear; d.receiveShadow = true; d.userData.material = p.material; if (s.flip) { d.matrixAutoUpdate = false; d.matrix.copy(MIRROR); } group.add(d); return d;
    });
  }
  const off = new Set(nodes.hidden.flatMap((h, i) => (h ? [i] : []))); const shown = new Uint8Array(count);
  function refresh() { // 숨김은 부모에서 자식으로 이어진다. 부모의 번호가 항상 더 작다
    for (let i = 0; i < count; i++) shown[i] = (nodes.parent[i] < 0 || shown[nodes.parent[i]]) && !off.has(i) && !layers[nodes.layer[i]].hidden ? 1 : 0;
    full.makeEmpty();
    for (const s of list) {
      let n = 0; for (const i of s.ids) { if (!shown[i]) continue; m.fromArray(world, i * 16); for (const d of s.draws) full.union(box.copy(d.geometry.boundingBox).applyMatrix4(m)); if (s.flip) m.premultiply(MIRROR); m.toArray(s.matrix.array, n * 16); s.nid.array[n++] = i; }
      s.matrix.needsUpdate = s.nid.needsUpdate = true; for (const d of s.draws) { d.count = n; d.visible = n > 0; d.boundingSphere = null; }
    }
  }
  const end = (id) => { let j = id + 1; while (j < count && nodes.parent[j] >= id) j++; return j; }; // 자식은 부모 바로 뒤에 이어진다
  const bounds = (id) => { const out = new THREE.Box3(); for (let i = id, n = end(id); i < n; i++) if (shown[i] && nodes.mesh[i] >= 0) { m.fromArray(world, i * 16); for (const p of meshes[nodes.mesh[i]]) out.union(box.copy(p.geometry.boundingBox).applyMatrix4(m)); } return out; };
  const paints = (id) => { const out = new Set(); for (let i = id, n = end(id); i < n; i++) if (nodes.mesh[i] >= 0) meshes[nodes.mesh[i]].forEach((p) => out.add(p.material)); return [...out]; };
  refresh(); return { ...model, group, off, shown, refresh, bounds, paints, box: full, draws: list.flatMap((s) => s.draws), stats: { triangles: list.reduce((n, s) => n + s.ids.length * s.draws.reduce((t, d) => t + d.geometry.index.count / 3, 0), 0), objects: count } };
}
