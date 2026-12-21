// 원본과 결과를 견줘 의심되는 곳과 그 근거를 낸다. 합격을 정하지 않는다. 픽셀 값의 차이는 근거로 쓰지 않는다.
// 근거 셋: 색 규칙에서 벗어남(odd), 긴 직선이 끊김(lines), 매끈한 면에 점이 생김(dots)
(function (root) {
  'use strict';
  const Detect = root.Detect || require('../step04/detect.js'); const { lab } = root.Measure || require('../step02/measure.js');
  const Check = root.Check || require('../simple/check.js'); const region = root.pickRegion || require('../simple/region.js');
  const BLOCK = 50; const RARE = 0.05; const FEW = 100;

  // 재질이 그대로면 원본의 한 색은 결과의 다른 곳에서도 비슷한 색으로 바뀐다. 드문 색으로 바뀐 화소는 1, 흔하면 0, 다른 곳에 견줄 색이 없으면 -1.
  // 자기 둘레(150px)는 빼고 배운다. 넣으면 넓게 바뀐 곳이 스스로를 정상이라고 가르친다.
  function odd(A, B) {
    const { w, h } = A; const N = w * h; const key = new Int32Array(N); const val = new Int32Array(N); const bw = Math.ceil(w / BLOCK); const bh = Math.ceil(h / BLOCK);
    const hist = Array.from({ length: bw * bh }, () => new Map()); const all = new Map(); const add = (m, k, v, n) => { let t = m.get(k); if (!t) m.set(k, t = new Map([['n', 0]])); t.set(v, (t.get(v) || 0) + n); t.set('n', t.get('n') + n); };
    const block = (i) => Math.floor(Math.floor(i / w) / BLOCK) * bw + Math.floor(i % w / BLOCK);
    for (let i = 0; i < N; i++) {
      const s = lab(A.rgb[i * 3], A.rgb[i * 3 + 1], A.rgb[i * 3 + 2]); const t = lab(B.rgb[i * 3], B.rgb[i * 3 + 1], B.rgb[i * 3 + 2]);
      key[i] = Math.round(s[0] / 12) * 400 + (Math.round(s[1] / 14) + 10) * 20 + Math.round(s[2] / 14) + 10; val[i] = Math.round(t[0] / 8) * 400 + (Math.round(t[1] / 10) + 10) * 20 + Math.round(t[2] / 10) + 10;
      add(hist[block(i)], key[i], val[i], 1); add(all, key[i], val[i], 1);
    }
    const out = new Int8Array(N); const memo = hist.map(() => new Map());
    for (let i = 0; i < N; i++) {
      const b = block(i); const id = key[i] * 1e5 + val[i]; let v = memo[b].get(id);
      if (v === undefined) {
        const near = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const c = b % bw + dx; const r = Math.floor(b / bw) + dy; if (c >= 0 && c < bw && r >= 0 && r < bh) { const m = hist[r * bw + c].get(key[i]); if (m) near.push(m); } }
        const far = all.get(key[i]); const n = far.get('n') - near.reduce((s, m) => s + m.get('n'), 0); let got = 0;
        for (const dl of [-400, 0, 400]) for (const da of [-20, 0, 20]) for (const db of [-1, 0, 1]) { const u = val[i] + dl + da + db; got += (far.get(u) || 0) - near.reduce((s, m) => s + (m.get(u) || 0), 0); }
        v = n < FEW ? -1 : got / n < RARE ? 1 : 0; memo[b].set(id, v);
      }
      out[i] = v;
    }
    return out;
  }

  const gray = ({ rgb }) => { const g = new Float32Array(rgb.length / 3); for (let i = 0; i < g.length; i++) g[i] = 0.299 * rgb[i * 3] + 0.587 * rgb[i * 3 + 1] + 0.114 * rgb[i * 3 + 2]; return g; };
  // 원본의 긴 직선마다, 결과의 같은 자리에 약한 경계라도 이어지는지 본다. 선을 따라 평균을 내면 잡티는 사라지고 약한 경계는 남는다.
  function lines(A, B, least = 60) {
    const { w, h } = A; const { m } = Detect.slopes(A); const g = gray(B); const T = 180; const cos = []; const sin = []; for (let t = 0; t < T; t++) { cos.push(Math.cos(t * Math.PI / T)); sin.push(Math.sin(t * Math.PI / T)); }
    const R = Math.ceil(Math.hypot(w, h)); const left = new Uint8Array(w * h); const vote = new Int32Array(T * 2 * R); const put = (i, n) => { const x = i % w; const y = (i / w) | 0; for (let t = 0; t < T; t++) vote[t * 2 * R + Math.round(x * cos[t] + y * sin[t]) + R] += n; };
    for (let y = 4; y < h - 4; y++) for (let x = 4; x < w - 4; x++) if (m[y * w + x] > 18) { left[y * w + x] = 1; put(y * w + x, 1); }
    const at = (x, y) => g[Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))]; const out = [];
    for (let k = 0; k < 120; k++) {
      let best = 0; let id = 0; for (let i = 0; i < vote.length; i++) if (vote[i] > best) { best = vote[i]; id = i; } if (best < least) break;
      const t = Math.floor(id / (2 * R)); const r = id % (2 * R) - R; const c = cos[t]; const s = sin[t]; const runs = []; let run = null; let gap = 0;
      for (let d = -R; d <= R; d++) { // 직선을 따라가며 이어진 구간을 찾는다
        const x = r * c - d * s; const y = r * s + d * c; let on = false; for (let e = -2; e <= 2; e++) { const u = Math.round(x + e * c); const v = Math.round(y + e * s); if (u >= 0 && v >= 0 && u < w && v < h && left[v * w + u]) { on = true; left[v * w + u] = 0; put(v * w + u, -1); } }
        if (on) { run ||= [d, d]; run[1] = d; gap = 0; } else if (run && ++gap > 4) { runs.push(run); run = null; }
      }
      if (run) runs.push(run);
      for (const [a, b] of runs) {
        if (b - a < least) continue; const miss = [];
        for (let d = a; d <= b; d += 4) { let top = 0; for (let e = -4; e <= 4; e++) { let n = 0; for (let q = -8; q <= 8; q += 2) { const x = (r + e) * c - (d + q) * s; const y = (r + e) * s + (d + q) * c; n += at(x + 2 * c, y + 2 * s) - at(x - 2 * c, y - 2 * s); } top = Math.max(top, Math.abs(n) / 9); } miss.push(top); }
        const p = (d) => [(r * c - d * s) / w, (r * s + d * c) / h]; out.push({ from: p(a), to: p(b), length: b - a, seen: miss });
      }
    }
    return out;
  }

  // 위쪽의 매끈한 면에 원본에 없던 밝거나 어두운 점이 생겼는지 본다. 바닥은 햇빛 무늬와 구별되지 않아 보지 않는다.
  function dots(source, result, surfaces = region.surfaces(source)) {
    const w = source.width; const h = source.height; const a = Check.gray(source); const b = Check.gray(result); const out = [];
    for (const s of surfaces) {
      const px = Check.core(s.on, w); if (px.length < 30 || s.light < 90 || px.reduce((n, i) => n + i / w, 0) / px.length / h > 0.4) continue;
      const set = new Set(px); const r = 7; const mark = (g) => new Set(px.filter((i) => { const ring = [i - r, i + r, i - r * w, i + r * w].filter((j) => set.has(j)).map((j) => g[j]); return ring.length > 1 && (g[i] - Math.max(...ring) > 14 || Math.min(...ring) - g[i] > 14); }));
      const old = mark(a); const now = mark(b); const found = [];
      for (const i of now) { now.delete(i); const go = [i]; const all = []; while (go.length) { const j = go.pop(); all.push(j); for (const d of [1, -1, w, -w, w + 1, w - 1, 1 - w, -1 - w]) if (now.delete(j + d)) go.push(j + d); } if (all.length > 2 && !all.some((j) => old.has(j))) found.push(all); }
      if (found.length) out.push({ n: found.length, on: found.flat() });
    }
    return out;
  }

  const LEVELS = { high: '높음', mid: '보통', low: '낮음' };
  const SAY = { camera: '구도나 크기가 원본과 어긋난 것 같아요', line: '원본의 긴 구조선이 이어지지 않아요', dots: '비어 있던 면에 조명 같은 점이 생긴 것 같아요', lost: '물건이나 구조가 사라졌거나 옮겨진 것 같아요', born: '원본에 없던 것이 생긴 것 같아요', color: '색이나 재질이 달라진 것 같아요', light: '밝기가 달라요' };
  const FIX = { line: ['shape'], dots: ['added'], lost: ['missing'], born: ['added'], color: ['color'], light: [], camera: ['shape'] };
  const boxOf = (pts) => { let [a, b, c, d] = [1, 1, 0, 0]; for (const [x, y] of pts) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c - a, d - b]; };
  const grow = ([x, y, w, h], m) => { const a = Math.max(0, x - m); const b = Math.max(0, y - m); return [a, b, Math.min(1, x + w + m) - a, Math.min(1, y + h + m) - b]; };

  // 두 이미지는 같은 크기의 픽셀이다. 나온 항목은 모두 후보이며 level은 시험에서 맞은 비율로 나눈 세 단계다.
  function judge(source, result) {
    const shift = Detect.align(source, result); const map = Detect.compare(source, result, shift); const { w, h, cols, rows, cell } = map;
    const A = Detect.resize(source, w, h); const B = Detect.resize(result, w, h, shift); const rare = odd(A, B); const share = new Float32Array(cols * rows); const blind = new Float32Array(cols * rows);
    for (let c = 0; c < cols * rows; c++) { let n = 0; let o = 0; let u = 0; const x0 = c % cols * cell; const y0 = Math.floor(c / cols) * cell; for (let y = y0; y < Math.min(h, y0 + cell); y++) for (let x = x0; x < Math.min(w, x0 + cell); x++) { n++; const v = rare[y * w + x]; if (v === 1) o++; else if (v < 0) u++; } share[c] = o / n; blind[c] = u / n; }
    const items = []; const cellAt = ([x, y]) => Math.min(rows - 1, Math.floor(y * h / cell)) * cols + Math.min(cols - 1, Math.floor(x * w / cell));
    if (Math.abs(shift.x) > 1 || Math.abs(shift.y) > 1 || Math.abs(shift.scale) > 2.5) items.push({ kind: 'camera', level: 'mid', box: [0, 0, 1, 1], cells: [], why: `원본에 맞추려면 크기 ${shift.scale.toFixed(0)}%, 위치 ${Math.hypot(shift.x, shift.y).toFixed(1)}%를 움직여야 합니다.` });
    const cut = lines(A, B).map((l) => ({ ...l, gone: l.seen.map((v, i) => (v < 2 ? i : -1)).filter((i) => i >= 0) })).filter((l) => l.gone.length >= 10);
    const pts = cut.map((l) => l.gone.map((i) => { const k = Math.min(1, i * 4 / l.length); return [l.from[0] + (l.to[0] - l.from[0]) * k, l.from[1] + (l.to[1] - l.from[1]) * k]; }));
    while (pts.length) { const one = pts.shift(); for (let i = 0; i < pts.length; i++) if (Math.abs(boxOf(pts[i])[1] - boxOf(one)[1]) < 0.15 && pts[i].some(([x, y]) => one.some(([u, v]) => Math.hypot(x - u, y - v) < 0.08))) { one.push(...pts.splice(i, 1)[0]); i = -1; } items.push({ kind: 'line', level: 'high', box: grow(boxOf(one), 0.012), cells: [...new Set(one.map(cellAt))], why: '원본의 직선을 따라가며 보았을 때 결과에서 경계를 찾지 못했습니다.' }); }
    for (const d of dots(source, result)) { const p = d.on.map((i) => [i % source.width / source.width, Math.floor(i / source.width) / source.height]); items.push({ kind: 'dots', level: d.n > 1 ? 'high' : 'mid', box: grow(boxOf(p), 0.012), cells: [...new Set(p.map(cellAt))], why: `매끈하던 면에서 새로 생긴 점 ${d.n}개를 찾았습니다.` }); }
    // 윤곽과 색의 차이를 붙어 있는 칸끼리 한 곳으로 묶고, 색 규칙에서 벗어난 정도로 나눈다
    const K = Detect.KINDS; const hot = map.cells.map((c, i) => Math.max(K.lost(c), K.born(c), K.tint(c), K.light(c)) > 1 || share[i] > 0.4); const left = new Set(hot.flatMap((v, i) => (v ? [i] : [])));
    for (const s of left) {
      left.delete(s); const go = [s]; const cells = []; while (go.length) { const i = go.pop(); cells.push(i); const c = i % cols; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const j = i + dy * cols + dx; if (c + dx >= 0 && c + dx < cols && left.delete(j)) go.push(j); } }
      if (cells.length < 2) continue;
      const n = (f) => cells.filter((i) => f(map.cells[i], i)).length; const count = { lost: n((c) => K.lost(c) > 1), born: n((c) => K.born(c) > 1), color: n((c, i) => K.tint(c) > 1 || share[i] > 0.4), light: n((c) => K.light(c) > 1) };
      const off = cells.reduce((t, i) => t + share[i], 0) / cells.length; const dark = cells.reduce((t, i) => t + blind[i], 0) / cells.length;
      const kind = count.lost >= cells.length * 0.3 ? 'lost' : count.born >= cells.length * 0.3 ? 'born' : count.color ? 'color' : 'light';
      const some = off >= 0.08 || (kind === 'lost' && off * cells.length >= 1.3); // 사라진 물건은 둘레의 멀쩡한 칸에 묻히므로 양으로도 본다
      // 색과 윤곽은 아무리 강해도 '보통'까지다. 실제 결과에서 가장 강한 22곳 가운데 실제 변화는 5곳뿐이었다
      items.push({ kind, level: dark > 0.5 || some ? 'mid' : 'low', off, dark, cells, box: boxOf(cells.flatMap((i) => [[i % cols * cell / w, Math.floor(i / cols) * cell / h], [Math.min(1, (i % cols + 1) * cell / w), Math.min(1, (Math.floor(i / cols) + 1) * cell / h)]])),
        why: dark > 0.5 ? '이미지 안에 견줄 만한 같은 색이 없어 명암 차이인지 가르지 못했습니다.' : some ? `같은 색이던 다른 곳과 다르게 바뀐 화소가 ${Math.round(off * 100)}%입니다.` : '같은 색이던 다른 곳과 비슷하게 바뀌어, 빛과 그림자 차이일 수 있습니다.' });
    }
    const rank = { high: 0, mid: 1, low: 2 }; items.sort((p, q) => rank[p.level] - rank[q.level] || (q.off || 0) - (p.off || 0));
    return { map, shift, items, share };
  }
  const api = { judge, odd, lines, dots, gray, LEVELS, SAY, FIX };
  root.Judge = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
