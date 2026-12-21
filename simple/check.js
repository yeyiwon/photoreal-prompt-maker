// 결과를 원본과 비교해 사람이 먼저 볼 곳을 알려 준다. 합격이나 불합격을 정하지 않는다.
// 두 이미지는 같은 크기로 맞춰 받는다(긴 변 1200). 기준은 라운지 결과 10장에 맞춘 값이다.
(function (root) {
  'use strict';
  const { lab } = root.Measure || require('../step02/measure.js'); const { drift } = root.EdgeCheck || require('../v2/edges.js');
  const gray = ({ data }) => { const g = new Float32Array(data.length / 4); for (let i = 0; i < g.length; i++) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]; return g; };
  // 나뭇잎이나 창틀이 걸치지 않게 면의 가장자리를 깎는다.
  function core(on, w, r = 4) { const out = []; for (let i = 0; i < on.length; i++) { const x = i % w; if (on[i] && x >= r && x < w - r && [r, -r, r * w, -r * w, 2, -2, 2 * w, -2 * w].every((d) => on[i + d] !== 0)) out.push(i); } return out; }
  // 둘레보다 뚜렷하게 밝거나 어두운 덩어리의 수. 넓게 변하는 빛은 세지 않는다.
  function spots(g, px, w, step = 14, r = 7) {
    const set = new Set(px); const mark = new Set(); let n = 0;
    for (const i of px) { const ring = [i - r, i + r, i - r * w, i + r * w].filter((j) => set.has(j)).map((j) => g[j]); if (ring.length > 1 && (g[i] - Math.max(...ring) > step || Math.min(...ring) - g[i] > step)) mark.add(i); }
    for (const s of mark) { mark.delete(s); let size = 1; const go = [s]; while (go.length) { const i = go.pop(); for (const j of [i - 1, i + 1, i - w, i + w, i - w - 1, i - w + 1, i + w - 1, i + w + 1]) if (mark.delete(j)) { size++; go.push(j); } } if (size > 2) n++; }
    return n;
  }
  const grain = (g, px, w) => { const set = new Set(px); let s = 0; let n = 0; for (const i of px) if (set.has(i + 2) && set.has(i + 2 * w)) { s += Math.abs(g[i] - g[i + 2]) + Math.abs(g[i] - g[i + 2 * w]); n++; } return n ? s / n : 0; };
  const tone = ({ data }, px) => lab(...[0, 1, 2].map((c) => px.map((i) => data[i * 4 + c]).sort((a, b) => a - b)[px.length >> 1]));

  function inspect({ source, result, small, marks = [], surfaces = [] }) {
    const w = source.width; const a = gray(source); const b = gray(result); const out = [];
    marks.forEach((m) => {
      const px = core(m.on, w); if (px.length < 30) return;
      const more = spots(b, px, w) - spots(a, px, w); const rough = grain(b, px, w) - grain(a, px, w);
      if (rough > 14) out.push({ fix: 'background', say: '비어 있어야 할 곳에 풍경이나 무늬가 생긴 것 같아요.', on: m.on });
      else if (more > 1) out.push({ fix: 'added', say: '비어 있어야 할 곳에 조명 같은 것이 생긴 것 같아요.', on: m.on });
    });
    const skip = new Set(marks.map((m) => m.on));
    surfaces.forEach((s) => {
      if (skip.has(s.on)) return;
      const px = core(s.on, w); if (px.length < 30) return;
      const p = tone(source, px); const q = tone(result, px);
      if (Math.hypot(q[1] - p[1], q[2] - p[2]) > 15) out.push({ fix: 'color', say: '표시한 면의 색이 원본과 다른 것 같아요.', on: s.on });
    });
    if (small) { const d = drift(...small); if (Math.abs(d.x) > 1 || Math.abs(d.y) > 1 || Math.abs(d.scale) > 2.5) out.unshift({ fix: 'camera', say: '구도나 크기가 원본과 어긋난 것 같아요.' }); }
    return out;
  }
  const api = { inspect, core, spots, grain, gray };
  root.Check = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
