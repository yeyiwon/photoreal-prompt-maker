// 원본과 결과의 윤곽선을 겹쳐 구도가 얼마나 밀렸는지 잰다. 점수가 아니라 사람이 볼 곳을 알려 주는 참고값이다.
// 재질 결도 윤곽선으로 잡히므로 물체가 늘었는지, 개수가 맞는지는 알 수 없다.
(function (root) {
  'use strict';
  // img: {data: RGBA, width, height}. 기울기가 큰 쪽부터 share만큼을 윤곽선으로 본다.
  function edges({ data, width: w, height: h }, share = 0.08) {
    const g = new Float32Array(w * h); const m = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const a = g[i - w - 1], b = g[i - w], c = g[i - w + 1], d = g[i - 1], e = g[i + 1], f = g[i + w - 1], k = g[i + w], l = g[i + w + 1];
      m[i] = Math.hypot(c + 2 * e + l - a - 2 * d - f, f + 2 * k + l - a - 2 * b - c);
    }
    const cut = Float32Array.from(m).sort()[Math.floor(m.length * (1 - share))];
    return { w, h, on: Uint8Array.from(m, (v) => (v > cut && v > 24 ? 1 : 0)) };
  }
  function grow({ w, h, on }, r) {
    const out = new Uint8Array(on.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[y * w + x]) {
      for (let v = Math.max(0, y - r); v <= Math.min(h - 1, y + r); v++) out.fill(1, v * w + Math.max(0, x - r), v * w + Math.min(w - 1, x + r) + 1);
    }
    return { w, h, on: out };
  }
  // 원본 윤곽선이 결과 윤곽선 근처에 있는 비율. 무작위로도 겹치는 만큼은 뺀다. 1이면 모두 겹치고 0이면 우연 수준이다.
  function match(from, near, dx = 0, dy = 0, k = 1) {
    const { w, h, on } = from; let all = 0; let hit = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[y * w + x]) {
      const u = Math.round((x - w / 2) * k + w / 2 + dx); const v = Math.round((y - h / 2) * k + h / 2 + dy);
      if (u < 0 || v < 0 || u >= w || v >= h) continue;
      all++; hit += near.on[v * w + u];
    }
    const luck = near.on.reduce((s, v) => s + v, 0) / near.on.length;
    return all && luck < 1 ? (hit / all - luck) / (1 - luck) : 0;
  }
  // 결과가 원본보다 얼마나 옆으로, 위아래로, 크게 밀렸는지 가장 잘 겹치는 값을 찾는다.
  function drift(source, result) {
    const a = edges(source); const near = grow(edges(result), 1); const w = a.w;
    const still = match(a, near); let best = { score: still, x: 0, y: 0, scale: 0 }; // 똑같이 겹치면 움직이지 않은 쪽을 고른다
    for (let k = 0.9; k < 1.101; k += 0.01) for (let dx = -12; dx <= 12; dx += 1) for (let dy = -12; dy <= 12; dy += 1) {
      const score = match(a, near, dx, dy, k);
      if (score > best.score) best = { score, x: dx / w * 100, y: dy / w * 100, scale: (k - 1) * 100 };
    }
    return { ...best, still };
  }
  const api = { edges, grow, match, drift };
  root.EdgeCheck = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
