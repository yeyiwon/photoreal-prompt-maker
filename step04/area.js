// 이미지 위의 자리를 영어로 옮겨 보존 요청과 부분 수정 글을 만든다. 글로 하는 요청이며 픽셀을 막지는 못한다.
(function (root) {
  'use strict';
  const V1 = root.PromptEngine || require('../engine.js');
  const TYPES = [['text', '글자', 'lettering'], ['cover', '책 표지', 'book covers'], ['logo', '로고', 'logo'], ['furniture', '가구', 'furniture'], ['structure', '건축 구조', 'architectural parts'], ['empty', '비워 둘 곳', 'empty surface']];
  const PROBLEMS = [['added', '없던 물건이나 조명이 생겼어요'], ['missing', '물건이 사라졌어요'], ['shape', '모양이나 구조가 달라요'], ['color', '색이나 재질이 달라요'], ['background', '창밖이나 빈 곳이 채워졌어요'], ['text', '글자나 표지가 뭉개졌어요'], ['plastic', '가짜처럼 보여요']];
  // box는 [왼쪽, 위, 너비, 높이], 이미지 크기에 대한 비율(0~1)
  function where([x, y, w, h]) {
    const cx = x + w / 2; const cy = y + h / 2; const col = w > 0.7 ? '' : cx < 0.36 ? 'left' : cx > 0.64 ? 'right' : 'centre'; const row = h > 0.6 ? '' : cy < 0.36 ? 'upper' : cy > 0.64 ? 'lower' : 'middle';
    if (!col && !row) return 'across the frame';
    if (!col) return { upper: 'across the top', middle: 'across the middle', lower: 'across the bottom' }[row];
    if (!row) return { left: 'on the left', centre: 'in the centre', right: 'on the right' }[col];
    return row === 'middle' ? { left: 'at the middle left', centre: 'in the centre', right: 'at the middle right' }[col] : `in the ${row} ${col}`;
  }
  const pct = (v) => Math.round(Math.min(1, Math.max(0, v)) * 100);
  const range = ([x, y, w, h]) => `${pct(x)}% to ${pct(x + w)}% of the width and ${pct(y)}% to ${pct(y + h)}% of the height, measured from the top left corner`;
  // spot이 있으면 다른 것을 둘러싸거나 비스듬한 면이다. 바깥 상자로 부르면 그 안의 건물까지 비우라는 말이 되므로 실제로 면이 있는 자리로 부른다.
  const name = (a) => `${TYPES.find(([id]) => id === a.type)[2]} ${where(a.spot || a.box)}${a.spot ? ', only up to its own outline' : ''}`;
  const names = (list) => [...new Set(list.map(name))].map((n) => `the ${n}`).join('; ');
  function lines(areas, image) {
    const keep = areas.filter((a) => a.type !== 'empty'); const empty = areas.filter((a) => a.type === 'empty'); const out = [];
    if (keep.length) out.push(`Extra care, the same as ${image} in shape, position, size, colour and any lettering: ${names(keep)}.`);
    if (empty.length) out.push(`Stays empty: ${names(empty)}.`);
    return out;
  }
  const protect = (prompt, areas) => prompt.split('\n\n').map((b) => (b.startsWith('04') ? [b, ...lines(areas, 'Image 1').map((l) => `- ${l}`)].join('\n') : b)).join('\n\n');
  const meets = ([x, y, w, h], [a, b, c, d]) => x < a + c && a < x + w && y < b + d && b < y + h;
  // 나머지는 받은 이미지(Image 1) 그대로 두는 요청이므로, 원본(Image 2)은 고칠 자리 안에서만 기준으로 쓴다.
  function repair(state, ids, box, areas = []) {
    const fix = V1.buildFix({ ...state, request: '' }, ids); if (!fix) return null;
    const both = fix.attachments.length > 1; const inside = areas.filter((a) => meets(a.box, box)); const outside = areas.filter((a) => !meets(a.box, box));
    const prompt = fix.prompt.split('\n\n').map((b) => {
      const [head, ...rest] = b.split('\n');
      if (head === 'IMAGES' && both) return [head, rest[0], '- Image 2: the original design. Use it only to see what belongs inside the area below. Do not copy its drawing style.'].join('\n');
      if (head === 'FIX ONLY THIS') return [head, `- Work only inside this area of Image 1, ${where(box)}: ${range(box)}.`, ...rest, ...(both ? lines(inside, 'Image 2').map((l) => `- ${l}`) : [])].join('\n');
      if (head === 'KEEP') return [head, '- Outside this area nothing changes: the same objects, edges, colours, light, texture and framing as Image 1. Blend only a narrow margin at its border.', ...lines(outside, 'Image 1').map((l) => `- ${l}`), ...rest].join('\n').replaceAll('Image 2', 'Image 1');
      return b.replaceAll('Image 2', 'Image 1');
    }).join('\n\n');
    return { ...fix, prompt };
  }
  const api = { TYPES, PROBLEMS, where, range, meets, protect, repair };
  root.Area = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
