// 원본과 결과를 같은 크기로 맞춘 뒤 자리마다 잰다. 점수를 매기지 않고 사람이 볼 곳을 알려 준다.
(function (root) {
  'use strict';
  const BASE = 1600;
  const gray = ({ data, width: w, height: h }) => { const g = new Float32Array(w * h); for (let i = 0; i < g.length; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]; return { g, w, h }; };
  const at = ({ g, w, h }, x, y) => { // 이웃 네 점 사이의 값
    const u = Math.min(w - 1.001, Math.max(0, x)); const v = Math.min(h - 1.001, Math.max(0, y)); const i = Math.floor(u); const j = Math.floor(v); const a = u - i; const b = v - j;
    return (g[j * w + i] * (1 - a) + g[j * w + i + 1] * a) * (1 - b) + (g[(j + 1) * w + i] * (1 - a) + g[(j + 1) * w + i + 1] * a) * b;
  };
  const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : 0; };

  // 선을 따라가며 선과 직각 방향의 밝기 차이가 가장 큰 곳을 찾는다. near 안에 뚜렷한 경계가 있으면 남아 있다고 본다.
  function line(im, [x1, y1, x2, y2], near = 5) {
    const k = im.w / BASE; const len = Math.hypot(x2 - x1, y2 - y1); const n = Math.max(8, Math.round(len / 4)); const nx = -(y2 - y1) / len; const ny = (x2 - x1) / len; const off = [];
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n; const x = x1 + (x2 - x1) * t; const y = y1 + (y2 - y1) * t; let best = 0; let where = null;
      for (let d = -near; d <= near; d++) {
        const diff = Math.abs(at(im, (x + nx * (d + 1.5)) * k, (y + ny * (d + 1.5)) * k) - at(im, (x + nx * (d - 1.5)) * k, (y + ny * (d - 1.5)) * k));
        if (diff > best) { best = diff; where = d; }
      }
      if (best >= 12) off.push(where);
    }
    return { found: off.length / n, shift: median(off) };
  }
  function inside(poly, x, y) { let on = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [a, b] = poly[i]; const [c, d] = poly[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) on = !on; } return on; }
  function pixels({ width: w, height: h }, poly) {
    const k = w / BASE; const xs = poly.map((p) => p[0] * k); const ys = poly.map((p) => p[1] * k); const out = [];
    for (let y = Math.ceil(Math.min(...ys)); y <= Math.min(h - 1, Math.max(...ys)); y++) for (let x = Math.ceil(Math.min(...xs)); x <= Math.min(w - 1, Math.max(...xs)); x++) if (inside(poly, x / k, y / k)) out.push(y * w + x);
    return out;
  }
  // 빈 자리 안에서 둘레보다 뚜렷하게 밝거나 어두운 덩어리를 센다. 넓게 변하는 빛은 세지 않는다.
  function spots(im, g, poly, step = 14) {
    const px = pixels(im, poly); const set = new Set(px); const w = im.width; const r = Math.round(9 * w / BASE); const mark = new Set();
    px.forEach((i) => { const ring = [i - r, i + r, i - r * w, i + r * w].filter((j) => set.has(j)).map((j) => g.g[j]); if (ring.length < 2) return; if (g.g[i] - Math.max(...ring) > step || Math.min(...ring) - g.g[i] > step) mark.add(i); });
    let n = 0; const left = new Set(mark);
    for (const s of mark) { if (!left.delete(s)) continue; let size = 1; const go = [s]; while (go.length) { const i = go.pop(); for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (left.delete(j)) { size++; go.push(j); } } if (size >= 3) n++; }
    return n;
  }
  function lab(r, g, b) {
    const f = (v) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; const [R, G, B] = [f(r), f(g), f(b)];
    const t = (v) => (v > 0.008856 ? Math.cbrt(v) : 7.787 * v + 16 / 116);
    const x = t((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047); const y = t(0.2126 * R + 0.7152 * G + 0.0722 * B); const z = t((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  const tone = (im, poly) => { const px = pixels(im, poly); return lab(...[0, 1, 2].map((c) => median(px.map((i) => im.data[i * 4 + c])))); };

  function compare(source, result, scene) {
    const a = gray(source); const b = gray(result);
    const lines = scene.lines.map(([name, segs]) => {
      const want = segs.map((s) => line(a, s)); const got = segs.map((s) => line(b, s)); const sure = Math.min(...want.map((w) => w.found));
      return { name, source: sure, found: Math.min(...got.map((g) => g.found)), shift: Math.max(...got.map((g, i) => Math.abs(g.shift - want[i].shift))) };
    });
    const empty = scene.empty.map(([name, poly]) => ({ name, source: spots(source, a, poly), found: spots(result, b, poly) }));
    const colours = scene.colours.map(([name, poly]) => { const s = tone(source, poly); const r = tone(result, poly); return { name, light: r[0] - s[0], tint: Math.hypot(r[1] - s[1], r[2] - s[2]), warm: r[2] - s[2] }; });
    return { lines, empty, colours };
  }
  // 기준은 실제 결과 한 쌍과 일부러 고친 이미지로 정했다. shortcut: 라운지 장면 하나로만 맞춘 값, 다른 장면을 넣을 때 다시 시험한다.
  function flags(r) {
    return { lines: r.lines.filter((l) => l.found < 0.6).map((l) => l.name), empty: r.empty.filter((e) => e.found > e.source + 1).map((e) => e.name), colours: r.colours.filter((c) => c.tint > 15).map((c) => c.name) };
  }
  const api = { compare, flags, line, spots, tone, lab };
  root.Measure = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
