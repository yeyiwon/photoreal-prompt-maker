// skp/read.py가 만든 자료를 WebGL2로 그린다. 시점을 정하고 그 화면을 캡처하는 일만 한다.
(function () {
  'use strict';
  const VS = `#version 300 es
  layout(location=0) in vec3 p; layout(location=1) in vec2 t; layout(location=2) in mat4 m;
  uniform mat4 vp; uniform vec3 eye; out vec3 w; out vec2 uv;
  void main(){ vec4 q=m*vec4(p,1.); w=q.xyz-eye; uv=t; gl_Position=vp*q; }`;
  const FS = `#version 300 es
  precision highp float; precision highp sampler2D;
  in vec3 w; in vec2 uv; uniform vec4 color; uniform vec3 eye; uniform sampler2D tex; uniform int mode; out vec4 o;
  void main(){
    vec4 c=color; if((mode&1)==1){ c*=texture(tex,uv); if(c.a<.4) discard; }
    if((mode&4)==4){ float d=gl_FragCoord.z*255.; float a=floor(d); d=(d-a)*255.; float b=floor(d); o=vec4(a,b,floor((d-b)*255.),255.)/255.; return; }
    if((mode&2)==2){ o=c; return; }
    vec3 n=normalize(cross(dFdx(w),dFdy(w))); if(dot(n,w)>0.) n=-n;
    // 재는 그림: 거리(m), 높이, 위아래 방향, 요소 번호
    if((mode&8)==8){ o=vec4(length(w),w.y+eye.y,n.y,float(mode>>4)); return; }
    o=vec4(c.rgb*clamp(.8+.16*n.y+.09*n.x-.06*n.z,.5,1.),c.a);
  }`;

  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };
  // 축 a를 따라 k라디안 돌린다.
  const turn = (v, a, k) => { const c = Math.cos(k); const s = Math.sin(k); const x = cross(a, v); const d = dot(a, v) * (1 - c); return v.map((n, i) => n * c + x[i] * s + a[i] * d); };
  const UP = [0, 1, 0];
  const EYE = 1.6;
  const KIND = ['', 'ceiling', 'light', 'column', 'door', 'glass', 'seat', 'shelf'];

  function create(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false });
    if (!gl) throw new Error('이 브라우저에서는 3D 모델을 열 수 없습니다. 캡처 이미지로 올려 주세요.');
    const program = gl.createProgram();
    [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].forEach(([type, src]) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s); });
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('이 브라우저에서는 3D 모델을 열 수 없습니다. 캡처 이미지로 올려 주세요.');
    const at = Object.fromEntries(['vp', 'eye', 'color', 'tex', 'mode'].map((n) => [n, gl.getUniformLocation(program, n)]));
    const pickTarget = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget);
    [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([format, slot]) => { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, format, 1, 1); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, r); });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // 화면에 무엇이 얼마나 보이는지 재는 작은 그림. 실수 텍스처를 못 쓰는 브라우저에서는 재지 않는다.
    const canMeasure = Boolean(gl.getExtension('EXT_color_buffer_float'));
    const meter = { w: 0, h: 0, fb: gl.createFramebuffer(), color: gl.createRenderbuffer(), depth: gl.createRenderbuffer() };

    let tags = []; let doors = [];
    let solid = []; let glass = []; let lines = []; let box = null; let trash = [];
    let cam = null; // {eye, dir, up, fov, parallel, height, reach, standing, state, name}
    // state는 어느 장면의 숨김 상태로 그릴지, name은 파일에 저장된 시점 그대로일 때만 남는 이름이다.
    let past = []; let locked = false; let mode = 'turn';
    const api = { onchange() {} };
    const keep = () => { past.push({ ...cam }); if (past.length > 60) past.shift(); };
    const moved = () => { cam.name = ''; redraw(); api.onchange(); };
    const own = (x, kill) => { trash.push(() => gl[kill](x)); return x; };

    async function load(buffer) {
      trash.forEach((f) => f()); trash = []; solid = []; glass = []; lines = [];
      const size = new DataView(buffer).getUint32(0, true);
      const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, size)));
      const body = 4 + size;
      const geometry = new Uint8Array(buffer, body, head.textures.length ? head.textures[0].start : buffer.byteLength - body);
      const data = own(gl.createBuffer(), 'deleteBuffer'); gl.bindBuffer(gl.ARRAY_BUFFER, data); gl.bufferData(gl.ARRAY_BUFFER, geometry, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      const order = own(gl.createBuffer(), 'deleteBuffer'); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, geometry, gl.STATIC_DRAW);
      const vao = (positions, uvs, place) => {
        const v = own(gl.createVertexArray(), 'deleteVertexArray'); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, data);
        gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, positions);
        if (uvs >= 0) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, uvs); }
        for (let i = 0; i < 4; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 64, place.start + i * 16); gl.vertexAttribDivisor(2 + i, 1); }
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, order); gl.bindVertexArray(null); return v;
      };
      const textures = await Promise.all(head.textures.map(async (t) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(buffer, body + t.start, t.size)], { type: t.type })).catch(() => null);
        if (!image) return null;
        const x = own(gl.createTexture(), 'deleteTexture'); gl.bindTexture(gl.TEXTURE_2D, x);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); image.close(); return x;
      }));
      const materials = head.materials.map((m) => ({ color: m.color, texture: m.texture >= 0 ? textures[m.texture] : null }));
      head.meshes.forEach((mesh) => mesh.places.forEach((place) => {
        mesh.parts.forEach((p) => {
          const m = materials[p.material] || { color: [1, 1, 1, 1] };
          (m.color[3] < 0.99 ? glass : solid).push({ in: place.in, kind: KIND.indexOf(m.color[3] < 0.99 ? 'glass' : place.kind), vao: vao(p.positions, p.uvs, place), start: p.indices, count: p.count, n: place.count, flip: place.flip, color: m.color, texture: p.uvs >= 0 ? m.texture : null });
        });
        if (mesh.lineVertices) lines.push({ in: place.in, vao: vao(mesh.lines, -1, place), count: mesh.lineVertices, n: place.count });
      }));
      box = head.bounds; tags = head.tags; doors = head.doors; past = []; cam = null; locked = false; mode = 'turn';
      // 파일에 카메라가 없으면 전체를 보여 주고, 저장된 시점이라고 부르지 않는다.
      go(head.camera ? { ...head.camera, name: '마지막 저장 화면' } : { ...overall(), name: '' }, 0);
      return { saved: head.camera, pages: head.pages, tags: head.tags, info: head.info, textures: textures.length, unreadable: textures.filter((t) => !t).length };
    }

    // 저장된 카메라가 없으면 전체가 보이는 비스듬한 시점에서 시작한다.
    function overall() {
      const c = box.min.map((v, i) => (v + box.max[i]) / 2); const r = Math.hypot(...box.min.map((v, i) => box.max[i] - v)) / 2 || 1;
      return { eye: add(c, unit([0.6, 0.55, 1]), r * 2), target: c, up: UP, fov: 35 };
    }
    function shape(c, state) {
      const d = c.target.map((v, i) => v - c.eye[i]);
      return { state, name: c.name, on: c.on || [], eye: [...c.eye], dir: unit(d), up: unit(c.up), fov: c.fov || 35, parallel: Boolean(c.parallel), height: c.height, reach: Math.max(0.5, Math.hypot(...d)), standing: false };
    }
    function set(next) { if (locked) return; if (cam) keep(); cam = next; redraw(); api.onchange(); }
    const go = (c, state) => set(shape(c, state));
    // 보는 방향은 그대로 두고 모델 전체가 들어오는 거리로 옮긴다.
    function fit() {
      if (locked) return;
      keep();
      const aspect = canvas.width / canvas.height; const { right, up, half } = frame(aspect);
      const c = box.min.map((v, i) => (v + box.max[i]) / 2);
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [0, 1, 2].map((k) => (i >> k & 1 ? box.max : box.min)[k] - c[k]));
      if (cam.parallel) cam.height = 2.1 * Math.max(...corners.map((p) => Math.max(Math.abs(dot(p, up)), Math.abs(dot(p, right)) / aspect)));
      const back = Math.max(...corners.map((p) => Math.max(Math.abs(dot(p, up)) / half, Math.abs(dot(p, right)) / (half * aspect)) - dot(p, cam.dir))) * (cam.parallel ? 1 : 1.04);
      cam.eye = add(c, cam.dir, -back); cam.reach = back; cam.standing = false; moved();
    }

    function frame(aspect) {
      // 저장된 기울기는 그대로 보여 주고, 직접 돌리기 시작하면 수직을 세운다.
      const right = unit(cross(cam.dir, cam.up)); const up = cross(right, cam.dir);
      const far = 10 + 2 * Math.max(...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => Math.hypot(...[0, 1, 2].map((k) => (i >> k & 1 ? box.max : box.min)[k] - cam.eye[k]))));
      const near = cam.parallel ? -far : Math.max(0.04, far / 20000);
      const e = cam.eye; const f = cam.dir;
      const view = [right[0], up[0], -f[0], 0, right[1], up[1], -f[1], 0, right[2], up[2], -f[2], 0, -dot(right, e), -dot(up, e), dot(f, e), 1];
      const half = cam.parallel ? cam.height / 2 : Math.tan(cam.fov * Math.PI / 360);
      const proj = cam.parallel
        ? [1 / (half * aspect), 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]
        : [1 / (half * aspect), 0, 0, 0, 0, 1 / half, 0, 0, 0, 0, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0];
      return { right, up, near, far, half, vp: mul(proj, view) };
    }

    function draw(vp, pick, measuring) {
      gl.clearColor(...(measuring ? [0, 0, 0, 0] : pick ? [1, 1, 1, 1] : [0.93, 0.945, 0.955, 1])); gl.depthMask(true);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(program); gl.uniformMatrix4fv(at.vp, false, vp); gl.uniform3fv(at.eye, cam.eye); gl.uniform1i(at.tex, 0); gl.activeTexture(gl.TEXTURE0);
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1, 1); gl.disable(gl.BLEND);
      const shown = (d) => { const need = d.in[cam.state]; return need && need.every((t) => cam.on.includes(t)); };
      const faces = (list) => list.filter(shown).forEach((d) => {
        gl.frontFace(d.flip ? gl.CW : gl.CCW); gl.uniform4fv(at.color, d.color); gl.uniform1i(at.mode, (d.texture ? 1 : 0) | (measuring ? 8 | d.kind << 4 : pick ? 4 : 0));
        if (d.texture) gl.bindTexture(gl.TEXTURE_2D, d.texture);
        gl.bindVertexArray(d.vao); gl.drawElementsInstanced(gl.TRIANGLES, d.count, gl.UNSIGNED_INT, d.start, d.n);
      });
      faces(solid);
      if (measuring) faces(glass);
      else if (!pick) {
        gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.uniform4f(at.color, 0.08, 0.09, 0.11, 0.8); gl.uniform1i(at.mode, 2);
        lines.filter(shown).forEach((d) => { gl.bindVertexArray(d.vao); gl.drawArraysInstanced(gl.LINES, 0, d.count, d.n); });
        gl.depthMask(false); faces(glass); gl.depthMask(true);
      }
      gl.bindVertexArray(null);
    }
    function paint() { gl.viewport(0, 0, canvas.width, canvas.height); draw(frame(canvas.width / canvas.height).vp); }

    // 화면의 한 점 아래에 있는 실제 위치. 빈 곳이면 null.
    function pick(x, y) {
      const f = frame(canvas.clientWidth / canvas.clientHeight); const W = canvas.clientWidth; const H = canvas.clientHeight;
      const nx = (x / W) * 2 - 1; const ny = 1 - (y / H) * 2;
      gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget); gl.viewport(0, 0, 1, 1);
      draw(mul([W, 0, 0, 0, 0, H, 0, 0, 0, 0, 1, 0, -nx * W, -ny * H, 0, 1], f.vp), true);
      const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const depth = (px[0] + (px[1] + px[2] / 255) / 255) / 255;
      const side = add(f.right.map((v) => v * nx * f.half * W / H), f.up, ny * f.half);
      const ray = cam.parallel ? cam.dir : add(cam.dir, side);
      const from = cam.parallel ? add(cam.eye, side) : cam.eye;
      if (depth > 0.99999) return { hit: null, ray: unit(ray) };
      const z = cam.parallel ? f.near + depth * (f.far - f.near) : (f.near * f.far) / (f.far - depth * (f.far - f.near));
      return { hit: add(from, ray, z), ray: unit(ray) };
    }

    // c에서 본 화면을 작게 그려 화소마다 [거리, 높이, 법선의 위아래, 요소 번호]를 얻는다.
    function sample(vp, w, h) {
      if (meter.w !== w || meter.h !== h) {
        meter.w = w; meter.h = h; gl.bindFramebuffer(gl.FRAMEBUFFER, meter.fb);
        [[meter.color, gl.RGBA32F, gl.COLOR_ATTACHMENT0], [meter.depth, gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].forEach(([r, format, slot]) => { gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorage(gl.RENDERBUFFER, format, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, slot, gl.RENDERBUFFER, r); });
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, meter.fb); gl.viewport(0, 0, w, h); draw(vp, false, true);
      const out = new Float32Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.FLOAT, out); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return out;
    }
    const as = (c, f) => { const real = cam; cam = c; try { return f(); } finally { cam = real; } };

    // 저층 바닥에서 서 있을 수 있는 자리를 찾는다. 바닥 위 2m에서 자르고 내려다본 높이 그림을 쓴다.
    // shortcut: 가장 낮은 층만 본다. 여러 층 모델은 위층에 직접 선 뒤 그 층 높이를 넘기도록 바꾼다.
    function standable(c) {
      const step = Math.max(0.4, Math.max(box.max[0] - box.min[0], box.max[2] - box.min[2]) / 160);
      const w = Math.ceil((box.max[0] - box.min[0]) / step); const h = Math.ceil((box.max[2] - box.min[2]) / step);
      const top = box.min[1] + 2; const deep = 2.2;
      const sx = 2 / (w * step); const sz = 2 / (h * step);
      // 위에서 본 직교 투영. x는 오른쪽, z는 아래쪽.
      const vp = new Float32Array([sx, 0, 0, 0, 0, 0, -2 / deep, 0, 0, -sz, 0, 0, -1 - box.min[0] * sx, 1 + box.min[2] * sz, -1 + 2 * top / deep, 1]);
      const s = as({ ...c, eye: [0, 1000, 0] }, () => sample(vp, w, h));
      const high = (x, y) => (x < 0 || y < 0 || x >= w || y >= h || !s[(y * w + x) * 4] ? NaN : s[(y * w + x) * 4 + 1]);
      const count = new Map(); for (let i = 0; i < w * h; i++) if (s[i * 4]) { const k = Math.round(s[i * 4 + 1] * 20); count.set(k, (count.get(k) || 0) + 1); }
      const floor = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] / 20;
      const spots = []; const gap = Math.max(1, Math.round(1.6 / step)); const r = Math.ceil(0.45 / step);
      for (let y = 0; y < h; y += gap) for (let x = 0; x < w; x += gap) {
        let free = true;
        for (let j = -r; j <= r && free; j++) for (let i = -r; i <= r && free; i++) free = Math.abs(high(x + i, y + j) - floor) < 0.12;
        if (free) spots.push([box.min[0] + (x + 0.5) * step, floor, box.max[2] - (y + 0.5) * step]);
      }
      return { floor, spots };
    }

    // 눈에서 바로 아래 바닥까지의 높이
    const above = (c) => as({ ...c, dir: [0, -1, 0], up: [0, 0, 1], fov: 4, parallel: false }, () => sample(frame(1).vp, 3, 3))[4 * 4];

    // 화면 속 천장, 바닥, 기둥, 창이 얼마나 어디에 보이는지 모델에서 잰다. 추측이 아니라 그린 값이다.
    function measure(c = cam, w = 160) {
      if (!canMeasure || c.parallel) return null;
      const aspect = canvas.clientWidth / canvas.clientHeight || 16 / 9; const h = Math.round(w / aspect);
      const s = as(c, () => sample(frame(aspect).vp, w, h)); const n = w * h;
      const eye = c.eye[1]; const at = (i) => ({ far: s[i * 4], y: s[i * 4 + 1], up: s[i * 4 + 2], kind: KIND[Math.round(s[i * 4 + 3])] });
      const levels = new Map(); const sum = { ceiling: 0, floor: 0, column: 0, light: 0, glass: 0, empty: 0, near: 0, front: 0, rear: 0, seat: 0, shelf: 0, topOpen: 0 };
      const side = { left: 0, center: 0, right: 0 }; const isCeiling = new Uint8Array(n); const depths = [];
      for (let i = 0; i < n; i++) {
        const p = at(i); const x = i % w; const row = Math.floor(i / w) / h; // 0이 화면 아래
        if (!p.far) { sum.empty++; if (row > 0.97) sum.topOpen++; continue; }
        depths.push(p.far); if (p.far < 0.9) sum.near++;
        if (p.kind === 'light') sum.light++;
        else if (p.kind === 'glass') { sum.glass++; side[x < w / 3 ? 'left' : x < w * 2 / 3 ? 'center' : 'right']++; } else if (p.kind === 'column') sum.column++;
        // 선반 밑면을 천장으로 세지 않도록 눈보다 충분히 높고 아래를 향한 면만 본다.
        else if (p.up < -0.7 && p.y > eye + 0.7) { sum.ceiling++; isCeiling[i] = 1; const k = Math.round(p.y * 5); levels.set(k, (levels.get(k) || 0) + 1); } else if (p.up > 0.9 && p.y < eye - 1) { sum.floor++; }
        if (p.kind === 'seat' && p.far < 8) sum.seat++;
        if (p.kind === 'shelf') sum.shelf++;
        if (['', 'seat', 'shelf'].includes(p.kind) && p.y < eye && p.y > eye - 1.45) { if (row < 0.45 && p.far < 6) sum.front++; if (p.far > 9) sum.rear++; }
      }
      // 높이가 25cm 넘게 다르고 화면의 2% 이상을 차지하는 천장 면들
      const planes = []; [...levels].sort((a, b) => a[0] - b[0]).forEach(([k, v]) => { const last = planes.at(-1); if (last && k - last.k <= 1) { last.k = k; last.n += v; } else planes.push({ k, n: v }); });
      const heights = planes.filter((p) => p.n / n > 0.02).map((p) => p.k / 5);
      // 낮은 천장 끝에서 위로 이어지는 벽. 높은 쪽 천장이 화면 밖이어도 높이가 떨어지는 자리다.
      let step = 0; let contact = 0; let drop = 0; let face = 0; const low = heights[0];
      for (let i = 0; i < n; i++) {
        const p = at(i); if (!p.far) continue;
        if (heights.length > 1 && Math.abs(p.up) < 0.3 && p.kind !== 'glass' && p.kind !== 'light' && p.y > heights[0] + 0.1 && p.y < heights.at(-1) - 0.1) step++;
        if (p.kind === 'column' && i + w < n && isCeiling[i + w]) contact++;
        if (['', 'ceiling'].includes(p.kind) && Math.abs(p.up) < 0.3 && p.y > low + 0.02) { if (p.y > low + 0.3) face++; if (i >= w && isCeiling[i - w]) drop++; }
      }
      depths.sort((a, b) => a - b);
      const share = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / n])); share.topOpen = sum.topOpen / (w * Math.max(1, Math.round(h * 0.03)));
      const strong = Object.entries(side).sort((a, b) => b[1] - a[1])[0];
      return {
        ...share, planes: heights.length, step: (heights.length > 1 && step / n > 0.005) || (drop > w * 0.12 && face / n > 0.02), contact: contact > 0, deep: depths[Math.floor(depths.length * 0.9)] || 0,
        glassSide: sum.glass && strong[1] / sum.glass > 0.6 ? strong[0] : '', pitch: Math.asin(c.dir[1]) * 180 / Math.PI, high: above(c),
      };
    }

    // 천장과 깊이가 함께 읽히는 정도. 바닥 위주, 코앞을 막은 물체, 빈 하늘은 깎는다.
    const worth = (m) => Math.min(m.ceiling, 0.3) * 4 + (m.step ? 0.9 : 0) + Math.min(m.seat, 0.14) * 9 + (m.contact ? 0.25 : 0) + Math.min(m.glass, 0.12) * 3 + Math.min(m.front, 0.16) * 4 + Math.min(m.rear, 0.08) * 5
      + Math.min(m.deep, 24) / 40 - Math.max(0, m.ceiling - 0.4) * 3 - Math.max(0, m.floor - 0.35) * 2 - m.near * 5 - m.empty * 2;
    const ceilingTags = () => tags.map((t, i) => [t, i]).filter(([t]) => /천장|천정|ceiling/i.test(t)).map(([, i]) => i);

    // 저장된 시점과, 서 있을 수 있는 자리에서 본 시점을 모두 재서 천장이 잘 보이는 것만 돌려준다. 시점을 옮기지는 않는다.
    function suggest(saved) {
      if (!canMeasure) return [];
      const on = [...new Set([...cam.on, ...ceilingTags()])];
      const base = { ...cam, on, parallel: false, up: UP };
      const { floor, spots } = standable(base);
      const look = (eye, yaw) => ({ ...base, eye, dir: unit([Math.sin(yaw), 0.03, Math.cos(yaw)]), fov: 58, reach: 4, standing: true, name: '' });
      const rough = [];
      spots.forEach((p) => { for (let k = 0; k < 12; k++) { const c = look([p[0], floor + 1.5, p[2]], k * Math.PI / 6); const m = measure(c, 48); if (m.ceiling > 0.1 && m.near < 0.02) rough.push({ c, m, score: worth(m) + entry(c) }); } });
      const found = [];
      rough.sort((a, b) => b.score - a.score).slice(0, 60).forEach((x) => {
        if (found.length < 3 && !found.some((y) => Math.hypot(...x.c.eye.map((v, i) => v - y.c.eye[i])) < 5 && dot(x.c.dir, y.c.dir) > 0.6)) found.push({ ...x, m: measure(x.c), from: 'found', door: entry(x.c) > 0 });
      });
      // 장면은 저장된 그대로 잰다. 천장이 이미 보이는 장면만 후보가 된다.
      const scenes = saved.map(({ c, state }) => ({ c: { ...shape(c, state) }, from: 'saved', name: c.name })).map((x) => ({ ...x, m: measure(x.c) })).filter((x) => x.m && x.m.ceiling > 0.12 && x.m.floor < 0.4).sort((a, b) => worth(b.m) - worth(a.m));
      return [...scenes, ...found].slice(0, 4).map((x) => ({ ...x, image: picture(x.c) }));
    }
    // 출입문 가까이에서 안쪽을 보는 자리에 점수를 더한다.
    function entry(c) {
      const near = doors.map((d) => [d[0] - c.eye[0], 0, d[2] - c.eye[2]]).filter((v) => Math.hypot(...v) < 7);
      return near.length && near.every((v) => dot(unit(v), c.dir) < 0.2) ? 0.5 : 0;
    }
    // 후보를 실제 모델로 작게 그린 그림
    function picture(c) {
      const { width, height } = canvas; canvas.width = 480; canvas.height = Math.round(480 * height / width);
      as(c, paint); const url = canvas.toDataURL('image/jpeg', 0.85); canvas.width = width; canvas.height = height; paint(); return url;
    }

    let queued = 0;
    function redraw() { if (!queued) queued = requestAnimationFrame(() => { queued = 0; resize(); if (cam && canvas.width) paint(); }); }
    function resize() {
      const k = Math.min(2, devicePixelRatio || 1); const w = Math.round(canvas.clientWidth * k); const h = Math.round(canvas.clientHeight * k);
      if (w && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    }
    new ResizeObserver(redraw).observe(canvas);

    /* ── 조작 ── */
    function rotate(yaw, pitch, pivot) {
      if (Math.abs(cam.dir[1]) < 0.9995) cam.up = UP;
      const right = unit(cross(cam.dir, cam.up));
      const now = Math.asin(Math.max(-1, Math.min(1, cam.dir[1]))); const p = Math.max(-1.55, Math.min(1.55, now + pitch)) - now;
      const spin = (v) => turn(turn(v, right, p), UP, yaw);
      const arm = cam.eye.map((v, i) => v - pivot[i]);
      cam.dir = unit(spin(cam.dir)); cam.eye = add(pivot, spin(arm)); cam.up = UP; moved();
    }
    function slide(x, y, depth) { const { right, up } = frame(1); cam.eye = add(add(cam.eye, right, x * depth), up, y * depth); moved(); }
    function walk(ray, amount) {
      if (cam.parallel) { cam.height *= Math.exp(-amount / cam.reach); moved(); return; }
      cam.eye = add(cam.eye, cam.standing ? unit([ray[0], 0, ray[2]]) : ray, amount); moved();
    }
    let held = null;
    canvas.addEventListener('pointerdown', (e) => {
      if (!cam || locked) return;
      const { hit } = pick(e.offsetX, e.offsetY);
      if (mode === 'stand') { if (hit) stand(hit); mode = 'turn'; api.onchange(); return; }
      const reach = hit ? Math.hypot(...hit.map((v, i) => v - cam.eye[i])) : cam.reach;
      held = { x: e.clientX, y: e.clientY, pan: (mode === 'move') !== (e.button > 0 || e.shiftKey), still: true, reach, pivot: cam.standing ? null : hit || add(cam.eye, cam.dir, cam.reach) };
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!held) return;
      const dx = e.clientX - held.x; const dy = e.clientY - held.y; held.x = e.clientX; held.y = e.clientY;
      if (!dx && !dy) return;
      if (held.still) { held.still = false; keep(); }
      const H = canvas.clientHeight; const turnBy = Math.PI / Math.max(400, canvas.clientWidth); // 화면 폭만큼 끌면 반 바퀴
      if (held.pan) { const k = cam.parallel ? cam.height / H : (2 * Math.tan(cam.fov * Math.PI / 360) * held.reach) / H; slide(-dx * k, dy * k, 1); }
      else if (held.pivot) rotate(-dx * turnBy, -dy * turnBy, held.pivot);
      else rotate(dx * turnBy * 0.6, dy * turnBy * 0.6, cam.eye);
    });
    const release = () => { held = null; };
    canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    let aim = null;
    canvas.addEventListener('wheel', (e) => {
      if (!cam) return;
      e.preventDefault();
      if (locked) return;
      if (!aim || e.timeStamp - aim.time > 250) { keep(); aim = { ...pick(e.offsetX, e.offsetY) }; }
      aim.time = e.timeStamp;
      const reach = aim.hit ? Math.hypot(...aim.hit.map((v, i) => v - cam.eye[i])) : cam.reach;
      // 마우스 휠 한 칸(약 100)과 트랙패드의 잘게 나뉜 값이 같은 거리를 가게 한다. 벌려서 확대하면 ctrlKey와 작은 값이 온다.
      const d = Math.max(-150, Math.min(150, e.deltaY * (e.deltaMode === 1 ? 33 : 1) * (e.ctrlKey ? 6 : 1)));
      walk(aim.ray, cam.standing ? -d * 0.004 : Math.max(0.5, reach) * (1 - Math.exp(d * 0.0014)));
    }, { passive: false });
    canvas.addEventListener('dblclick', (e) => { if (!cam || locked) return; const { hit } = pick(e.offsetX, e.offsetY); if (hit) stand(hit); });
    function stand(p) {
      keep();
      const flat = unit([cam.dir[0] || 1e-6, 0, cam.dir[2]]);
      cam = { ...cam, eye: [p[0], p[1] + EYE, p[2]], dir: flat, up: UP, fov: Math.max(55, cam.fov), parallel: false, reach: 4, standing: true }; moved();
    }
    canvas.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && ['z', 'ㅋ'].includes(e.key.toLowerCase())) { e.preventDefault(); back(); return; }
      if (!cam || locked || e.metaKey || e.ctrlKey) return;
      const pivot = cam.standing ? cam.eye : add(cam.eye, cam.dir, cam.reach);
      const look = { ArrowLeft: [0.08, 0], ArrowRight: [-0.08, 0], ArrowUp: [0, 0.06], ArrowDown: [0, -0.06] }[e.key];
      const { right } = frame(1);
      const go2 = { w: [cam.dir, 1], s: [cam.dir, -1], a: [right, -1], d: [right, 1], ㅈ: [cam.dir, 1], ㄴ: [cam.dir, -1], ㅁ: [right, -1], ㅇ: [right, 1] }[e.key.toLowerCase()];
      if ((look || go2) && !e.repeat) keep();
      if (look) rotate(...look, pivot); else if (go2) walk(go2[0], go2[1] * (cam.standing ? 0.4 : Math.max(0.2, cam.reach * 0.08))); else return;
      e.preventDefault();
    });

    function back() { if (!locked && past.length) { cam = past.pop(); redraw(); api.onchange(); } }
    // 화면 가운데를 향해 다가가거나 물러난다.
    function zoom(sign) {
      if (locked) return;
      keep(); const { hit, ray } = pick(canvas.clientWidth / 2, canvas.clientHeight / 2);
      const reach = hit ? Math.hypot(...hit.map((v, i) => v - cam.eye[i])) : cam.reach;
      walk(ray, sign * (cam.standing ? 0.6 : Math.max(0.2, reach * 0.18)));
    }

    // Object.assign은 getter를 그 순간의 값으로 굳히므로 쓰지 않는다.
    return Object.defineProperties(api, Object.getOwnPropertyDescriptors({
      load, go, fit, back, zoom, redraw, measure, suggest,
      take: (c) => set({ ...c }),
      // 숨긴 태그를 이 화면에서만 켜고 끈다. 파일은 그대로다.
      toggleTag: (i) => set({ ...cam, name: '', on: cam.on.includes(i) ? cam.on.filter((t) => t !== i) : [...cam.on, i] }),
      level: () => set({ ...cam, name: '', dir: unit([cam.dir[0] || 1e-6, 0, cam.dir[2]]), up: UP }),
      get camera() { return cam && { ...cam }; },
      get canUndo() { return past.length > 0; },
      get locked() { return locked; }, set locked(v) { locked = v; held = null; if (v) mode = 'turn'; api.onchange(); },
      get mode() { return mode; }, set mode(v) { mode = v; api.onchange(); },
      // 지붕 없는 모델을 위에서 내려다보는지는 추측하지 않고 카메라 값으로 안다.
      get above() { return cam.eye[1] > box.max[1] && cam.dir[1] < -0.3; },
      // 화면과 같은 구도를 긴 변 1920px로 다시 그려 PNG로 낸다.
      capture() {
        const { width, height } = canvas; const k = 1920 / Math.max(width, height);
        canvas.width = Math.round(width * k); canvas.height = Math.round(height * k); paint();
        return new Promise((done) => { canvas.toBlob((b) => { canvas.width = width; canvas.height = height; redraw(); done(b); }, 'image/png'); });
      },
    }));
  }
  globalThis.Viewer = { create };
})();
