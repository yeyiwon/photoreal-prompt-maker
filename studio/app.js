// 화면. 왼쪽 모델, 가운데 3D, 오른쪽 설정, 아래 저장한 구도와 렌더.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { engine, TONES, LOOK, MAX_LAMPS } from './engine.js';
import { fromSkp, fromGlb, build } from './model.js';
import * as maps from './maps.js';
import { prompt, fix, compare, inside, SAY, LEVELS } from './compare.js';
import { facts, classify } from './facts.js';

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== undefined)); return n; };
const button = (text, go, className = 'plain', props = {}) => el('button', { type: 'button', textContent: text, className, onclick: go, ...props });
const press = (b, on) => { b.setAttribute('aria-pressed', Boolean(on)); return b; };
const note = (text, bad) => { $('note').textContent = text; $('note').className = bad ? 'bad' : ''; };

const view = $('view'); let E; let orbit; let key = ''; let fileName = ''; let mode = 'orbit'; let busy = false;
let shots = []; let renders = []; let ratio = 16 / 9; let width = 1920; let eye = 1.6; let ground = null; let current = -1;
let tab = 'camera'; let sel = -1; let paint = -1; let mats = {}; let placing = false; let sky = ''; let base = -1; let result = null; let chosen = -1;
const cam = () => E.camera;

/* ── 열기 ── */
async function open(file) {
  if (busy) return; stopMoving(); const kind = file.name.split('.').pop().toLowerCase(); if (!['skp', 'glb'].includes(kind)) { note(`.${kind} 파일은 열 수 없습니다. .skp 또는 .glb로 저장해 주세요.`, true); return; }
  busy = true; note(kind === 'skp' ? (LOCAL && (await profile).nativeSkp !== false ? 'SketchUp 모델을 읽는 중입니다.' : 'SketchUp 모델을 여는 중입니다. 처음 한 번은 읽기 도구(약 10MB)를 내려받습니다.') : '모델을 읽는 중입니다.');
  try {
    lowMemory = Boolean((await profile).lowMemory);
    let raw;
    if (kind === 'glb') raw = await fromGlb(await file.arrayBuffer());
    else raw = await fromSkp(await readSkp(file), lowMemory);
    document.body.classList.remove('empty','advanced'); $('settings').setAttribute('aria-expanded','false'); $('start').hidden = true; view.hidden = $('modes').hidden = $('png').hidden = $('again').hidden = $('render').hidden = false;
    if (!E) { E = engine(view, lowMemory); orbit = new OrbitControls(cam(), view); orbit.zoomToCursor = true; watchView(); orbit.addEventListener('change', () => { if (mode !== 'walk') { ground = null; moved(); } }); }
    renders.forEach((r) => URL.revokeObjectURL(r.url)); renders = []; fileName = file.name.replace(/\.\w+$/, ''); key = `studio:${file.name}:${file.size}`; $('name').textContent = file.name; current = -1;
    Object.assign(E.look, structuredClone(LOOK)); shots = []; mats = {}; sel = paint = base = chosen = -1; result = null; placing = false; tab = 'camera'; if (sky) { sky = ''; await E.environment(null); } let saved = {}; try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch { /* 저장된 것이 없거나 읽을 수 없다 */ }
    if (saved.look) Object.assign(E.look, saved.look); if (saved.shots) shots = saved.shots; ratio = saved.ratio ?? 16 / 9; const m = build(raw); m.materials.forEach((x) => { x.userData.first = { color: `#${x.color.getHexString()}`, roughness: x.roughness, metalness: x.metalness, opacity: x.opacity, glow: 0 }; }); mats = saved.mats || {}; (saved.off || []).forEach((i) => m.off.add(i)); m.layers.forEach((l) => { l.first = l.hidden; l.hidden = saved.layers?.[l.name] ?? l.hidden; }); m.refresh(); E.set(m); Object.keys(mats).forEach((i) => dye(i)); plant(); fit(); setMode('orbit'); const first = m.cameras[0]; if (first) place({ ...first }); else overview();
    initial = snapshot(); undoViews.length = 0; $('undoView').disabled = true;
    draw(); window.studio = { E };
    note([`${m.info.format}, 물체 ${m.stats.objects.toLocaleString()}개, 삼각형 ${Math.round(m.stats.triangles).toLocaleString()}개`, ...m.info.warnings].join('. '));
    if (!m.info.warnings.length) chooseFloor(false);
  } catch (e) { console.error(e); note(e.message || '파일을 열지 못했습니다.', true); } finally { busy = false; }
}
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const profile = LOCAL ? fetch('/memory', {signal: AbortSignal.timeout(2000)})
  .then(r => r.ok ? r.json() : {}).catch(() => ({})) : Promise.resolve({});
let lowMemory = false;
const WHY = { 'not-skp': 'SketchUp 파일이 아니거나 앞부분이 손상된 파일입니다.', version: '아직 읽을 수 없는 새 SketchUp 형식입니다. SketchUp에서 2027 이하 버전으로 저장해 주세요.', damaged: '파일이 손상되었거나 읽을 수 없는 내용이 있어 열지 못했습니다.', offline: '처음 .skp를 열 때 읽기 도구를 내려받아야 합니다. 인터넷 연결을 확인해 주세요.', failed: '읽기 도구를 불러오지 못했습니다. 새로 고친 뒤 다시 시도해 주세요.' };
async function readSkp(file) {
  if (LOCAL && (await profile).nativeSkp !== false) { // 이 컴퓨터의 스튜디오 서버(Blender의 Python)가 있으면 그쪽이 두 배쯤 빠르다. 웹에서는 파일을 서버로 보내지 않는다
    const r = await fetch('open', { method: 'POST', body: file }).catch(() => null); if (r?.ok) return r.arrayBuffer(); if (r?.status === 422 || r?.status === 413) throw new Error((await r.json()).problem);
  }
  return new Promise((ok, no) => {
    const w = new Worker('skp-worker.js', { type: 'module' }); const end = (go, v) => { w.terminate(); go(v); }; // 끝나면 워커를 닫아 Python이 쓴 메모리(80MB 모델에 약 1GB)를 돌려준다
    w.onmessage = ({ data }) => { if (data.step === 'read') note('모델을 읽는 중입니다. 큰 모델은 시간이 걸릴 수 있습니다.'); else if (data.done) end(ok, data.done); else if (data.code) end(no, new Error(WHY[data.code] || WHY.damaged)); };
    w.onerror = () => end(no, new Error(WHY.failed)); w.postMessage(file);
  });
}
const save = () => { try { localStorage.setItem(key, JSON.stringify({ look: E.look, shots, ratio, mats, off: [...E.model.off], layers: Object.fromEntries(E.model.layers.filter((l) => l.hidden !== l.first).map((l) => [l.name, l.hidden])) })); } catch { note('이 브라우저에 저장하지 못했습니다. 저장 공간을 확인해 주세요.', true); } };

