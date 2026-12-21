// 원본과 결과를 겹쳐 어디가 달라졌는지 찾는다. 합격을 정하지 않고 사람이 볼 곳만 좁힌다.
// 실사화하면 모든 화소가 바뀌므로 화소 차이는 쓰지 않는다. 사라진 윤곽, 새로 생긴 윤곽, 색조 차이를 칸마다 잰다.
(function (root) {
  'use strict';
  const Edge = root.EdgeCheck || require('../v2/edges.js'); const { lab } = root.Measure || require('../step02/measure.js');
  const CELL = 12; const NEAR = 3; const RIM = 6; // 600 너비에서 한 칸, 허용하는 윤곽의 어긋남, 세지 않는 가장자리
  const STEP = 20; const LIT = 50; // 경계 양쪽의 밝기 차이, 밝기가 크게 다르다고 볼 차이(L*)

  function resize({ data, width: W, height: H }, w, h, { x = 0, y = 0, scale = 0 } = {}) { // 넓이 평균으로 줄인다. x, y, scale은 결과가 밀린 만큼 되돌리는 값(%)
    const out = new Float32Array(w * h * 3); const k = 1 + scale / 100;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const at = (p, n, N, d) => ((p - n / 2) * k + n / 2 + d / 100 * w) / n * N;
      const x0 = Math.max(0, Math.min(W - 1, Math.floor(at(i, w, W, x)))); const x1 = Math.max(x0 + 1, Math.min(W, Math.ceil(at(i + 1, w, W, x))));
      const y0 = Math.max(0, Math.min(H - 1, Math.floor(at(j, h, H, y)))); const y1 = Math.max(y0 + 1, Math.min(H, Math.ceil(at(j + 1, h, H, y))));
      let r = 0; let g = 0; let b = 0; for (let v = y0; v < y1; v++) for (let u = x0; u < x1; u++) { const q = (v * W + u) * 4; r += data[q]; g += data[q + 1]; b += data[q + 2]; }
      const n = (x1 - x0) * (y1 - y0); const o = (j * w + i) * 3; out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
    return { rgb: out, w, h };
  }
  function slopes({ rgb, w, h }) {
    const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2];
    const m = new Float32Array(w * h); const step = new Float32Array(w * h); const at = (x, y) => g[Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x; const u = g[i - w + 1] + 2 * g[i + 1] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - 1] - g[i + w - 1]; const v = g[i + w - 1] + 2 * g[i + w] + g[i + w + 1] - g[i - w - 1] - 2 * g[i - w] - g[i - w + 1]; m[i] = Math.hypot(u, v) / 4;
      if (m[i] > 12) { const a = u / m[i] / 4; const b = v / m[i] / 4; step[i] = Math.abs(at(x + a * 4, y + b * 4) - at(x - a * 4, y - b * 4)); } // 선 양쪽의 밝기 차이. 모델링의 검은 윤곽선은 양쪽이 같다
    }
    return { m, step };
  }
  function spread(m, w, h, r) { // 가까운 곳의 가장 큰 값
    const a = new Float32Array(m.length); const b = new Float32Array(m.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let u = Math.max(0, x - r); u <= Math.min(w - 1, x + r); u++) v = Math.max(v, m[y * w + u]); a[y * w + x] = v; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let v = 0; for (let u = Math.max(0, y - r); u <= Math.min(h - 1, y + r); u++) v = Math.max(v, a[u * w + x]); b[y * w + x] = v; }
    return b;
  }
  const shrink = (im) => { const w = 320; const h = Math.max(8, Math.round(w * im.height / im.width)); const { rgb } = resize(im, w, h); const data = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < w * h; i++) data.set([rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2], 255], i * 4); return { data, width: w, height: h }; };
  // EdgeCheck.drift와 같은 점수를 쓰되 성기게 훑은 뒤 좁혀서 빠르게 찾는다.
  function align(source, result) {
    const a = Edge.edges(shrink(source)); const b = Edge.edges(shrink(result)); const near = Edge.grow(b, 1); const wide = Edge.grow(b, 3); const still = Edge.match(a, near);
    let top = []; for (let k = 0.9; k < 1.101; k += 0.02) for (let x = -12; x <= 12; x += 4) for (let y = -12; y <= 12; y += 4) top.push({ k, x, y, score: Edge.match(a, wide, x, y, k) });
    top = top.sort((p, q) => q.score - p.score).slice(0, 4); let best = { score: still, x: 0, y: 0, k: 1 };
    for (const t of top) for (let k = t.k - 0.01; k < t.k + 0.011; k += 0.01) for (let x = t.x - 3; x <= t.x + 3; x++) for (let y = t.y - 3; y <= t.y + 3; y++) { const score = Edge.match(a, near, x, y, k); if (score > best.score + 1e-9) best = { score, x, y, k }; }
    if (best.score < still + 0.01) best = { score: still, x: 0, y: 0, k: 1 }; // 거의 같은 점수로 한 칸 밀면 멀쩡한 윤곽이 모두 차이로 나온다
    return { x: best.x / a.w * 100, y: best.y / a.w * 100, scale: (best.k - 1) * 100, score: best.score, still };
  }
  function compare(source, result, shift = align(source, result)) {
    const w = 600; const h = Math.max(CELL, Math.round(w * source.height / source.width)); const A = resize(source, w, h); const B = resize(result, w, h, shift);
    const { m: a, step } = slopes(A); const { m: b } = slopes(B); const na = spread(a, w, h, NEAR); const nb = spread(b, w, h, NEAR);
    const cols = Math.ceil(w / CELL); const rows = Math.ceil(h / CELL); const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      let ea = 0; let lost = 0; let eb = 0; let born = 0; let n = 0; const s = [0, 0, 0]; const t = [0, 0, 0];
      for (let y = r * CELL; y < Math.min(h, (r + 1) * CELL); y++) for (let x = c * CELL; x < Math.min(w, (c + 1) * CELL); x++) {
        const i = y * w + x; n++; const rim = x < RIM || y < RIM || x >= w - RIM || y >= h - RIM; for (let q = 0; q < 3; q++) { s[q] += A.rgb[i * 3 + q]; t[q] += B.rgb[i * 3 + q]; }
        if (!rim && a[i] > 18 && step[i] > STEP) { ea++; if (nb[i] < a[i] * 0.3) lost++; }
        if (!rim && b[i] > 18) { eb++; if (na[i] < b[i] * 0.3) born++; }
      }
      const p = lab(...s.map((v) => v / n)); const q = lab(...t.map((v) => v / n));
      cells.push({ ea: ea / n, lost: lost / n, eb: eb / n, born: born / n, tint: Math.hypot(q[1] - p[1], q[2] - p[2]), light: q[0] - p[0] });
    }
    return { cols, rows, cell: CELL, w, h, cells, shift };
  }
  // 칸의 종류. lost 원본의 경계가 사라짐, born 원본에 없던 윤곽이 생김, tint 색조가 다름, light 밝기가 크게 다름
  const KINDS = { lost: (c) => c.lost / 0.06, born: (c) => c.born / 0.12, tint: (c) => c.tint / 15, light: (c) => Math.abs(c.light) / LIT };
  // 붙어 있는 칸을 한 곳으로 묶는다. 상자는 이미지 크기에 대한 비율(0~1)이다.
  function regions(map, kinds = Object.keys(KINDS), least = 2) {
    const out = [];
    for (const kind of kinds) {
      const score = map.cells.map(KINDS[kind]); const left = new Set(score.flatMap((v, i) => (v > 1 ? [i] : [])));
      for (const s of left) {
        left.delete(s); const go = [s]; const cells = [];
        while (go.length) { const i = go.pop(); cells.push(i); const c = i % map.cols; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const j = i + dy * map.cols + dx; if (c + dx >= 0 && c + dx < map.cols && left.delete(j)) go.push(j); } }
        if (cells.length < least) continue;
        const xs = cells.map((i) => i % map.cols); const ys = cells.map((i) => Math.floor(i / map.cols)); const x = Math.min(...xs) * map.cell / map.w; const y = Math.min(...ys) * map.cell / map.h;
        out.push({ kind, cells, score: cells.reduce((n, i) => n + Math.min(4, score[i]), 0), box: [x, y, Math.min(1, (Math.max(...xs) + 1) * map.cell / map.w) - x, Math.min(1, (Math.max(...ys) + 1) * map.cell / map.h) - y] });
      }
    }
    return out.sort((p, q) => q.score - p.score);
  }
  // 상자와 조금이라도 겹치는 칸
  const within = (map, [x, y, w, h]) => map.cells.flatMap((_, i) => { const u = (i % map.cols + 0.5) * map.cell / map.w; const v = (Math.floor(i / map.cols) + 0.5) * map.cell / map.h; const a = map.cell / map.w / 2; const b = map.cell / map.h / 2; return u > x - a && u < x + w + a && v > y - b && v < y + h + b ? [i] : []; });
  // 부분 수정 전후를 견준다. 둘 다 사진이라 더 작은 차이도 센다. outside는 고르지 않은 칸 가운데 달라진 비율이다.
  function moved(before, after, box) {
    const map = compare(before, after); const m = map.cell / map.w; const [x, y, w, h] = box;
    const skip = new Set(within(map, [x - m, y - m, w + 2 * m, h + 2 * m])); // 경계 한 칸은 이어 붙이는 자리로 보고 뺀다
    const cells = map.cells.flatMap((c, i) => (!skip.has(i) && (Math.hypot(c.tint, c.light) > 5 || c.lost > 0.06 || c.born > 0.12) ? [i] : [])); const rest = map.cells.length - skip.size;
    return { map, cells, outside: rest ? cells.length / rest : 0 };
  }
  const api = { compare, align, resize, slopes, regions, within, moved, KINDS };
  root.Detect = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
