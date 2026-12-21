// 렌더와 같은 카메라에서 얻은 거리, 면의 방향, 물체 번호를 PNG로 만든다.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; return c; });
const crc = (b) => { let c = ~0; for (const x of b) c = (c >>> 8) ^ TABLE[(c ^ x) & 255]; return ~c >>> 0; };
// 캔버스는 한 칸에 256단계뿐이라 거리(65,536단계)를 담지 못하므로 직접 쓴다
export async function png(w, h, channels, bits, put) {
  const row = w * channels * bits / 8 + 1; const raw = new Uint8Array(row * h); const view = new DataView(raw.buffer); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) put(view, y * row + 1 + x * channels * bits / 8, ((h - 1 - y) * w + x) * 4);
  const data = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer());
  const chunk = (type, body) => { const b = new Uint8Array(body.length + 12); const v = new DataView(b.buffer); v.setUint32(0, body.length); b.set(new TextEncoder().encode(type), 4); b.set(body, 8); v.setUint32(body.length + 8, crc(b.subarray(4, body.length + 8))); return b; };
  const head = new Uint8Array(13); const v = new DataView(head.buffer); v.setUint32(0, w); v.setUint32(4, h); head[8] = bits; head[9] = channels === 1 ? 0 : 2;
  return new Blob([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', data), chunk('IEND', new Uint8Array())], { type: 'image/png' });
}
export const depth = ({ ids }, w, h) => png(w, h, 1, 16, (v, at, i) => v.setUint16(at, ids[i] ? Math.max(1, Math.min(65535, Math.round(ids[i + 1] * 1000))) : 0)); // 값 하나가 1mm, 0은 빈 곳
export const normal = ({ normals: n, view: { elements: m } }, w, h) => png(w, h, 3, 8, (v, at, i) => { if (!n[i + 3]) return; for (let k = 0; k < 3; k++) v.setUint8(at + k, Math.round((m[k] * n[i] + m[4 + k] * n[i + 1] + m[8 + k] * n[i + 2]) * 127.5 + 127.5)); }); // 카메라 기준, 빨강은 오른쪽, 초록은 위
export const objects = ({ ids }, w, h) => png(w, h, 3, 8, (v, at, i) => { v.setUint8(at, (ids[i] >> 16) & 255); v.setUint8(at + 1, (ids[i] >> 8) & 255); v.setUint8(at + 2, ids[i] & 255); }); // 빨강×65536 + 초록×256 + 파랑 = 물체 번호 + 1
