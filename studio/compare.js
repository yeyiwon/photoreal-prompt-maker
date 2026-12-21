// AI가 돌려준 이미지를 원본 렌더와 비교한다. 판정은 STEP 05 엔진이 하고, 여기서는 그 자리에 있는 물체 이름을 붙여 보여 준다.
const { Judge, Area, compose } = window; const LONG = 1200;
export const prompt = (r) => compose({ images: [{ id: 'a', name: r.name, role: 'source', w: r.w, h: r.h }] });
export const fix = (r, t) => (Judge.FIX[t.kind]?.length ? Area.repair({ images: [{ id: 'a', name: r.name, role: 'source', w: r.w, h: r.h }] }, Judge.FIX[t.kind], t.box)?.prompt : null);
export const SAY = Judge.SAY; export const LEVELS = Judge.LEVELS;
async function read(url, w, h) { const b = await createImageBitmap(await (await fetch(url)).blob()); const c = Object.assign(document.createElement('canvas'), { width: w || b.width, height: h || b.height }); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(b, 0, 0, c.width, c.height); const size = [b.width, b.height]; b.close(); return { c, size, pixels: g.getImageData(0, 0, c.width, c.height) }; }
export async function compare(source, url) {
  const k = Math.min(1, LONG / Math.max(source.w, source.h)); const w = Math.round(source.w * k); const h = Math.round(source.h * k); let after; try { after = await read(url, w, h); } catch { throw new Error('이 파일은 열 수 없습니다. PNG나 JPG 이미지를 올려 주세요.'); }
  if (Math.abs(after.size[0] / after.size[1] / (w / h) - 1) > 0.03) throw new Error('이미지 비율이 렌더와 달라 자리를 맞춰 비교하지 못했습니다. 같은 비율로 다시 받아 주세요.');
  const before = await read(source.url, w, h); return { source, url, before: before.c, after: after.c, items: Judge.judge(before.pixels, after.pixels).items };
}
// 상자 안을 가장 넓게 차지한 물체들. ids는 렌더할 때 함께 저장한 물체 번호다
export function inside(source, [x, y, w, h], name) {
  if (!source.ids) return []; const { w: W, h: H, data } = source.ids; const count = new Map(); let all = 0; for (let j = Math.floor(y * H); j < Math.min(H, Math.ceil((y + h) * H)); j++) for (let i = Math.floor(x * W); i < Math.min(W, Math.ceil((x + w) * W)); i++) { all++; const id = data[(H - 1 - j) * W + i]; const n = id ? name(id - 1) : ''; if (n) count.set(n, (count.get(n) || 0) + 1); }
  return [...count].filter(([, n]) => n > all * 0.08).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n);
}
