// 지금 구도에서 3D 모델로 확인되는 사실. 물체 번호 그림(engine.maps)을 세어 무엇이 어디에 보이는지 잰다.
// 무엇인지는 작성자가 붙인 이름이나 태그가 아래 낱말과 맞을 때만 말한다. ‘그룹#7’, ‘Geom3D’처럼 뜻이 없는 이름은 해석하지 않는다.
// 이름이 먼저, 다음이 태그, 다음이 부모의 종류다(skp/read.py와 같은 순서). 가구가 유리보다, 천장이 조명보다 앞이어야
// ‘coffee table … glass’는 테이블, ‘11 천장 및 조명’ 태그는 천장이 된다. 그 안의 ‘매입등’은 이름으로 조명이 된다.
export const KINDS = [
  ['bookshelves', /책장|서가|책꽂이|bookshel|bookcase|billy/i], ['books', /\bbooks?\b|livros|도서/i],
  ['sofas', /소파|sofa|loveseat|seat section|armchair/i], ['tables', /테이블|탁자|table/i], ['desks', /책상|desk/i], ['chairs', /의자|chair|stool/i], ['benches', /벤치|bench/i],
  ['plants', /식물|화분|화초|\bplants?\b|\btrees?\b|ficus|fejka/i], ['people', /사람|인물|person|people|human/i],
  ['ceiling', /천장|천정|ceiling/i], ['light fittings', /조명|매입등|펜던트|샹들리에|전등|lamp|\blights?\b(?![ _-]?(?:gr[ae]y|blue|wood|brown|beige))|chandelier|pendant|downlight/i],
  ['columns', /기둥|column|pillar/i], ['doors', /출입문|도어|\bdoors?\b|entrance/i], ['stairs', /계단|stair/i],
  ['glazing', /유리|창호|창문|window|glazing|glass/i], ['floor', /바닥|floor/i], ['walls', /벽|wall/i],
];
// 재질 이름에 재료 낱말이 있을 때만 그 재료라고 한다. ‘[Color M00]’, ‘<auto>13’은 말하지 않는다
export const STUFF = [['wood', /wood|oak|walnut|ash\b|veneer|목재|원목|나무/i], ['concrete', /concrete|콘크리트/i], ['glass', /glass|유리/i], ['metal', /metal|steel|alumin|chrome|brass|스틸|금속|철재/i],
  ['marble', /marble|대리석/i], ['stone', /stone|granite|석재/i], ['tile', /tile|타일/i], ['fabric', /fabric|linen|cotton|velvet|패브릭|직물/i], ['leather', /leather|가죽/i], ['brick', /brick|벽돌/i], ['plaster', /plaster|stucco|미장/i]];
export const CELLS = ['upper left', 'upper centre', 'upper right', 'lower left', 'lower centre', 'lower right']; // smart/think.js의 칸 이름과 같다
const match = (list, text) => (text ? list.find(([, r]) => r.test(text))?.[0] || '' : '');
// ‘Plant#1’, ‘그룹#7’처럼 #번호로 끝나는 이름은 SketchUp이 복사하며 붙인 이름이라 뜻을 믿지 않는다(실제 파일에서 ‘Plant#1’은 서가 전체였다)
const named = (t) => (t && !/#\d+$/.test(t.trim()) ? t : '');

// 노드마다 종류와 ‘한 덩어리’(같은 종류인 가장 위 조상). 부모 번호가 자식보다 늘 작다
export function classify(nodes, layers) {
  const n = nodes.name.length; const kind = new Array(n); const unit = new Int32Array(n);
  for (let i = 0; i < n; i++) {
    const p = nodes.parent[i]; kind[i] = match(KINDS, named(nodes.name[i])) || match(KINDS, layers[nodes.layer[i]]?.name) || (p >= 0 ? kind[p] : '');
    unit[i] = p >= 0 && kind[p] && kind[p] === kind[i] ? unit[p] : i;
  }
  return { kind, unit };
}

// ids: engine.maps(...).ids (w×h×4, 아래 줄부터, 값은 노드 번호+1, 0은 빈 배경). eye: 바닥에서 눈까지(m, 모르면 null). above: 머리 위에 그린 면이 있는지
export function facts({ ids, w, h, nodes, layers, materials, paints, sorted = classify(nodes, layers), eye = null, fov, above = false }) {
  const { kind, unit } = sorted; const total = w * h; const cell = new Float64Array(6); const empty = new Float64Array(6); const per = new Map(); const units = new Map();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const c = (y >= h / 2 ? 0 : 3) + Math.min(2, Math.floor((x * 3) / w)); cell[c]++; const id = ids[(y * w + x) * 4] - 1;
    if (id < 0) { empty[c]++; continue; }
    const k = kind[id]; if (!k) continue; if (!per.has(k)) per.set(k, new Float64Array(6)); per.get(k)[c]++; const u = unit[id]; units.set(u, (units.get(u) || 0) + 1);
  }
  const small = total * 0.001; // 0.1%보다 작게 보이는 덩어리는 세지 않는다
  const things = [...per].map(([k, at]) => {
    const mine = [...units].filter(([u, px]) => kind[u] === k && px >= small).sort((a, b) => b[1] - a[1]); const used = new Set(mine.slice(0, 40).flatMap(([u]) => paints(u)));
    return { kind: k, share: at.reduce((a, b) => a + b, 0) / total, cells: CELLS.filter((_, c) => at[c] / cell[c] >= 0.02), units: mine.length,
      materials: [...new Set([...used].map((m) => match(STUFF, materials[m]?.name)).filter(Boolean))], textured: [...used].some((m) => materials[m]?.textured) };
  }).filter((t) => t.cells.length && t.share >= 0.005).sort((a, b) => b.share - a.share);
  const off = [...new Set(layers.filter((l) => l.hidden).map((l) => match(KINDS, l.name)).filter(Boolean))].filter((k) => !per.has(k));
  const view = above ? 'inside' : off.includes('ceiling') ? 'cutaway' : 'open';
  return { view, background: CELLS.filter((_, c) => empty[c] / cell[c] >= 0.5), share: empty.reduce((a, b) => a + b, 0) / total, things, off,
    camera: { eye: eye === null ? null : Math.round(eye * 10) / 10, lens: Math.round(12 / Math.tan((fov * Math.PI) / 360)) } };
}
