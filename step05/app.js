// 원본 분석 → 글 복사 → 결과 확인 → 고칠 글. 자동으로 찾은 것은 모두 후보로 보여 주고, 사람이 볼 것을 따로 남긴다.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const p = (text, className = 'hint') => el('p', { textContent: text, className });
  const button = (text, go, className = 'choice', props = {}) => el('button', { type: 'button', textContent: text, className, onclick: go, ...props });
  const press = (b, on) => { b.setAttribute('aria-pressed', Boolean(on)); return b; };
  const LONG = 1200;
  // 종류마다 세 장면 시험에서 얼마나 맞았는지에 따라 나눈다. 두 번 다 보인 칸만 칠한다. sure는 107칸 중 97칸, 나머지는 43칸 중 24칸이 맞았다.
  const THINGS = [['F', '가구', true, 'furniture'], ['P', '식재', true], ['G', '창문과 개구부', true, 'structure'], ['B', '책 표지와 글자', true, 'cover'], ['E', '빈 공간', true, 'empty'], ['K', '기둥', false], ['C', '천장', false], ['W', '벽체', false], ['L', '조명', false]];
  const EYES = { B: '글자, 책 표지, 로고가 원본과 같은지', F: '가구의 모양과 개수', G: '문과 창틀, 손잡이의 모양', L: '작은 조명과 소품', V: '유리 너머에 풍경이 생겼는지' };
  let src; let out; let thing; let chosen; let view; let seen; let turn = 0;

  const place = ([x, y, w, h]) => { const cx = x + w / 2; const cy = y + h / 2; const row = h > 0.6 ? '' : cy < 0.36 ? '위' : cy > 0.64 ? '아래' : ''; const col = w > 0.7 ? '' : cx < 0.36 ? '왼쪽' : cx > 0.64 ? '오른쪽' : '가운데'; return [col, row].filter(Boolean).join(' ') || '화면 전체'; };
  async function open(file) {
    let bitmap; try { bitmap = await createImageBitmap(file); } catch { $('alert').textContent = '이 파일은 열 수 없습니다. PNG나 JPG 이미지를 올려 주세요.'; return null; }
    return { bitmap, name: file.name || '붙여 넣은 이미지', url: URL.createObjectURL(file) };
  }
  function canvas(bitmap, w, h) { const c = el('canvas', { width: w, height: h }); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bitmap, 0, 0, w, h); return c; }
  const code = (bitmap) => { const w = Math.min(1600, bitmap.width); return canvas(bitmap, w, Math.round(w * bitmap.height / bitmap.width)).toDataURL('image/png').split(',')[1]; };
  async function look(image) { // 모델을 쓸 수 없으면 이유를 그대로 돌려준다
    if (location.protocol === 'file:') return { problem: '파일로 열면 나눠서 보기를 쓸 수 없습니다. 윤곽과 색 검사는 그대로 됩니다.' };
    try { const r = await fetch('/look', { method: 'POST', body: JSON.stringify({ image }) }); const j = await r.json(); return r.ok && !j.seen.every((s) => s === '!') ? j : { problem: j.problem || '이 이미지는 나눠서 보지 못했습니다. 윤곽과 색 검사는 그대로 됩니다.' }; } catch { return { problem: '이 컴퓨터의 분석기에 연결하지 못했습니다. 윤곽과 색 검사는 그대로 됩니다.' }; }
  }
  async function takeSource(file) {
    const my = ++turn; $('alert').textContent = ''; const got = await open(file); if (!got || my !== turn) return;
    if (src) URL.revokeObjectURL(src.url); if (out) URL.revokeObjectURL(out.url);
    const { bitmap } = got; const k = Math.min(1, LONG / Math.max(bitmap.width, bitmap.height)); const w = Math.max(1, Math.round(bitmap.width * k)); const h = Math.max(1, Math.round(bitmap.height * k)); const c = canvas(bitmap, w, h);
    const mine = src = { url: got.url, name: got.name, w: bitmap.width, h: bitmap.height, c, pixels: c.getContext('2d').getImageData(0, 0, w, h) }; const picture = code(bitmap); bitmap.close();
    out = null; thing = ''; chosen = -1; view = 'source'; seen = new Set(); draw();
    const r = await look(picture); if (mine !== src) return;
    if (r.problem) mine.problem = r.problem; else mine.cells = Array.from({ length: 32 }, (_, i) => ({ both: [...r.seen[i]].filter((q) => r.seen[i + 32].includes(q)).join(''), failed: r.seen[i] === '!' || r.seen[i + 32] === '!' }));
    draw();
  }
  async function takeResult(file) {
    const my = ++turn; $('alert').textContent = ''; const got = await open(file); if (!got || my !== turn || !src) return;
    if (out) URL.revokeObjectURL(out.url); const { bitmap } = got; const { width: w, height: h } = src.pixels; const c = canvas(bitmap, w, h);
    const mine = out = { url: got.url, name: got.name, odd: Math.abs(bitmap.width / bitmap.height / (src.w / src.h) - 1) > 0.03, c, pixels: c.getContext('2d').getImageData(0, 0, w, h) }; bitmap.close();
    chosen = -1; view = 'result'; seen = new Set(); draw(); if (mine.odd) return;
    await new Promise((ok) => { setTimeout(ok, 50); }); if (mine !== out) return;
    Object.assign(mine, Judge.judge(src.pixels, mine.pixels)); draw();
  }

  /* ── 자동으로 찾은 자리 ── */
  const has = (id) => (c) => c.both.includes(id);
  function groups(id) { // 이웃한 칸을 묶어 상자로
    const left = new Set((src.cells || []).flatMap((c, i) => (has(id)(c) ? [i] : []))); const list = [];
    for (const s of left) { left.delete(s); const go = [s]; const cells = []; while (go.length) { const i = go.pop(); cells.push(i); for (const j of [i % 8 ? i - 1 : -1, i % 8 < 7 ? i + 1 : -1, i - 8, i + 8]) if (left.delete(j)) go.push(j); } const xs = cells.map((i) => i % 8); const ys = cells.map((i) => Math.floor(i / 8)); list.push([Math.min(...xs) / 8, Math.min(...ys) / 4, (Math.max(...xs) - Math.min(...xs) + 1) / 8, (Math.max(...ys) - Math.min(...ys) + 1) / 4]); }
    return list;
  }
  const inCell = (box, i) => { const x = i % 8 / 8; const y = Math.floor(i / 8) / 4; return box[0] < x + 0.125 && box[0] + box[2] > x && box[1] < y + 0.25 && box[1] + box[3] > y; };
  const hits = (id) => out.items.filter((t) => t.level !== 'low' && t.kind !== 'camera' && src.cells.some((c, i) => has(id)(c) && inCell(t.box, i)));

  /* ── 왼쪽 ── */
  function stage() {
    const two = out && view === 'result'; $('bar').replaceChildren(...(out ? [el('div', { className: 'switch', role: 'group', ariaLabel: '보는 이미지' }, ...[['source', '원본'], ['result', '결과']].map(([id, t]) => press(button(t, () => { view = id; draw(); $(`view-${id}`).focus(); }, '', { id: `view-${id}` }), view === id)))] : []));
    $('photo').src = two ? out.url : src.url; $('photo').alt = two ? '받은 이미지' : '원본 모델링 화면'; $('board').style.setProperty('--ratio', src.w / src.h); $('board').style.maxWidth = `calc(62dvh * ${src.w / src.h})`;
    const ink = $('ink'); const w = ink.width = 1200; const h = ink.height = Math.round(1200 * src.h / src.w); const g = ink.getContext('2d'); const pair = $('pair'); pair.hidden = true;
    const t = out?.items?.[chosen];
    if (thing && !t) { src.cells.forEach((c, i) => { if (!has(thing)(c)) return; g.fillStyle = 'rgb(20 90 220 / .28)'; g.fillRect(i % 8 * w / 8, Math.floor(i / 8) * h / 4, w / 8, h / 4); }); return; }
    if (!out?.items || (out.odd)) return;
    out.items.forEach((q, i) => { if (q.kind === 'camera' || (q.level === 'low' && i !== chosen) || (t && i !== chosen)) return; const [x, y, bw, bh] = q.box; g.lineWidth = 8; g.strokeStyle = '#fff'; g.strokeRect(x * w, y * h, bw * w, bh * h); g.lineWidth = 4; g.strokeStyle = q.level === 'high' ? '#c82814' : '#145adc'; g.setLineDash(q.level === 'high' ? [] : [14, 8]); g.strokeRect(x * w, y * h, bw * w, bh * h); g.setLineDash([]); });
    if (t && t.kind !== 'camera') { // 고른 곳을 원본과 결과에서 같은 자리로 크게
      const W = src.c.width; const H = src.c.height; const s = Math.max(t.box[2] * W, t.box[3] * H, 120) * 1.2; const cw = Math.min(W, s); const ch = Math.min(H, Math.max(s * 0.6, t.box[3] * H * 1.15)); const x = Math.max(0, Math.min(W - cw, (t.box[0] + t.box[2] / 2) * W - cw / 2)); const y = Math.max(0, Math.min(H - ch, (t.box[1] + t.box[3] / 2) * H - ch / 2));
      pair.hidden = false; pair.replaceChildren(...[[src.c, '원본'], [out.c, '결과']].map(([c, name]) => { const z = el('canvas', { width: 640, height: Math.round(640 * ch / cw), role: 'img', ariaLabel: `${name}, ${place(t.box)} 확대` }); z.getContext('2d').drawImage(c, x, y, cw, ch, 0, 0, z.width, z.height); return el('figure', {}, z, el('figcaption', { textContent: name })); }));
    }
  }

  /* ── 오른쪽 ── */
  const state = () => ({ images: [{ id: 'a', name: src.name, role: 'source', w: src.w, h: src.h }] });
  const upload = (text, className) => el('label', { className }, text, el('input', { type: 'file', accept: 'image/*', className: 'sr', onchange: (e) => { if (e.target.files[0]) takeResult(e.target.files[0]); } }));
  function copier(text, title, done, label) { // 복사에 실패하면 성공으로 보이지 않게 하고 글을 골라 둔다
    const sheet = el('div', { className: 'paper', lang: 'en', tabIndex: 0, textContent: text }); sheet.setAttribute('role', 'region'); sheet.setAttribute('aria-label', label); const note = p('', 'said'); note.setAttribute('role', 'status');
    const b = button(title, async () => { try { await navigator.clipboard.writeText(text); note.className = 'said'; note.textContent = done; } catch { more.open = true; getSelection().selectAllChildren(sheet); note.className = 'said bad'; note.textContent = '자동으로 복사하지 못했습니다. 선택된 글을 직접 복사해 주세요.'; } }, 'main go');
    const more = el('details', { className: 'more' }, el('summary', { textContent: '글 보기' }), sheet); return [b, note, more];
  }
  function first() {
    const kids = [el('h2', { textContent: '원본에서 찾은 것' })];
    if (!src.cells) return [...kids, p(src.problem || '나눠서 살펴보는 중입니다. 1분쯤 걸리며, 기다리지 않고 글을 복사해도 됩니다.', src.problem ? 'warn' : 'hint')];
    const chips = (sure) => el('div', { className: 'chips' }, ...THINGS.filter((t) => t[2] === sure).map(([id, t]) => { const n = src.cells.filter(has(id)).length; return press(button(n ? t : `${t} 못 찾음`, () => { thing = thing === id ? '' : id; chosen = -1; view = 'source'; draw(); $(`thing-${id}`).focus({ preventScroll: true }); }, 'choice', { id: `thing-${id}`, disabled: !n }), thing === id); }));
    const failed = src.cells.filter((c) => c.failed).length;
    return [...kids, p('누르면 이미지에 자리를 칠합니다. 칸 단위라 경계가 정확하지 않고, 빠진 곳이 있을 수 있습니다.'), chips(true), el('h3', { textContent: '자주 틀리는 것' }), p('시험에서 칠한 칸의 절반 가까이가 틀렸고, 못 찾은 곳은 더 많았습니다. 직접 확인하세요.'), chips(false), failed ? p(`32칸 가운데 ${failed}칸은 보지 못했습니다.`, 'warn') : null];
  }
  function second() { return [el('h2', { textContent: 'ChatGPT에 보낼 글' }), p('찾은 것은 글에 넣지 않습니다. 실제로 시험한 글 그대로입니다.'), ...copier(compose(state()), '글 복사하기', `복사했어요. ChatGPT 새 채팅에 ‘${src.name}’을 첨부하고 붙여 넣으세요.`, '복사할 영문 글')]; }
  function row(t, i) {
    const pick = press(button('', () => { chosen = chosen === i ? -1 : i; thing = ''; view = 'result'; draw(); $(`item-${i}`)?.focus({ preventScroll: true }); }, 'wide', { id: `item-${i}` }), chosen === i); pick.append(Judge.SAY[t.kind], el('small', { textContent: t.kind === 'camera' ? '화면 전체' : place(t.box) }));
    const li = [el('li', {}, pick, el('span', { className: `trust ${t.level}`, textContent: `신뢰도 ${Judge.LEVELS[t.level]}` }))]; if (chosen !== i) return li;
    li.push(p(t.why)); if (t.kind === 'camera') return [...li, p('구도가 틀어진 것은 부분 수정으로 고치기 어렵습니다. 새 채팅에서 원본과 처음 글로 다시 받는 편이 낫습니다.', 'warn')];
    const guards = (src.cells ? THINGS.filter((x) => x[3] && x[2]) : []).flatMap(([id, , , type]) => groups(id).map((box) => ({ type, box }))).filter((a) => !Area.meets(a.box, t.box) && a.box[2] * a.box[3] < 0.3 && a.type === 'cover'); // 고칠 곳 밖의 책 표지만 한 번 더 부탁한다
    const fix = Judge.FIX[t.kind].length && Area.repair(state(), Judge.FIX[t.kind], t.box, guards); if (!fix) return [...li, p('밝기만 다른 곳은 햇빛일 때가 많아 고치는 글을 만들지 않습니다.')];
    return [...li, p('원본과 확대해서 비교하고, 실제로 문제일 때만 보내세요. ChatGPT가 이 자리 밖까지 바꿀 수 있습니다.', 'warn'), ...copier(fix.prompt, '고치는 글 복사하기', '복사했어요. 받은 이미지를 먼저, 원본을 두 번째로 첨부하고 붙여 넣으세요.', '고치는 영문 글')];
  }
  function third() {
    const kids = [el('h2', { textContent: '결과 확인' })];
    if (!out) return [...kids, p('받은 이미지를 올리면 원본과 달라진 곳을 찾습니다.'), upload('받은 이미지 올리기', 'main go')];
    if (out.odd) return [...kids, p('이미지 비율이 원본과 달라 자리를 맞춰 비교하지 못했습니다. 같은 비율로 다시 받아 주세요.', 'warn'), upload('다른 결과 올리기', 'choice file')];
    if (!out.items) return [...kids, p('두 이미지를 비교하는 중입니다.')];
    const all = out.items.map((t, i) => [t, i]); const main = all.filter(([t]) => t.level !== 'low'); const low = all.filter(([t]) => t.level === 'low');
    kids.push(p(main.length ? `먼저 볼 곳 ${main.length}군데입니다. 눌러서 확인하세요. 시험에서 ‘높음’은 모두 실제 변화였고, ‘보통’은 셋 중 하나쯤만 맞았습니다.` : '먼저 볼 곳을 찾지 못했습니다. 원본과 같다는 뜻은 아니니 아래를 직접 확인하세요.')); 
    if (main.length) kids.push(el('ul', { className: 'list' }, ...main.flatMap(([t, i]) => row(t, i))));
    if (low.length) kids.push(el('details', { className: 'more', open: out.more || low.some(([, i]) => i === chosen), ontoggle: (e) => { out.more = e.target.open; } }, el('summary', { textContent: `빛 차이로 보이는 곳 ${low.length}군데` }), p('대부분 그대로지만, 얇은 기둥이나 작은 물건이 섞일 수 있습니다.'), el('ul', { className: 'list' }, ...low.flatMap(([t, i]) => row(t, i)))));
    const tick = (id, t, sub) => el('label', { className: 'see' }, el('input', { type: 'checkbox', checked: seen.has(id), onchange: (e) => { if (e.target.checked) seen.add(id); else seen.delete(id); } }), el('span', {}, t, sub ? el('small', { textContent: sub }) : null));
    kids.push(el('h3', { textContent: '직접 확인할 것' }), p('자동으로 맞는지 판단할 수 없습니다.'), ...Object.entries(EYES).map(([id, t]) => { const n = src.cells && 'BFG'.includes(id) ? hits(id).length : -1; return tick(id, t, n < 0 ? '' : n ? `이 자리와 겹치는 후보 ${n}군데` : '이 자리에서 찾은 후보는 없어요'); }));
    return [...kids, upload('다른 결과 올리기', 'choice file')];
  }
  function draw() {
    $('start').hidden = Boolean(src); $('desk').hidden = $('again').hidden = !src; if (!src) return;
    $('steps').replaceChildren(...(out ? [third(), first(), second()] : [first(), second(), third()]).map((kids) => el('section', { className: 'part' }, ...kids))); stage();
  }
  $('file').onchange = (e) => { if (e.target.files[0]) takeSource(e.target.files[0]); e.target.value = ''; };
  $('again').onclick = () => $('file').click();
  addEventListener('dragover', (e) => e.preventDefault());
  addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) (src ? takeResult : takeSource)(f); });
})();
