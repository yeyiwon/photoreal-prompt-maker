// 누른 자리에서 시작해, 이웃과 색이 거의 같은 곳까지만 넓혀 한 면을 고른다. 모델링의 검은 윤곽선에서 멈춘다.
// 모델이나 통신 없이 브라우저에서 돈다. shortcut: 윤곽선을 끈 캡처나 사진에서는 옆 면까지 번질 수 있다, 그때는 직접 칠하기를 넣는다.
(function (root) {
  'use strict';
  function region({ data, width: w, height: h }, x, y, near = 5, far = 60) {
    const on = new Uint8Array(w * h); const s = Math.min(h - 1, Math.max(0, Math.round(y))) * w + Math.min(w - 1, Math.max(0, Math.round(x)));
    const gap = (a, b) => Math.max(Math.abs(data[a * 4] - data[b * 4]), Math.abs(data[a * 4 + 1] - data[b * 4 + 1]), Math.abs(data[a * 4 + 2] - data[b * 4 + 2]));
    const go = [s]; on[s] = 1; let size = 1;
    while (go.length) {
      const i = go.pop(); const c = i % w;
      for (const j of [c ? i - 1 : -1, c < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * h && !on[j] && gap(i, j) <= near && gap(s, j) <= far) { on[j] = 1; size++; go.push(j); }
    }
    return { on, share: size / (w * h) };
  }
  // 이미지에서 넓은 면을 모두 찾고 밝기의 평균과 폭을 함께 낸다.
  region.surfaces = (im, least = 0.015) => {
    const { data, width: w, height: h } = im; const done = new Uint8Array(w * h); const out = [];
    for (let y = 8; y < h; y += 12) for (let x = 8; x < w; x += 12) {
      if (done[y * w + x]) continue;
      const r = region(im, x, y); if (r.share < least) continue;
      let lo = 255; let hi = 0; let sum = 0; let n = 0;
      for (let i = 0; i < r.on.length; i++) if (r.on[i]) { done[i] = 1; const l = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2]; lo = Math.min(lo, l); hi = Math.max(hi, l); sum += l; n++; }
      out.push({ x, y, ...r, light: sum / n, range: hi - lo });
    }
    return out;
  };
  // 빈 배경 후보: 밝고 넓은데 색이 서서히 변하는 면. SketchUp에서 면은 한 가지 색, 배경은 옅은 그라데이션인 점을 쓴다.
  // shortcut: 세 장면으로 맞춘 값이라 확정하지 않고 후보로만 보여 준다. 배경 스타일이 다른 캡처를 모으면 다시 맞춘다.
  region.suggest = (im, all = region.surfaces(im)) => all.filter((r) => r.share > 0.02 && r.light > 225 && r.range > 17 && r.range < 50);
  root.pickRegion = region; if (typeof module !== 'undefined') module.exports = region;
})(typeof globalThis !== 'undefined' ? globalThis : this);