/* ── 카메라와 이동 ── */
function moved() { E.reset(); current = -1; syncCamera(); }
function place({ eye: at, target, fov }) { cam().position.fromArray(at); cam().up.set(0, 1, 0); if (fov) cam().fov = fov; cam().updateProjectionMatrix(); orbit.target.fromArray(target); cam().lookAt(orbit.target); orbit.update(); ground = null; moved(); }
function overview() { const s = E.model.box.getBoundingSphere(new THREE.Sphere()); const d = s.radius / Math.sin(THREE.MathUtils.degToRad(cam().fov / 2)) * 0.8; place({ eye: s.center.clone().addScaledVector(new THREE.Vector3(0.55, 0.5, 0.75).normalize(), d).toArray(), target: s.center.toArray() }); }
let initial = null;
let picking = false;
let lastWheel = -Infinity;
const undoViews = [];
const snapshot = () => ({ ...shape(), mode, eyeHeight:eye, ground, ratio });
function remember() {
  if (busy || !initial) return;
  const state = snapshot();
  if (JSON.stringify(state) === JSON.stringify(undoViews.at(-1))) return;
  undoViews.push(state);
  if (undoViews.length > 40) undoViews.shift();
  $('undoView').disabled = false;
}
function restoreView(state) {
  if (!state || busy) return;
  ratio = state.ratio; eye = state.eyeHeight;
  fit(); setMode(state.mode); place(state); ground = state.ground;
  drawRight(); save(); $('undoView').disabled = !undoViews.length;
}
function undoView() {
  if (busy) return;
  const now = JSON.stringify(snapshot());
  while (undoViews.length && JSON.stringify(undoViews.at(-1)) === now) undoViews.pop();
  restoreView(undoViews.pop());
  $('undoView').disabled = !undoViews.length;
}
function chooseFloor(on) {
  picking = on;
  orbit.enabled = !on && mode !== 'walk';
  view.classList.toggle('placing',on);
  press($('stand'),on);
  $('stand').textContent = on ? '바닥 선택 취소' : '바닥 찍고 서기';
  stopMoving();
  note(on ? '서고 싶은 바닥을 한 번 누르세요. 취소는 Esc' :
    mode === 'walk' ? '휠로 확대·축소 · 드래그로 둘러보기 · WASD로 걷기 · Q 내리기 / E 올리기' :
    mode === 'pan' ? '끌어서 화면 이동 · 휠로 확대 및 축소' : '휠로 확대·축소 · 드래그로 회전 · Q 내리기 / E 올리기 · 바닥 클릭으로 입장');
}
function setMode(next) {
  const leavingWalk = mode === 'walk' && next !== 'walk';
  mode = next;
  if (leavingWalk) {
    orbit.target.copy(cam().position).addScaledVector(cam().getWorldDirection(new THREE.Vector3()), 3);
    orbit.update();
  }
  orbit.mouseButtons.LEFT = next === 'pan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  orbit.touches.ONE = next === 'pan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
  for (const id of ['orbit','pan','walk']) press($('mode-'+id),next === id);
  chooseFloor(false);
}
function horizontal() {
  const v = cam().getWorldDirection(new THREE.Vector3()).setY(0);
  return v.lengthSq() < .0001 ? v.set(0,0,-1) : v.normalize();
}
function enterAt(hit) {
  if (!hit || hit.normal.y < .72) {
    note('평평한 바닥을 눌러 주세요. 벽이나 빈 공간에는 설 수 없어요.',true);
    return;
  }
  const m = E.model;
  m.sorted ??= classify(m.nodes, m.layers);
  if (['ceiling','tables','desks','chairs','sofas','bookshelves','books','benches'].includes(m.sorted.kind[hit.id])) {
    note('가구나 천장으로 표시된 면입니다. 빈 바닥을 눌러 주세요.',true); return;
  }
  remember(); setMode('walk'); stand(hit.point); view.focus({preventScroll:true});
}
function stepAcross(forward, right) {
  const f = horizontal();
  cam().position.addScaledVector(f,forward).addScaledVector(new THREE.Vector3(-f.z,0,f.x),right);
  if (ground !== null && performance.now()-lastFloorCheck > 100) {
    lastFloorCheck = performance.now();
    const d = E.floor(cam().position);
    if (d !== null && eye-d < .25 && d-eye < .5) {
      cam().position.y += eye-d;
      ground = cam().position.y-eye;
    }
  }
  moved();
}
function level() {
  if (busy) return;
  remember(); setMode('walk');
  cam().lookAt(cam().position.clone().add(horizontal())); moved();
}
// 휠은 이동이나 바닥 감지와 분리한다. 캡처와 구도 저장에도 같은 화각을 쓴다.
function zoomBy(amount) {
  const half = THREE.MathUtils.degToRad(cam().fov / 2);
  const fov = 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(half) * Math.exp(-amount)));
  cam().fov = THREE.MathUtils.clamp(fov, 8, 110);
  cam().updateProjectionMatrix();
  moved();
}
function lift(distance) {
  if (ground !== null) {
    const next = Math.max(.15, cam().position.y - ground + distance);
    distance = ground + next - cam().position.y;
    if (next <= 5) eye = next;
    else ground = null;
  }
  cam().position.y += distance;
  orbit.target.y += distance;
  moved();
}
function watchView() {
  orbit.zoomSpeed = .92; orbit.rotateSpeed = .55;
  view.addEventListener('pointerdown', e => {
    if (!picking && e.isPrimary && !busy) remember();
  }, true);
  view.addEventListener('wheel', e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (busy || !e.deltaY) return;
    if (performance.now()-lastWheel > 250) remember();
    lastWheel = performance.now();
    const delta = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode ? view.clientHeight : 1);
    zoomBy(THREE.MathUtils.clamp(-delta * (e.ctrlKey ? .01 : .0016), -.45, .45));
  }, {capture:true, passive:false});
  for (const [id, action] of Object.entries({
    zoomIn: () => zoomBy(.2), zoomOut: () => zoomBy(-.2),
    raiseView: () => lift(.25), lowerView: () => lift(-.25),
  })) {
    $(id).onclick = () => {
      if (busy || !E.model) return;
      remember(); stopMoving(); action();
    };
  }
}
function stand(at) { // 바닥의 한 점에 눈높이로 선다
  ground = at.y; cam().position.set(at.x, at.y + eye, at.z); const f = cam().getWorldDirection(new THREE.Vector3()).setY(0); if (f.lengthSq() < 0.01) f.set(0, 0, -1); cam().lookAt(cam().position.clone().add(f.normalize())); orbit.target.copy(cam().position).add(f.multiplyScalar(3)); moved();
}
const keys = new Set(); const MOVES = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
const travel = new THREE.Vector2();
const LIFT = { KeyQ: -1, KeyE: 1 };
let lastFloorCheck = 0;
let drag = null;
function stopMoving() { keys.clear(); travel.set(0,0); drag = null; }
addEventListener('keydown',e=>{
  if (!E?.model || busy || e.target.closest('input, select, textarea')) return;
  if (e.key==='Escape') {
    if (picking) chooseFloor(false);
    else if (document.body.classList.contains('advanced')) $('settings').click();
    else if (mode==='walk') { remember(); setMode('orbit'); }
    return;
  }
  if ((e.metaKey || e.ctrlKey) && e.code==='KeyZ' && !e.shiftKey) { e.preventDefault(); undoView(); return; }
  if ((!MOVES[e.code] && !LIFT[e.code]) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (!keys.size) remember();
  if (MOVES[e.code] && (mode!=='walk' || picking)) setMode('walk');
  keys.add(e.code); e.preventDefault();
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',stopMoving);
view.addEventListener('pointerdown',e=>{
  if (busy || !e.isPrimary) {drag=null; return;}
  view.focus({preventScroll:true});
  drag={x:e.clientX,y:e.clientY,far:0,pan:e.button===2 || e.shiftKey};
  if (mode==='walk' || picking) view.setPointerCapture(e.pointerId);
});
view.addEventListener('contextmenu', e => e.preventDefault());
view.addEventListener('pointermove',e=>{
  if (!drag || busy) return;
  const dx=e.clientX-drag.x, dy=e.clientY-drag.y;
  drag.far+=Math.abs(dx)+Math.abs(dy);drag.x=e.clientX;drag.y=e.clientY;
  if (mode!=='walk' || picking) return;
  const k=THREE.MathUtils.degToRad(cam().fov)/view.clientHeight;
  if (drag.pan) {
    const delta=new THREE.Vector3(-dx,dy,0).applyQuaternion(cam().quaternion);
    cam().position.addScaledVector(delta,k*2); ground=null;
  } else {
    const r=new THREE.Euler().setFromQuaternion(cam().quaternion,'YXZ');
    r.y-=dx*k; r.x=THREE.MathUtils.clamp(r.x-dy*k,-1.5,1.5); r.z=0;
    cam().quaternion.setFromEuler(r);
  }
  moved();
});
view.addEventListener('pointerup',e=>{
  const click=drag && drag.far<4 && e.button===0 && !drag.pan;
  drag=null;
  if (!click || busy || placing || mode==='pan' && !picking) return;
  const hit=spot(e);
  if (picking || hit?.normal.y>=.72) enterAt(hit);
  else if (hit && mode==='orbit') { orbit.target.copy(hit.point); orbit.update(); moved(); }
});
view.addEventListener('pointercancel',()=>{drag=null;});
const spot = (e) => { const b = view.getBoundingClientRect(); return E.pick((e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); };
const direction = new THREE.Vector2();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
function walk(seconds) {
  const up = Number(keys.has('KeyE')) - Number(keys.has('KeyQ'));
  if (up) lift(up * seconds * 1.5);
  if (mode!=='walk' || picking) return;
  direction.set(0,0);
  for (const key of keys) { if (!MOVES[key]) continue; const [x,y]=MOVES[key]; direction.x+=x; direction.y+=y; }
  direction.normalize().multiplyScalar(1.8);
  travel.lerp(direction, reduced.matches ? 1 : 1-Math.exp(-seconds*(keys.size ? 15 : 25)));
  if (travel.lengthSq()<.0001) {travel.set(0,0);return;}
  stepAcross(travel.y*seconds,travel.x*seconds);
}
let before = 0; function loop(now) { requestAnimationFrame(loop); if (!E?.model || busy) return; walk(Math.min(0.1, (now - before) / 1000)); before = now; E.frame(); }
requestAnimationFrame(loop);
document.addEventListener('visibilitychange', () => {
  if (!lowMemory || !E) return;
  if (document.hidden) E.releasePreview();
  else E.reset();
});
window.addEventListener('pagehide', () => { if (lowMemory) E?.releasePreview(); });
window.addEventListener('pageshow', () => { if (lowMemory) E?.reset(); });
function fit() { const s = $('stage'); const w = s.clientWidth; const h = s.clientHeight; const a = ratio || w / h; const vw = Math.max(2, Math.min(w, Math.floor(h * a))); const vh = Math.max(2, Math.round(vw / a)); view.style.width = `${vw}px`; view.style.height = `${vh}px`; E.size(vw, vh, Math.min(2, devicePixelRatio)); }
new ResizeObserver(() => { if (E?.model && !busy) fit(); }).observe($('stage'));

/* ── 저장한 구도와 렌더 ── */
const shape = () => ({ eye: cam().position.toArray(), target: (mode !== 'walk' ? orbit.target : cam().position.clone().addScaledVector(cam().getWorldDirection(new THREE.Vector3()), 3)).toArray(), fov: cam().fov });
async function thumb() { const w = 480; const h = Math.round(w / cam().aspect); const b = await createImageBitmap(await E.still(w, h)); const c = el('canvas', { width: 236, height: 132 }); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; const k = Math.max(236 / w, 132 / h); g.drawImage(b, (236 - w * k) / 2, (132 - h * k) / 2, w * k, h * k); b.close(); return c.toDataURL('image/jpeg', 0.8); }
async function keepShot() { stopMoving(); shots.push({ name: `구도 ${shots.reduce((n, s) => Math.max(n, Number(s.name.match(/^구도 (\d+)$/)?.[1]) || 0), 0) + 1}`, ...shape(), ratio, ground, thumb: await thumb() }); current = shots.length - 1; save(); drawBottom(); }
function goShot(i) { remember(); const s = shots[i]; if (s.ratio != null && s.ratio !== ratio) { ratio = s.ratio; fit(); } place(s); ground = s.ground ?? null; if (ground !== null) eye = cam().position.y-ground; if (mode === 'walk') setMode('walk'); current = i; draw(); }
async function render() {
  if (busy) return; busy = true; $('render').disabled = true; const h = Math.round(width / (ratio || cam().aspect)); const t = performance.now();
  try {
    const blob = await E.still(width, h, (p) => { $('render').textContent = `렌더 중 ${Math.round(p * 100)}%`; }); const url = URL.createObjectURL(blob); const name = `${fileName} ${String(renders.length + 1).padStart(2, '0')}.png`; const iw = 480; const ih = Math.round(iw * h / width); const near = E.ids(cam(), iw, ih); renders.push({ url, name, w: width, h, cam: cam().clone(), ids: { w: iw, h: ih, data: Int32Array.from({ length: iw * ih }, (_, i) => near[i * 4]) } }); base = renders.length - 1; result = null; el('a', { href: url, download: name }).click(); note(`${width}×${h} 이미지를 저장했습니다. ${((performance.now() - t) / 1000).toFixed(1)}초 걸렸습니다.`); drawBottom();
  } catch (e) { console.error(e); note(e.message, true); } finally { busy = false; $('render').disabled = false; $('render').textContent = '렌더 저장'; fit(); if (tab === 'ai') drawRight(); }
}
// 지금 구도에서 모델로 확인되는 것(studio/facts.js). 작은 물체 번호 그림 한 장이면 된다
function measured(camera) {
  const M = E.model; const w = 480; const h = Math.round(w / camera.aspect); M.sorted ??= classify(M.nodes, M.layers);

  const result = facts({
    ids: E.ids(camera, w, h), w, h, nodes: M.nodes, layers: M.layers,
    materials: M.materials.map(m => ({ name: m.name, textured: Boolean(m.map) })),
    paints: M.paints, sorted: M.sorted, fov: camera.getEffectiveFOV(),
  });
  result.camera.pitch = Math.round(THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(camera.getWorldDirection(new THREE.Vector3()).y,-1,1)))*10)/10;
  result.camera.position = camera.position.toArray();
  result.camera.rotation = camera.quaternion.toArray();
  // 카메라 좌표계에서 무한히 먼 축 방향을 프레임에 투영한다. 평행선은 유한한 소실점이 없다.
  const inverse = camera.quaternion.clone().invert();
  const tangent = Math.tan(THREE.MathUtils.degToRad(camera.getEffectiveFOV() / 2));
  result.camera.vanishing = [[1,0,0],[0,1,0],[0,0,1]].map(axis => {
    const v = new THREE.Vector3(...axis).applyQuaternion(inverse);
    if (Math.abs(v.z) < 1e-6) return null;
    return [.5 - v.x / (2 * tangent * camera.aspect * v.z), .5 + v.y / (2 * tangent * v.z)];
  });
  return result;
}
async function handoff(download = false) { // 지금 구도를 원본 재질과 텍스처 그대로 캡처해 프롬프트 화면으로 넘긴다
  if (busy) return; chooseFloor(false); busy = true; const b = $(download ? 'png' : 'render');
  const label = b.textContent;
  $('png').disabled = $('render').disabled = true; const h = Math.round(width / (ratio || cam().aspect));
  try {
    const camera = cam().clone();
    camera.aspect = width / h;
    const blob = await E.still(width, h, (p) => { b.textContent = `캡처 중 ${Math.round(p * 100)}%`; }); const file = new File([blob], `${fileName} 구도.png`, { type: 'image/png' });
    if (download) {
      const url = URL.createObjectURL(file);
      el('a', { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      note(width + '×' + h + ' PNG 다운로드를 요청했습니다.');
      return;
    }
    let facts = null;
    try { facts = measured(camera); } catch { /* 측정 불가 시에도 구도를 보낸다 */ }
    const key = await Handoff.put({ file, facts });
    location.href = '../smart/?from=3d&frame=' + key;
  } catch {
    note(download ? 'PNG를 만들지 못했습니다. 다시 시도해 주세요.' : '구도를 넘기지 못했습니다. PNG로 저장 후 이미지로 열어 주세요.', true);
  } finally {
    busy = false;
    $('png').disabled = $('render').disabled = false;
    b.textContent = label;
    fit();
  }
}
function drawBottom() {
  const cams = E.model.cameras.map((c) => button('', () => { remember(); place(c); drawBottom(); }, 'add', { textContent: c.name }));
  const list = shots.map((s, i) => el('div', { className: 'shot' }, press(el('button', { type: 'button', onclick: () => goShot(i) }, el('img', { src: s.thumb, alt: '' }), el('span', { textContent: s.name })), current === i), button('×', () => { shots.splice(i, 1); current = -1; save(); drawBottom(); }, 'x', { ariaLabel: `${s.name} 지우기` })));
  $('bottom').replaceChildren(el('section', {}, el('h2', { textContent: '구도' }), el('div', { className: 'strip' }, ...cams, ...list, button('지금 구도 저장', keepShot, 'add'))),
    renders.length ? el('section', {}, el('h2', { textContent: '렌더' }), el('div', { className: 'strip' }, ...renders.map((r, i) => el('div', { className: 'shot' }, press(el('button', { type: 'button', onclick: () => { if (base !== i) { base = i; result = null; chosen = -1; } tab = 'ai'; draw(); } }, el('img', { src: r.url, alt: '' }), el('span', { textContent: `${String(i + 1).padStart(2, '0')}, ${r.w}×${r.h}` })), tab === 'ai' && base === i))))) : '');
}

/* ── 오른쪽 설정 ── */
function slide(text, value, [min, max, step], unit, go, id) { const out = el('output', { textContent: unit(value) }); const input = el('input', { type: 'range', min, max, step, value, id: id || '', ariaLabel: text, oninput: (e) => { const v = Number(e.target.value); out.textContent = unit(v); go(v); }, onchange: save }); return el('label', { className: 'slide' }, text, out, input); }
const pickOne = (text, value, options, go) => { const s = el('select', { onchange: (e) => { go(e.target.value); save(); } }, ...options.map(([v, t]) => el('option', { value: v, textContent: t, selected: String(v) === String(value) }))); return el('label', { className: 'field' }, text, s); };
const mm = (fov) => Math.round(12 / Math.tan(THREE.MathUtils.degToRad(fov / 2))); const lens = (v) => `${Math.round(v)}°, ${mm(v)}mm`;
let sync = () => {}; function syncCamera() { sync(); if (current === -1) document.querySelectorAll('#bottom .shot [aria-pressed="true"]').forEach((b) => press(b, false)); }
const TABS = { camera: '카메라' }; // 3D 편집기가 아니라 구도를 고르는 화면이다. 물체, 빛, 재질 편집은 보이지 않는다
const section = (title, ...kids) => el('section', {}, el('h2', { textContent: title }), ...kids); const hint = (text, className = 'hint') => el('p', { textContent: text, className });
function drawRight() {
  $('tabs').replaceChildren(...Object.entries(TABS).map(([k, t]) => press(button(t, () => { tab = k; draw(); $(`tab-${k}`).focus(); }, '', { id: `tab-${k}` }), tab === k))); sync = () => {};
  $('panel').replaceChildren(...{ thing: thingPanel, camera: cameraPanel, light: lightPanel, ai: aiPanel }[tab]()); drawCompare();
}
function cameraPanel() {
  const fov = slide('시야각', cam().fov, [8, 110, 1], lens, (v) => { cam().fov = v; cam().updateProjectionMatrix(); moved(); }); const height = slide('눈높이', ground === null ? eye : cam().position.y - ground, [0.15, 5, 0.05], (v) => `${v.toFixed(2)}m`, (v) => { eye = v; if (ground === null) { const d = E.floor(cam().position); if (d === null) { note('발밑에 바닥이 없어 눈높이를 맞출 수 없습니다.', true); return; } ground = cam().position.y - d; } const d = ground + v - cam().position.y; cam().position.y += d; orbit.target.y += d; if (mode !== 'walk') orbit.update(); moved(); });
  for (const field of [fov,height]) {
    field.addEventListener('pointerdown', remember);
    field.addEventListener('keydown', e => { if (!e.repeat) remember(); });
  }
  const at = el('dd'); sync = () => {
    height.querySelector('input').value = eye;
    height.querySelector('output').textContent = ground === null ? '자유 이동' : eye.toFixed(2)+'m';
    fov.querySelector('input').value = cam().fov; fov.querySelector('output').textContent = lens(cam().fov); at.textContent = cam().position.toArray().map((v) => v.toFixed(2)).join(', '); }; sync();
  return [section('카메라', fov, height, el('dl', { className: 'facts' }, el('dt', { textContent: '위치(m)' }), at), el('div', { className: 'row' }, button('모델 전체 보기', () => { remember(); setMode('orbit'); overview(); }))),
    section('저장할 이미지', pickOne('비율', ratio, [[16 / 9, '16:9'], [3 / 2, '3:2'], [4 / 3, '4:3'], [1, '1:1'], [9 / 16, '9:16'], [0, '화면에 맞춤']], (v) => { remember(); ratio = Number(v); fit(); moved(); }), pickOne('가로 크기', width, [[1280, '1280'], [1920, '1920'], [2560, '2560'], [3840, '3840']], (v) => { width = Number(v); })),
    ...photo()];
}
const graded = (k) => (v) => { E.look[k] = v; E.grade(); E.reset(); };
const photo = () => { const L = E.look; return [section('사진', slide('노출', L.exposure, [-4, 4, 0.1], (v) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`, graded('exposure')), slide('화면 색온도', L.white, [3000, 10000, 100], (v) => `${v}K`, graded('white')), slide('구석 그림자', L.corner, [0, 1, 0.05], (v) => `${Math.round(v * 100)}%`, graded('corner')), pickOne('톤', L.tone, Object.entries(TONES).map(([k, [t]]) => [k, t]), graded('tone')))]; };
function lightPanel() {
  const L = E.look; const lit = (k) => (v) => { L[k] = v; E.light(); };
  const load = el('input', { type: 'file', accept: '.hdr,.exr', className: 'sr', onchange: async (e) => { const f = e.target.files[0]; if (!f) return; try { await E.environment(f); sky = f.name; note(`${f.name}을 하늘과 주변 빛으로 씁니다.`); } catch (x) { console.error(x); note('이 HDRI는 읽을 수 없습니다. .hdr이나 .exr 파노라마인지 확인해 주세요.', true); } draw(); } });
  return [section('햇빛', slide('방향', L.azimuth, [0, 360, 1], (v) => `${v}°`, lit('azimuth')), slide('높이', L.altitude, [0, 90, 1], (v) => `${v}°`, lit('altitude')), slide('세기', L.sun, [0, 10, 0.1], (v) => v.toFixed(1), lit('sun')), slide('색온도', L.sunK, [2000, 9000, 100], (v) => `${v}K`, lit('sunK'))),
    section('하늘과 주변', slide('세기', L.sky, [0, 3, 0.05], (v) => v.toFixed(2), lit('sky')), hint(sky ? `${sky} 사용 중. 햇빛은 따로 비추니 겹치면 세기를 0으로 낮추세요.` : '해의 높이로 계산한 하늘입니다.'), el('div', { className: 'row' }, el('label', { className: 'plain' }, 'HDRI 파일', load), sky ? button('계산한 하늘로', async () => { sky = ''; await E.environment(null); draw(); }) : null)),
    section('반사', hint(L.mirror ? '고른 자리에서 본 주변이 비칩니다. 멀리 옮겼다면 다시 누르세요.' : '지금은 하늘만 비칩니다. 실내에서는 아래 버튼을 눌러야 방이 비칩니다.'), el('div', { className: 'row' }, button('이 자리의 주변 비추기', () => { L.mirror = cam().position.toArray(); E.light(); save(); draw(); }), L.mirror ? button('하늘만', () => { L.mirror = null; E.light(); save(); draw(); }) : null)),
    section('인공조명', ...L.lamps.map((o, i) => el('div', { className: 'lamp' }, pickOne(`조명 ${i + 1}`, o.down, [['true', '아래로'], ['false', '사방으로']], (v) => { o.down = v === 'true'; E.light(); }), slide('세기', o.power, [0, 40, 0.5], (v) => v.toFixed(1), (v) => { o.power = v; E.light(); }), slide('색온도', o.k, [2000, 9000, 100], (v) => `${v}K`, (v) => { o.k = v; E.light(); }), slide('높이', o.at[1], [E.model.box.min.y, E.model.box.max.y, 0.05], (v) => `${v.toFixed(2)}m`, (v) => { o.at[1] = v; E.light(); }), el('div', { className: 'row' }, button('지우기', () => { L.lamps.splice(i, 1); E.light(); save(); draw(); })))),
      L.lamps.length < MAX_LAMPS ? button(placing ? '놓을 자리를 누르세요' : '조명 놓기', () => { placing = !placing; view.classList.toggle('placing', placing); if (placing) note('천장이나 벽에서 조명을 놓을 자리를 누르세요.'); drawRight(); }, 'plain wide') : hint(`조명은 ${MAX_LAMPS}개까지 놓을 수 있습니다.`))];
}

/* ── 물체와 재질 ── */
let kids = []; let open_ = new Set(); let limit = new Map();
const N = () => E.model.nodes; const nameOf = (i) => N().name[i] || (kids[i]?.length ? '이름 없는 묶음' : '이름 없는 물체'); const tagOf = (i) => { const t = E.model.layers[N().layer[i]].name; return ['Layer0', '전체'].includes(t) ? '' : t; };
const label = (i) => { for (let k = i; k > 0; k = N().parent[k]) if (N().name[k] || tagOf(k)) return N().name[k] || tagOf(k); return ''; }; // 가장 가까운 이름이나 태그
const owner = (i) => { let name = ''; for (let k = i; k > 0; k = N().parent[k]) { if (tagOf(k)) return tagOf(k); name = N().name[k] || name; } return name; }; // 알아보기 쉬운 큰 단위: 태그, 없으면 가장 바깥 이름
function plant() { kids = N().name.map(() => []); N().parent.forEach((p, i) => { if (p >= 0) kids[p].push(i); }); open_ = new Set(); limit = new Map(); $('find').value = ''; }
function changed() { E.model.refresh(); E.light(); E.mark(sel >= 0 ? E.model.bounds(sel) : null); save(); draw(); }
function choose(id, go) { sel = id; paint = -1; if (id >= 0) { tab = 'thing'; for (let k = id; N().parent[k] > 0; k = N().parent[k]) open_.add(N().parent[k]); for (let k = id; k > 0; k = N().parent[k]) { const at = kids[N().parent[k]].indexOf(k); if (at >= (limit.get(N().parent[k]) || 100)) limit.set(N().parent[k], at + 20); } } E.mark(id >= 0 ? E.model.bounds(id) : null); draw(); if (id >= 0 && !go) document.querySelector('.node.on')?.scrollIntoView({ block: 'nearest' }); }
function row(i, deep) {
  const more = kids[i].length > 0; const li = el('li', { className: `node${i === sel ? ' on' : ''}${E.model.shown[i] ? '' : ' off'}` }, more ? button(open_.has(i) ? '▾' : '▸', () => { if (open_.has(i)) open_.delete(i); else open_.add(i); drawTree(); $(`open-${i}`).focus(); }, 'open', { id: `open-${i}`, ariaLabel: `${nameOf(i)} 안쪽`, ariaExpanded: String(open_.has(i)) }) : null, button(nameOf(i) + (more ? ` (${kids[i].length})` : ''), () => choose(i, true), 'name', { title: nameOf(i) })); if (!more) li.lastChild.style.paddingLeft = '22px'; li.style.setProperty('--deep', deep); return li;
}
function drawTree() {
  const rows = []; const word = $('find').value.trim().toLowerCase();
  if (word) { let n = 0; for (let i = 1; i < N().name.length; i++) if (N().name[i].toLowerCase().includes(word)) { n++; if (n <= 100) rows.push(row(i, 0)); } rows.push(el('li', { className: 'hint', textContent: n > 100 ? `${n.toLocaleString()}개 가운데 100개를 보여 줍니다.` : n ? `${n}개` : '찾지 못했습니다.' })); }
  else { const walkTree = (p, deep) => { const max = limit.get(p) || 100; for (const i of kids[p].slice(0, max)) { rows.push(row(i, deep)); if (open_.has(i)) walkTree(i, deep + 1); } if (kids[p].length > max) rows.push(el('li', {}, button(`${(kids[p].length - max).toLocaleString()}개 더 보기`, () => { limit.set(p, max + 200); drawTree(); }, 'plain'))); }; walkTree(0, 0); }
  $('tree').replaceChildren(...rows);
  const tags = E.model.layers.length > 1 ? [el('h2', { textContent: '태그' }), ...E.model.layers.map((l) => el('label', { className: 'eye' }, el('input', { type: 'checkbox', checked: !l.hidden, onchange: (e) => { l.hidden = !e.target.checked; changed(); } }), l.name === 'Layer0' ? '태그 없음' : l.name))] : []; $('layers').replaceChildren(...tags); $('layers').hidden = !tags.length;
}
function dye(i) { // 고친 재질을 실제 렌더 재질에 넣는다
  const m = E.model.materials[i]; if (!m) return; const v = { ...m.userData.first, ...mats[i] }; m.color.set(v.color); m.roughness = v.roughness; m.metalness = v.metalness; m.opacity = v.opacity; const clear = v.opacity < 0.99; if (m.transparent !== clear) { m.transparent = clear; m.needsUpdate = true; E.model.draws.forEach((d) => { if (d.userData.material === Number(i)) d.castShadow = !clear; }); }
  if (v.glow && m.emissiveMap !== m.map) { m.emissiveMap = m.map; m.needsUpdate = true; } m.userData.glow ??= [m.emissive.clone(), m.emissiveIntensity]; if (v.glow) { m.emissive.set(v.color); m.emissiveIntensity = v.glow; } else { m.emissive.copy(m.userData.glow[0]); m.emissiveIntensity = m.userData.glow[1]; }
}
const chips = new Map(); const chip = (m) => { if (!m.map?.image) return ''; if (!chips.has(m.map.uuid)) { const c = el('canvas', { width: 44, height: 44 }); c.getContext('2d').drawImage(m.map.image, 0, 0, 44, 44); chips.set(m.map.uuid, `url(${c.toDataURL('image/jpeg')})`); } return chips.get(m.map.uuid); };
function thingPanel() {
  if (sel < 0) return [hint('화면이나 왼쪽 목록에서 물체를 고르면 크기와 재질이 나옵니다.')];
  const M = E.model; const box = M.bounds(sel); const size = box.getSize(new THREE.Vector3()); const off = M.off.has(sel); const up = N().parent[sel]; const list = M.paints(sel); if (paint < 0 || !list.includes(paint)) [paint = -1] = list;
  const facts = [['태그', tagOf(sel) || '없음'], ['크기(m)', box.isEmpty() ? '숨겨져 있음' : `${size.x.toFixed(2)} × ${size.z.toFixed(2)} × ${size.y.toFixed(2)}`], ['안쪽', kids[sel].length ? `${kids[sel].length}개` : '없음']];
  const out = [section(nameOf(sel), el('dl', { className: 'facts' }, ...facts.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])), el('div', { className: 'row' }, button(off ? '보이기' : '숨기기', () => { if (off) M.off.delete(sel); else M.off.add(sel); changed(); }), up > 0 ? button('바깥 묶음', () => choose(up)) : null, box.isEmpty() ? null : button('가까이 보기', () => { const c = box.getCenter(new THREE.Vector3()); const d = Math.max(0.5, size.length() / 2 / Math.sin(THREE.MathUtils.degToRad(cam().fov / 2))); const f = cam().getWorldDirection(new THREE.Vector3()); setMode('orbit'); place({ eye: c.clone().addScaledVector(f, -d).toArray(), target: c.toArray() }); })))];
  if (!list.length) return out; const m = M.materials[paint]; const first = m.userData.first; const v = { ...first, ...mats[paint] }; const edit = (k) => (x) => { mats[paint] = { ...mats[paint], [k]: x }; dye(paint); E.light(); }; const pct = (x) => `${Math.round(x * 100)}%`;
  out.push(section('재질', ...list.slice(0, 30).map((i) => { const b = press(button('', () => { paint = i; drawRight(); }, 'paint'), i === paint); const dot = el('i'); dot.style.background = `#${M.materials[i].color.getHexString()}`; const t = chip(M.materials[i]); if (t) dot.style.backgroundImage = t; b.append(dot, el('span', { textContent: M.materials[i].name || '이름 없는 재질' })); return b; }), list.length > 30 ? hint(`${list.length}개 가운데 30개입니다. 안쪽 물체를 고르면 나머지가 나옵니다.`) : null),
    section('재질 조절', hint('이 재질을 쓰는 모든 곳에 적용됩니다.'), el('label', { className: 'color' }, m.map ? '덧입힐 색' : '색', el('input', { type: 'color', value: v.color, oninput: (e) => edit('color')(e.target.value), onchange: save })), slide('거칠기', v.roughness, [0, 1, 0.01], pct, edit('roughness')), slide('금속', v.metalness, [0, 1, 0.01], pct, edit('metalness')), slide('불투명도', v.opacity, [0.05, 1, 0.01], pct, edit('opacity')), slide('스스로 빛남', v.glow, [0, 10, 0.1], (x) => x.toFixed(1), edit('glow')), v.glow ? hint('밝게 보이기만 하고 주변을 비추지는 않습니다. 비추려면 조명을 놓으세요.') : null, el('div', { className: 'row' }, button('원래 재질로', () => { delete mats[paint]; dye(paint); E.light(); save(); drawRight(); }))));
  return out;
}

/* ── 실사화 ── */
const download = (blob, name) => { const url = URL.createObjectURL(blob); el('a', { href: url, download: name }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000); };
function copier(text, title, done) { const paper = el('div', { className: 'copy', lang: 'en', tabIndex: 0, textContent: text }); const more = el('details', {}, el('summary', { textContent: '글 보기' }), paper); return [button(title, async () => { try { await navigator.clipboard.writeText(text); note(done); } catch { more.open = true; getSelection().selectAllChildren(paper); note('자동으로 복사하지 못했습니다. 선택된 글을 직접 복사해 주세요.', true); } }, 'plain wide'), more]; }
const placeOf = ([x, y, w, h]) => { const cx = x + w / 2; const cy = y + h / 2; return [w > 0.7 ? '' : cx < 0.36 ? '왼쪽' : cx > 0.64 ? '오른쪽' : '가운데', h > 0.6 ? '' : cy < 0.36 ? '위' : cy > 0.64 ? '아래' : ''].filter(Boolean).join(' ') || '화면 전체'; };
function aiPanel() {
  const r = renders[base]; if (!r) return [section('실사화', hint('지금 구도를 렌더로 저장하면 여기에서 보낼 글과 구조 자료를 받고, 돌려받은 이미지를 비교할 수 있습니다.'), button('렌더 저장', render, 'main wide'))];
  const data = (kind, file) => async () => { try { const d = E.maps(r.cam, r.w, r.h); const stem = r.name.replace('.png', ''); download(await maps[kind](d, r.w, r.h), `${stem} ${file}.png`); if (kind === 'objects') { const used = new Set(); for (let i = 0; i < d.ids.length; i += 4) if (d.ids[i]) used.add(d.ids[i]); download(new Blob([JSON.stringify([...used].sort((a, b) => a - b).map((n) => ({ number: n, name: N().name[n - 1], near: label(n - 1), tag: tagOf(n - 1) })), null, 1)], { type: 'application/json' }), `${stem} ${file}.json`); } note(`${file} 자료를 저장했습니다.`); } catch (e) { console.error(e); note('자료를 만들지 못했습니다. 저장 크기를 줄여 다시 렌더해 주세요.', true); } };
  const pickFile = (text, className) => el('label', { className }, text, el('input', { type: 'file', accept: 'image/*', className: 'sr', onchange: (e) => { if (e.target.files[0]) check(e.target.files[0]); } }));
  const out = [section(`렌더 ${String(base + 1).padStart(2, '0')}`, hint(`ChatGPT에 ‘${r.name}’과 아래 글을 보내면 됩니다. 글은 구조를 지켜 달라는 부탁이라, 받은 이미지를 꼭 비교하세요.`), ...copier(prompt(r), '보낼 글 복사', `복사했습니다. ‘${r.name}’을 첨부하고 붙여 넣으세요.`), el('div', { className: 'row' }, button('렌더 다시 저장', () => el('a', { href: r.url, download: r.name }).click())))];
  const kit = section('구조 자료', hint('깊이나 면 방향을 입력받는 다른 이미지 도구에 쓰는 자료입니다. ChatGPT에 보낼 때는 필요 없습니다.'), el('div', { className: 'row' }, button('깊이', data('depth', '깊이')), button('면 방향', data('normal', '면 방향')), button('물체 번호', data('objects', '물체 번호'))));
  if (!result) return [...out, section('받은 이미지 비교', hint('렌더와 달라졌을 만한 곳을 찾습니다.'), pickFile('받은 이미지 올리기', 'main wide')), kit];
  const all = result.items.map((t, i) => [t, i]); const main = all.filter(([t]) => t.level !== 'low'); const low = all.filter(([t]) => t.level === 'low');
  return [section('비교 결과', hint(main.length ? `먼저 볼 곳 ${main.length}군데입니다. 이전 시험에서 ‘높음’은 모두 실제 변화였고, ‘보통’은 셋 중 하나쯤만 맞았습니다.` : '먼저 볼 곳을 찾지 못했습니다. 똑같다는 뜻은 아니니 직접 비교해 보세요.'), ...main.flatMap(([t, i]) => found(t, i)), low.length ? el('details', { open: low.some(([, i]) => i === chosen) }, el('summary', { textContent: `빛 차이로 보이는 곳 ${low.length}군데` }), ...low.flatMap(([t, i]) => found(t, i))) : null, el('div', { className: 'row' }, button('3D로 돌아가기', () => { result = null; chosen = -1; drawRight(); }), pickFile('다른 이미지', 'plain'))), ...out, kit];
}
function found(t, i) {
  const what = t.kind === 'camera' ? [] : inside(result.source, t.box, owner); const b = press(button('', () => { chosen = chosen === i ? -1 : i; drawRight(); $(`found-${i}`)?.focus({ preventScroll: true }); }, 'found', { id: `found-${i}` }), chosen === i);
  b.append(el('b', {}, SAY[t.kind], el('span', { className: t.level, textContent: LEVELS[t.level] })), el('small', { textContent: [t.kind === 'camera' ? '화면 전체' : placeOf(t.box), what.length ? `이 자리의 물체: ${what.join(', ')}` : ''].filter(Boolean).join('. ') })); if (chosen !== i) return [b];
  const out = [b, hint(t.why)]; if (t.kind === 'camera') return out; const W = result.before.width; const H = result.before.height; const s = Math.max(t.box[2] * W, t.box[3] * H * 1.6, 120) * 1.2; const cw = Math.min(W, s); const ch = Math.min(H, Math.max(s * 0.6, t.box[3] * H * 1.15)); const x = Math.max(0, Math.min(W - cw, (t.box[0] + t.box[2] / 2) * W - cw / 2)); const y = Math.max(0, Math.min(H - ch, (t.box[1] + t.box[3] / 2) * H - ch / 2));
  out.push(el('div', { className: 'pair' }, ...[[result.before, '렌더'], [result.after, '받은 이미지']].map(([c, n]) => { const z = el('canvas', { width: 400, height: Math.round(400 * ch / cw), role: 'img', ariaLabel: `${n} 확대` }); z.getContext('2d').drawImage(c, x, y, cw, ch, 0, 0, z.width, z.height); return el('figure', {}, z, n); })));
  const text = fix(result.source, t); return text ? [...out, ...copier(text, '고쳐 달라는 글 복사', '복사했습니다. 받은 이미지를 먼저, 렌더를 두 번째로 첨부하고 붙여 넣으세요.')] : out;
}
async function check(file) { const url = URL.createObjectURL(file); note('두 이미지를 비교하는 중입니다.'); try { const got = await compare(renders[base], url); if (result) URL.revokeObjectURL(result.url); result = got; chosen = -1; note(got.items.some((t) => t.level !== 'low' && t.kind !== 'camera') ? '점선은 확인해 볼 곳, 실선은 달라졌을 가능성이 높은 곳입니다.' : '비교를 마쳤습니다.'); } catch (e) { console.error(e); URL.revokeObjectURL(url); note(e.message, true); } drawRight(); }
let cut = 50;
function drawCompare() {
  const at = $('compare'); at.hidden = !(result && tab === 'ai'); if (at.hidden) { at.replaceChildren(); return; } const { w, h, url } = result.source;
  const ink = el('canvas', { width: 1200, height: Math.round(1200 * h / w) }); const g = ink.getContext('2d'); result.items.forEach((t, i) => { if (t.kind === 'camera' || (chosen >= 0 ? i !== chosen : t.level === 'low')) return; const [x, y, bw, bh] = t.box; for (const [line, color] of [[8, '#fff'], [4, t.level === 'high' ? '#c82814' : '#145adc']]) { g.lineWidth = line; g.strokeStyle = color; g.setLineDash(line === 8 || t.level === 'high' ? [] : [14, 8]); g.strokeRect(x * 1200, y * ink.height, bw * 1200, bh * ink.height); } });
  const pics = el('div', { className: 'pics' }, el('img', { src: url, alt: '렌더' }), el('img', { src: result.url, alt: '받은 이미지' }), ink); const s = $('stage'); pics.style.setProperty('--w', `${Math.floor((s.clientHeight - 90) * w / h)}px`); pics.style.setProperty('--cut', `${cut}%`);
  at.replaceChildren(pics, el('label', {}, '렌더', el('input', { type: 'range', min: 0, max: 100, value: cut, ariaLabel: '렌더와 받은 이미지의 경계', oninput: (e) => { cut = Number(e.target.value); pics.style.setProperty('--cut', `${cut}%`); } }), '받은 이미지'));
}
function draw() { drawRight(); drawBottom(); drawTree(); }

$('find').oninput = drawTree;
$('file').onchange = (e) => { if (e.target.files[0]) open(e.target.files[0]); e.target.value = ''; };
for (const id of ['orbit','pan','walk']) $('mode-'+id).onclick = () => {
  if (busy) return;
  if (mode !== id) remember();
  setMode(id); view.focus({ preventScroll:true });
};
$('stand').onclick = () => { if (!busy) chooseFloor(!picking); };
$('level').onclick = level;
$('homeView').onclick = () => { remember(); restoreView(initial); };
$('undoView').onclick = undoView;
$('settings').onclick=()=>{
  if (busy) return;
  const open=document.body.classList.toggle('advanced');
  $('settings').setAttribute('aria-expanded',String(open));
  if (!open && picking) chooseFloor(false);
  fit();
};
$('render').onclick = () => handoff(); $('png').onclick = () => handoff(true);
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (!f) return; if (tab === 'ai' && renders[base] && f.type.startsWith('image/')) check(f); else open(f); });
