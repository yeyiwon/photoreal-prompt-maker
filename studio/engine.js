// 그리기. 화면과 저장 이미지가 같은 길을 지난다: 빛이 있는 장면을 여러 번 조금씩 어긋나게 그려 평균 내고(부드러운 그림자, 매끈한 가장자리), 마지막에 노출과 색온도를 입힌다.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';
import { EXRLoader } from 'three/addons/loaders/EXRLoader.js';

export const TONES = { agx: ['자연스럽게(AgX)', THREE.AgXToneMapping], aces: ['대비 강하게(ACES)', THREE.ACESFilmicToneMapping], neutral: ['재질 색 그대로(Neutral)', THREE.NeutralToneMapping] };
export const LOOK = { azimuth: 215, altitude: 42, sun: 3, sunK: 5400, sky: 1, corner: 0.7, exposure: 0.4, white: 6500, tone: 'agx', lamps: [], mirror: null };
export const MAX_LAMPS = 6; // 그림자까지 그리는 조명이라 그래픽 장치가 한 번에 다루는 수에 맞췄다
const SAMPLES = 32;
// 하늘빛의 절반은 가려진 곳을 계산하는 둘째 방향광(하늘의 여러 방향을 돌아가며 비춘다)이 맡고, 나머지 절반은 사방에서 오는 빛이 맡는다.
function patch(name, from, to) { const at = THREE.ShaderChunk[name]; if (!at.includes(from)) throw new Error(`셰이더에서 ${from}을 찾지 못했습니다.`); THREE.ShaderChunk[name] = at.replace(from, to); }
const DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
{ const at = THREE.ShaderChunk.lights_fragment_begin; const i = at.indexOf(DIRECT, at.indexOf('i < NUM_DIR_LIGHTS')); if (i < 0) throw new Error('방향광 셰이더를 찾지 못했습니다.'); // 하늘빛은 점으로 반짝이지 않게 번들거림을 뺀다
  THREE.ShaderChunk.lights_fragment_begin = `${at.slice(0, i)}{ vec3 gloss = reflectedLight.directSpecular; ${DIRECT}\n#if UNROLLED_LOOP_INDEX == 1\nreflectedLight.directSpecular = gloss;\n#endif\n}${at.slice(i + DIRECT.length)}`; }
patch('lights_fragment_maps', 'iblIrradiance += getIBLIrradiance( geometryNormal );', 'iblIrradiance += 0.5 * getIBLIrradiance( geometryNormal );');
// 색온도(K)의 빛 색. 밝기는 바꾸지 않는다
export function kelvin(k) {
  const t = k / 100; const c = (v) => Math.min(255, Math.max(1, v)) / 255; const r = t <= 66 ? 1 : c(329.7 * (t - 60) ** -0.1332); const g = t <= 66 ? c(99.47 * Math.log(t) - 161.12) : c(288.12 * (t - 60) ** -0.0755); const b = t >= 66 ? 1 : t <= 19 ? 0.01 : c(138.52 * Math.log(t - 10) - 305.04);
  const x = new THREE.Color().setRGB(r, g, b, THREE.SRGBColorSpace); return x.multiplyScalar(1 / (0.2126 * x.r + 0.7152 * x.g + 0.0722 * x.b));
}
const radical = (n, base) => { let r = 0; let f = 1 / base; while (n) { r += f * (n % base); n = Math.floor(n / base); f /= base; } return r; }; // 고르게 퍼지는 수열
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';

export function engine(canvas, lowMemory = false) {
  // 해상도, 안티앨리어싱, 누적 횟수는 모든 메모리 환경에서 동일하다.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = true;
  const floats = renderer.extensions.has('EXT_float_blend') ? THREE.FloatType : THREE.HalfFloatType;
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.05, 500); const sun = new THREE.DirectionalLight(0xffffff, 3); const dome = new THREE.DirectionalLight(0xffffff, 1); sun.shadow.mapSize.set(4096, 4096); dome.shadow.mapSize.set(2048, 2048); for (const l of [sun, dome]) { l.castShadow = true; l.shadow.normalBias = 0.02; scene.add(l, l.target); }
  const pmrem = new THREE.PMREMGenerator(renderer); const cube = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const air = new THREE.Scene(); const sky = new Sky(); sky.scale.setScalar(900); sky.material.uniforms.showSunDisc.value = 0; sky.material.uniforms.cloudCoverage.value = 0; sky.material.uniforms.rayleigh.value = 1.4; sky.material.uniforms.turbidity.value = 3;
  sky.material.fragmentShader = sky.material.fragmentShader.replace('#include <tonemapping_fragment>', 'float lum = dot(gl_FragColor.rgb, vec3(.2126,.7152,.0722)); gl_FragColor.rgb = mix(vec3(lum), gl_FragColor.rgb, .4) * .2; // 카메라의 낮 화이트밸런스와 햇빛 세기에 맞춘다\n#include <tonemapping_fragment>');
  const ground = new THREE.Mesh(new THREE.CircleGeometry(800, 64), new THREE.MeshBasicMaterial({ color: 0x8a8883 })); ground.rotation.x = -Math.PI / 2; ground.position.y = -2; air.add(sky, ground);
  const look = { ...LOOK }; let hdri = null; let envTarget = null; let model = null; let probes = []; let lamps = []; const near = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const marks = new THREE.Scene(); // 고른 물체와 조명의 자리. 저장 이미지에는 들어가지 않는다
  const frameBox = new THREE.Box3Helper(new THREE.Box3(), 0xc2410c); frameBox.material.toneMapped = false; frameBox.visible = false; const dots = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0xc2410c, size: 8, sizeAttenuation: false, toneMapped: false })); dots.frustumCulled = false; marks.add(frameBox, dots);

  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const mean = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'uniform sampler2D t; uniform float a; varying vec2 vUv; void main(){ gl_FragColor=vec4(min(texture2D(t,vUv).rgb,vec3(64.)),a); }', uniforms: { t: { value: null }, a: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  const finish = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'uniform sampler2D t; uniform sampler2D ao; uniform float corner; uniform vec3 gain; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(t,vUv).rgb*gain*mix(1.,texture2D(ao,vUv).r,corner),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', uniforms: { t: { value: null }, ao: { value: null }, corner: { value: 0 }, gain: { value: new THREE.Vector3(1, 1, 1) } }, depthTest: false, depthWrite: false });
  const REACH = 0.6; // 구석 그림자가 미치는 거리(m)
  const corners = new THREE.ShaderMaterial({ vertexShader: VS, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: null }, a: { value: 1 }, n: { value: 0 }, span: { value: new THREE.Vector2() }, look: { value: new THREE.Matrix3() } },
    fragmentShader: `uniform sampler2D t; uniform float a; uniform float n; uniform vec2 span; uniform mat3 look; varying vec2 vUv;
      float rnd(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
      void main(){ vec4 g=texture2D(t,vUv); float hit=0.;
        if(g.w>0.){ vec3 p=vec3((vUv*2.-1.)*span*g.w,-g.w); vec3 N=normalize(look*g.xyz); p+=N*g.w*.002;
          for(int i=0;i<12;i++){ vec3 s=vec3(gl_FragCoord.xy,n*12.+float(i)); float u=rnd(s)*6.2831853; float v=rnd(s+17.)*2.-1.; vec3 d=normalize(N+vec3(sqrt(1.-v*v)*vec2(cos(u),sin(u)),v)*.999); float far=${REACH}*rnd(s+41.); vec3 q=p+d*far;
            if(q.z>-.01) continue; vec2 at=q.xy/(-q.z*span)*.5+.5; if(any(lessThan(at,vec2(0.)))||any(greaterThan(at,vec2(1.)))) continue; float z=texture2D(t,at).w; float gap=-q.z-z; if(z>0.&&gap>.005+g.w*.002&&gap<${REACH}) hit+=1.; } }
        gl_FragColor=vec4(vec3(1.-hit/12.),a); }` });
  const draw = (material, target) => { quad.material = material; renderer.setRenderTarget(target); renderer.autoClear = target === null; renderer.render(quad, flat); renderer.autoClear = true; };
  const targets = (w, h) => ({ w, h, n: 0, one: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: 4 }), ...Object.fromEntries(['sum', 'ao', 'geo'].map((k) => [k, new THREE.WebGLRenderTarget(w, h, { type: k === 'ao' ? THREE.HalfFloatType : floats, depthBuffer: k === 'geo', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })])) });
  const drop = (t) => { for (const k of ['one', 'sum', 'ao', 'geo']) t[k].dispose(); };
  // 완성된 화면은 브라우저가 보관한다. 누적 버퍼는 다음 움직임에서 다시 만든다.
  let live = null, pw = 0, ph = 0, complete = false, idleTimer, capturing = false;
  function releasePreview() {
    clearTimeout(idleTimer);
    if (!live) return;
    drop(live);
    live = null;
  }

  const toSun = (az = look.azimuth, al = look.altitude) => new THREE.Vector3().setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - al), THREE.MathUtils.degToRad(180 - az)); // 방위각은 북쪽(-Z)에서 시계 방향
  const ball = new THREE.Sphere(new THREE.Vector3(), 10);
  function put(l, d, size) { // 그림자를 그리는 범위. 아주 큰 모델은 카메라 앞 40m만 또렷하게 그린다
    const r = Math.max(1, Math.min(40, ball.radius)); const at = ball.radius > 40 ? camera.getWorldDirection(new THREE.Vector3()).multiplyScalar(20).add(camera.position) : ball.center; const back = ball.radius > 40 ? 200 : r * 2; const c = l.shadow.camera;
    l.target.position.copy(at); l.position.copy(at).addScaledVector(d, back); Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: back + r * 1.1 }); c.updateProjectionMatrix(); l.shadow.bias = -size / c.far; l.target.updateMatrixWorld(); l.updateMatrixWorld();
  }
  function aim(n) { // 해의 크기만큼 방향을 조금씩 바꿔 그림자 가장자리를 부드럽게 하고, 하늘은 여러 방향을 고르게 돈다
    put(sun, toSun(look.azimuth + (n ? (radical(n, 2) - 0.5) * 1.2 : 0), look.altitude + (n ? (radical(n, 3) - 0.5) * 1.2 : 0)), 0.02);
    const y = n ? radical(n, 2) * 0.95 + 0.05 : 0.9; const turn = radical(n, 3) * Math.PI * 2; const k = Math.sqrt(1 - y * y); put(dome, new THREE.Vector3(k * Math.cos(turn), y, k * Math.sin(turn)), 0.03); renderer.shadowMap.needsUpdate = true;
  }
  function light() { // 설정을 실제 빛으로
    if (look.altitude <= 0) sun.intensity = 0; else sun.intensity = look.sun; sun.color.copy(kelvin(look.sunK));
    const old = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; let env;
    if (hdri) { env = pmrem.fromEquirectangular(hdri); scene.background = hdri; } else { sky.material.uniforms.sunPosition.value.copy(toSun(look.azimuth, Math.max(1, look.altitude))); new THREE.CubeCamera(0.1, 2000, cube).update(renderer, air); env = pmrem.fromCubemap(cube.texture); scene.background = cube.texture; }
    scene.environment = env.texture; scene.environmentIntensity = scene.backgroundIntensity = look.sky; const up = average(); dome.color.setRGB(...up); dome.intensity = look.sky * Math.PI; hang();
    if (look.mirror && model) { // 고른 자리에서 사방을 찍어 반사와 주변 빛으로 쓴다. 그래야 실내에 하늘 대신 방이 비친다
      const c = new THREE.CubeCamera(0.05, camera.far, near); c.position.fromArray(look.mirror); aim(0); c.update(renderer, scene); env.dispose(); env = pmrem.fromCubemap(near.texture); scene.environment = env.texture; scene.environmentIntensity = 1;
    }
    renderer.toneMapping = old; envTarget?.dispose(); envTarget = env; grade(); reset();
  }
  const small = new THREE.WebGLRenderTarget(16, 16, { type: THREE.FloatType }); const upCam = new THREE.PerspectiveCamera(120, 1, 0.1, 10); upCam.up.set(0, 0, -1); upCam.lookAt(0, 1, 0); const empty = new THREE.Scene();
  function average() { const px = new Float32Array(16 * 16 * 4); empty.background = scene.background; renderer.setRenderTarget(small); renderer.render(empty, upCam); renderer.readRenderTargetPixels(small, 0, 0, 16, 16, px); renderer.setRenderTarget(null); return [0, 1, 2].map((k) => { let n = 0; for (let i = k; i < px.length; i += 4) n += Math.min(50, px[i]); return n / 256; }); } // 하늘 쪽의 평균 빛
  function hang() { // 인공조명. 그림자는 조명이나 물체가 바뀔 때만 다시 그린다
    const same = lamps.length === look.lamps.length && lamps.every((l, i) => l.isSpotLight === look.lamps[i].down);
    if (!same) { for (const l of lamps) { scene.remove(l, l.target || l); l.dispose(); } lamps = look.lamps.map((o) => { const l = o.down ? new THREE.SpotLight(0xffffff, 1, 0, 1.05, 0.7) : new THREE.PointLight(); l.castShadow = true; l.shadow.mapSize.setScalar(o.down ? 1024 : 512); l.shadow.camera.near = 0.06; l.shadow.bias = -0.002; l.shadow.normalBias = 0.02; l.shadow.radius = 3; l.shadow.autoUpdate = false; scene.add(l); if (l.target) scene.add(l.target); return l; }); }
    lamps.forEach((l, i) => { const o = look.lamps[i]; l.position.fromArray(o.at); if (l.target) l.target.position.set(o.at[0], o.at[1] - 1, o.at[2]); l.intensity = o.power; l.color.copy(kelvin(o.k)); l.shadow.needsUpdate = true; });
    dots.geometry.dispose(); dots.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(look.lamps.flatMap((o) => o.at), 3)); dots.visible = look.lamps.length > 0;
  }
  function grade() { const a = kelvin(6500); const b = kelvin(look.white); finish.uniforms.gain.value.set(a.r / b.r, a.g / b.g, a.b / b.b); renderer.toneMapping = TONES[look.tone][1]; renderer.toneMappingExposure = 2 ** look.exposure; finish.uniforms.corner.value = look.corner; }
  const reset = () => {
    clearTimeout(idleTimer);
    complete = false;
    if (live) live.n = 0;
  };

  function sample(t, cam) {
    const n = t.n; aim(n); if (n) cam.setViewOffset(t.w, t.h, radical(n, 2) - 0.5, radical(n, 3) - 0.5, t.w, t.h); renderer.setRenderTarget(t.one); renderer.render(scene, cam); mean.uniforms.t.value = t.one.texture; mean.uniforms.a.value = 1 / (n + 1); draw(mean, t.sum);
    if (look.corner > 0) { probing(1, () => { renderer.setRenderTarget(t.geo); renderer.render(scene, cam); }); const u = corners.uniforms; const k = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)); u.t.value = t.geo.texture; u.a.value = 1 / (n + 1); u.n.value = n; u.span.value.set(k * cam.aspect, k); u.look.value.setFromMatrix4(cam.matrixWorldInverse); draw(corners, t.ao); }
    cam.clearViewOffset(); t.n++;
  }
  const show = (t, marked) => { finish.uniforms.t.value = t.sum.texture; finish.uniforms.ao.value = t.ao.texture; draw(finish, null); if (marked) { renderer.autoClear = false; renderer.render(marks, camera); renderer.autoClear = true; } };
  function frame() {
    if (complete || capturing || document.hidden) return false;
    live ??= targets(pw, ph);
    sample(live, camera);
    show(live, true);
    if (live.n >= SAMPLES) {
      complete = true;
      if (lowMemory) idleTimer = setTimeout(releasePreview, 2000);
    }
    return true;
  }
  function size(w, h, ratio) {
    const x = Math.max(2, Math.round(w * ratio));
    const y = Math.max(2, Math.round(h * ratio));
    camera.aspect = w / h; camera.updateProjectionMatrix();
    reset();
    if (pw === x && ph === y) return;
    releasePreview();
    pw = x; ph = y;
    renderer.setSize(pw, ph, false);
  }
  async function still(w, h, progress = () => {}) {
    if (capturing) throw Error('진행 중인 캡처가 끝날 때까지 기다려 주세요.');
    if (lowMemory) releasePreview();
    const t = targets(w, h); const cam = camera.clone(); cam.aspect = w / h; cam.updateProjectionMatrix(); const old = renderer.getSize(new THREE.Vector2());
    capturing = true;
    try {
      for (let i = 0; i < SAMPLES; i++) { sample(t, cam); if (i % 4 === 3) { progress((i + 1) / SAMPLES); await new Promise((ok) => { setTimeout(ok); }); } }
      renderer.setSize(w, h, false); show(t); const blob = await new Promise((ok) => { canvas.toBlob(ok, 'image/png'); }); if (!blob) throw new Error('이미지를 만들지 못했습니다. 더 작은 크기로 시도해 주세요.'); return blob;
    } finally { capturing = false; drop(t); renderer.setSize(old.x, old.y, false); reset(); }
  }

  /* ── 재는 그림: 물체 번호, 거리, 면의 방향 ── */
  const mode = { value: 0 };
  const probeOf = (m) => new THREE.ShaderMaterial({
    uniforms: { mode, map: { value: m.map || null } }, side: m.side, defines: m.alphaTest > 0 && m.map ? { CUT: '' } : {}, toneMapped: false,
    vertexShader: `attribute float nid; varying float vId; varying float vZ; varying vec3 vN; varying vec2 vT;
      void main(){ vId=nid; vT=vec2(0.);
      #ifdef CUT
        vT=uv;
      #endif
        mat3 im=mat3(instanceMatrix); vec3 n=im*(normal/vec3(dot(im[0],im[0]),dot(im[1],im[1]),dot(im[2],im[2]))); vN=mat3(modelMatrix)*n; vec4 v=modelViewMatrix*instanceMatrix*vec4(position,1.); vZ=-v.z; gl_Position=projectionMatrix*v; }`,
    fragmentShader: `uniform int mode; uniform sampler2D map; varying float vId; varying float vZ; varying vec3 vN; varying vec2 vT;
      void main(){
      #ifdef CUT
        if(texture2D(map,vT).a<.4) discard;
      #endif
        vec3 n=normalize(vN)*(gl_FrontFacing?1.:-1.); gl_FragColor= mode==0 ? vec4(floor(vId+.5)+1.,vZ,0.,1.) : vec4(n,vZ); }`,
  });
  function probing(which, go) { // 재는 재질로 잠깐 바꿔 그린다
    const bg = scene.background; const shadow = renderer.shadowMap.needsUpdate; mode.value = which; scene.background = null; renderer.shadowMap.needsUpdate = false; model.draws.forEach((d) => { d.material = probes[d.userData.material]; }); renderer.setClearColor(0, 0); go();
    model.draws.forEach((d) => { d.material = model.materials[d.userData.material]; }); scene.background = bg; renderer.shadowMap.needsUpdate = shadow;
  }
  function measure(cam, w, h, which) { const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); const out = new Float32Array(w * h * 4); probing(which, () => { renderer.setRenderTarget(t); renderer.render(scene, cam); renderer.readRenderTargetPixels(t, 0, 0, w, h, out); }); renderer.setRenderTarget(null); t.dispose(); return out; }
  function ids(from, w, h) {
    const c = from.clone(); c.aspect = w / h; c.updateProjectionMatrix();
    return measure(c, w, h, 0);
  }
  function maps(from, w, h) { const c = from.clone(); c.aspect = w / h; c.updateProjectionMatrix(); return { ids: measure(c, w, h, 0), normals: measure(c, w, h, 1), view: c.matrixWorldInverse.clone() }; } // 줄은 아래에서 위로 쌓인다
  function pick(x, y) { // 화면의 한 점(0~1)에 있는 물체와 자리
    if (!model) return null; const c = camera.clone(); c.setViewOffset(1000, 1000, x * 1000 - 0.5, y * 1000 - 0.5, 1, 1); const [id, z] = measure(c, 1, 1, 0); if (!id) return null; const n = measure(c, 1, 1, 1);
    const p = new THREE.Vector3(x * 2 - 1, 1 - y * 2, 0.5).unproject(camera).sub(camera.position); const f = camera.getWorldDirection(new THREE.Vector3()); return { id: id - 1, normal: new THREE.Vector3(n[0], n[1], n[2]), point: p.multiplyScalar(z / p.dot(f)).add(camera.position) };
  }
  const down = new THREE.PerspectiveCamera(0.5, 1, 0.02, 300); // 발밑 바닥까지의 거리
  function above(from) { if (!model) return false; down.position.copy(from); down.up.set(0, 0, 1); down.lookAt(from.x, from.y + 1, from.z); down.updateMatrixWorld(); return Boolean(measure(down, 1, 1, 0)[0]); } // 머리 위에 그린 면(천장, 지붕)이 있는지
  function floor(from) { if (!model) return null; down.position.copy(from); down.up.set(0, 0, -1); down.lookAt(from.x, from.y - 1, from.z); down.updateMatrixWorld(); const [id, z] = measure(down, 1, 1, 0); return id ? z : null; }

  function set(next) {
    if (model) { scene.remove(model.group); model.draws.forEach((d) => { d.dispose(); d.geometry.dispose(); }); const maps = new Set(model.materials.map(m => m.map).filter(Boolean));
      for (const map of maps) { map.dispose(); map.image?.close?.(); }
      model.materials.forEach(m => m.dispose()); probes.forEach((m) => m.dispose()); }
    model = next; probes = next.materials.map(probeOf); scene.add(next.group); frameBox.visible = false; next.box.getBoundingSphere(ball); const r = ball.radius; camera.far = Math.max(200, r * 12); camera.near = Math.min(0.1, r / 100); camera.updateProjectionMatrix(); light();
  }
  async function environment(file) { // HDRI 파일(.hdr, .exr). 없으면 계산한 하늘을 쓴다
    if (!file) { hdri?.dispose(); hdri = null; light(); return; } const data = (/\.exr$/i.test(file.name) ? new EXRLoader() : new HDRLoader()).setDataType(THREE.HalfFloatType).parse(await file.arrayBuffer());
    const t = new THREE.DataTexture(data.data, data.width, data.height, data.format || THREE.RGBAFormat, data.type, THREE.EquirectangularReflectionMapping, THREE.ClampToEdgeWrapping, THREE.ClampToEdgeWrapping, THREE.LinearFilter, THREE.LinearFilter); t.flipY = data.flipY; t.needsUpdate = true; hdri?.dispose(); hdri = t; light();
  }
  const mark = (box) => { frameBox.visible = Boolean(box); if (box) frameBox.box.copy(box); reset(); };
  return { renderer, scene, camera, look, mark, light, grade, reset, frame, size, still, maps, ids, pick, floor, above, set, environment, releasePreview, get samples() { return [complete ? SAMPLES : (live?.n || 0), SAMPLES]; }, get model() { return model; } };
}
