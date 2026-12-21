// 한 화면 작업 공간: 원본 → 지킬 곳 → 사진 설정 → 글 → 결과 비교 → 부분 수정. 이미지를 만들거나 고치지 않고, 밖으로 보내지도 않는다.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter(Boolean)); return n; };
  const p = (text, className = 'hint') => el('p', { textContent: text, className });
  const button = (text, go, className = 'choice', props = {}) => el('button', { type: 'button', textContent: text, className, onclick: go, ...props });
  const press = (b, on) => { b.setAttribute('aria-pressed', Boolean(on)); return b; };
  const LONG = 1200; const RED = [200, 40, 20]; const BLUE = [20, 90, 220];
  const SECTION = { '02': '구조', '04': '물건', '05': '표면', '06': '빛', '07': '촬영' };
  const KIND = { lost: '원본의 윤곽이 사라졌어요', born: '원본에 없던 윤곽이 생겼어요', tint: '색조가 달라요', light: '밝기가 크게 달라요' };
  const FIX = { lost: ['shape'], born: ['added'], tint: ['color'], light: [] }; // 밝기만 다른 것은 햇빛일 때가 많아 문제를 미리 고르지 않는다
  const GROUPS = { light: '빛', texture: '표면과 유리', exposure: '사진' };
  const EYES = [['text', '글자, 책 표지, 로고'], ['furniture', '가구의 모양과 개수'], ['door', '문과 창틀, 손잡이의 모양'], ['small', '작은 조명과 소품'], ['glass', '유리 너머 풍경']];
  let src; let out; let old; let areas; let pick; let type; let step; let view; let show; let spot; let sel; let wrong; let seen; let drag; let cross; let turn = 0;

  /* ── 이미지 열기 ── */
  const canvas = (bitmap, w, h) => { const c = el('canvas', { width: w, height: h }).getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.drawImage(bitmap, 0, 0, w, h); return c; };
  async function take(file, as) {
    as ||= src && (step === 'check' || step === 'fix') ? 'result' : 'source'; const my = ++turn; $('alert').textContent = '';
    let bitmap; try { bitmap = await createImageBitmap(file); } catch { $('alert').textContent = '이 파일은 열 수 없습니다. PNG나 JPG 이미지를 올려 주세요.'; return; }
    if (my !== turn) { bitmap.close(); return; } // 늦게 열린 이전 파일
    const url = URL.createObjectURL(file); const name = file.name || '붙여 넣은 이미지';
    if (as === 'source') {
      [src, out, old].forEach((o) => o && URL.revokeObjectURL(o.url));
      const k = Math.min(1, LONG / Math.max(bitmap.width, bitmap.height)); const w = Math.max(1, Math.round(bitmap.width * k)); const h = Math.max(1, Math.round(bitmap.height * k));
      src = { url, name, w: bitmap.width, h: bitmap.height, pixels: canvas(bitmap, w, h).getImageData(0, 0, w, h) }; src.surfaces = pickRegion.surfaces(src.pixels);
      out = old = null; areas = []; pick = {}; type = 'structure'; step = 'set'; view = 'split'; show = { other: true, lost: true }; spot = [0.5, 0.5, 4]; sel = null; wrong = []; seen = new Set(); draw();
    } else {
      const { width: w, height: h } = src.pixels; const fixed = step === 'fix' && out && sel && !out.odd; // 부분 수정 화면에서 올리면 고친 이미지로 본다
      if (old) URL.revokeObjectURL(old.url); if (out && !fixed) URL.revokeObjectURL(out.url); old = fixed ? out : null;
      out = { url, name, odd: Math.abs(bitmap.width / bitmap.height / (src.w / src.h) - 1) > 0.03, pixels: canvas(bitmap, w, h).getImageData(0, 0, w, h), box: fixed ? sel : null };
      step = 'check'; seen = new Set(); if (!fixed) { sel = null; wrong = []; } draw(); setTimeout(inspect, 50, out);
    }
    bitmap.close();
  }
  function inspect(mine) {
    if (mine !== out) return;
    if (!mine.odd) {
      mine.map = Detect.compare(src.pixels, mine.pixels); mine.found = Detect.regions(mine.map); const some = (lost) => mine.found.filter((f) => (f.kind === 'lost') === lost).slice(0, 4); mine.top = [...some(true), ...some(false)]; // 목록에는 큰 것부터 네 곳씩
      const marks = areas.filter((a) => a.type === 'empty').map((a) => ({ on: a.on || fill(a.box), area: a }));
      mine.notes = Check.inspect({ source: src.pixels, result: mine.pixels, marks, surfaces: src.surfaces }); mine.notes.forEach((n) => { n.area = marks.find((m) => m.on === n.on)?.area; }); const { x, y, scale } = mine.map.shift;
      if (Math.abs(x) > 1 || Math.abs(y) > 1 || Math.abs(scale) > 2.5) mine.notes.unshift({ fix: 'camera', say: '구도나 크기가 원본과 어긋난 것 같아요.' });
      if (old && mine.box && !old.odd) mine.moved = Detect.moved(old.pixels, mine.pixels, mine.box);
    }
    mine.done = true; draw();
  }

  /* ── 자리 ── */
  const size = () => [src.pixels.width, src.pixels.height];
  function fill([x, y, w, h]) { const [W, H] = size(); const on = new Uint8Array(W * H); for (let j = Math.round(y * H); j < Math.min(H, Math.round((y + h) * H)); j++) on.fill(1, j * W + Math.round(x * W), j * W + Math.min(W, Math.round((x + w) * W))); return on; }
  function bounds(on) { const [W, H] = size(); let a = W; let b = H; let c = 0; let d = 0; on.forEach((v, i) => { if (!v) return; const x = i % W; const y = (i / W) | 0; a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x + 1); d = Math.max(d, y + 1); }); return [a / W, b / H, (c - a) / W, (d - b) / H]; }
  function place([x, y, w, h]) {
    const cx = x + w / 2; const cy = y + h / 2; const row = h > 0.6 ? '' : cy < 0.36 ? '위' : cy > 0.64 ? '아래' : ''; const col = w > 0.7 ? '' : cx < 0.36 ? '왼쪽' : cx > 0.64 ? '오른쪽' : '가운데';
    return [col, row].filter(Boolean).join(' ') || '화면 전체';
  }
  const typeName = (id) => Area.TYPES.find(([t]) => t === id)[1];
  const tell = (t) => { $('under').textContent = t; };
  function addArea(a) { areas.push({ type, ...a }); recheck(); draw(); tell(`지킬 곳에 더했습니다: ${typeName(type)}, ${place(a.spot || a.box)}`); }
  function recheck() { if (out && !out.odd && out.done) { out.done = false; setTimeout(inspect, 50, out); } } // 비워 둘 곳이 바뀌면 검사도 다시 한다
  function surface(on) { const [w, h] = size(); const b = bounds(on); let n = 0; on.forEach((v) => { n += v; }); const [x, y] = center(on, w, h); return { on, box: b, ...(n / (w * h) < b[2] * b[3] * 0.6 ? { spot: [x / w, y / h, 0, 0] } : {}) }; }
  function face(x, y) {
    const [w, h] = size(); const r = pickRegion(src.pixels, Math.floor(x * w), Math.floor(y * h));
    if (r.share < 0.0006) return tell('너무 작은 자리입니다. 네모로 끌어서 표시해 주세요.');
    return addArea(surface(r.on));
  }
  function cellsOf(a) { // 표시한 곳에 걸치는 칸. 면은 바깥 상자가 아니라 그 면만 센다
    const { map } = out; if (!a.on) return new Set(Detect.within(map, a.box)); const [w, h] = size(); const set = new Set();
    a.on.forEach((v, i) => { if (v) set.add(Math.floor(((i / w) | 0) / h * map.h / map.cell) * map.cols + Math.floor(i % w / w * map.w / map.cell)); }); return set;
  }
  const pointer = (e) => { const b = $('ink').getBoundingClientRect(); return [Math.min(0.9999, Math.max(0, (e.clientX - b.left) / b.width)), Math.min(0.9999, Math.max(0, (e.clientY - b.top) / b.height))]; };
  const box = ([a, b], [c, d]) => [Math.min(a, c), Math.min(b, d), Math.abs(a - c), Math.abs(b - d)];
  const picking = () => step === 'keep' || (step === 'fix' && out && !out.odd);
  function finish(a, b) {
    const r = box(a, b); const tiny = r[2] < 0.012 && r[3] < 0.012;
    if (step === 'keep') return tiny ? face(...b) : addArea({ box: r });
    if (!tiny) { sel = r; return draw(); }
    const hit = out.found?.find((f) => Detect.within(out.map, [...b, 0.001, 0.001]).some((i) => f.cells.includes(i))); // 누른 자리에 찾은 곳이 있으면 그곳을 고른다
    if (!hit) return tell('고칠 곳을 네모로 끌어서 표시해 주세요.'); sel = hit.box; wrong = FIX[hit.kind]; return draw();
  }
  const ink = $('ink');
  ink.onpointerdown = (e) => { if (!picking() || e.button) return; ink.setPointerCapture(e.pointerId); drag = [pointer(e), pointer(e)]; };
  ink.onpointermove = (e) => { if (drag) { drag[1] = pointer(e); paint(); } };
  ink.onpointerup = () => { if (!drag) return; const [a, b] = drag; drag = null; finish(a, b); };
  ink.onpointercancel = () => { drag = null; paint(); };
  ink.onclick = (e) => { if (view !== 'zoom' && step === 'check' && out) jump(pointer(e)); };
  ink.onkeydown = (e) => { // 화살표로 십자를 옮기고 Space로 네모의 첫 모서리를 잡은 뒤 Enter로 마친다
    if (!picking()) return; const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!d && !['Enter', ' ', 'Escape'].includes(e.key)) return; e.preventDefault(); cross ||= { at: [0.5, 0.5] };
    if (d) cross.at = cross.at.map((v, i) => Math.min(0.9999, Math.max(0, v + d[i] * (e.shiftKey ? 0.05 : 0.01)))); else if (e.key === ' ') { cross.from = [...cross.at]; tell('첫 모서리를 잡았습니다. 화살표로 옮긴 뒤 Enter를 누르세요.'); } else if (e.key === 'Escape') cross.from = null; else { const { from, at } = cross; cross.from = null; finish(from || at, at); ink.focus({ preventScroll: true }); }
    paint();
  };
  ink.onblur = () => { cross = null; if (src) paint(); };

  /* ── 이미지 위에 그리기 ── */
  function paint() {
    const [w, h] = size(); if (ink.width !== w || ink.height !== h) { ink.width = w; ink.height = h; } const g = ink.getContext('2d'); g.clearRect(0, 0, w, h); const k = w / (ink.clientWidth || w);
    const line = (draws, dash = []) => { g.setLineDash(dash); for (const [color, width] of [['#fff', 4], ['#15181c', 2]]) { g.strokeStyle = color; g.lineWidth = width * k; g.beginPath(); draws(); g.stroke(); } g.setLineDash([]); };
    const rect = ([x, y, a, b], dash) => line(() => g.rect(x * w, y * h, a * w, b * h), dash);
    const badge = (t, [x, y], color = '#15181c') => { const r = 11 * k; x = Math.min(w - r, Math.max(r, x)); y = Math.min(h - r, Math.max(r, y)); g.beginPath(); g.arc(x, y, r + 2 * k, 0, 7); g.fillStyle = '#fff'; g.fill(); g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = color; g.fill(); g.fillStyle = '#fff'; g.font = `700 ${13 * k}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, x, y + k); };
    if (step !== 'check' && step !== 'fix') areas.forEach((a, i) => {
      if (a.on) { a.edge ||= outline(a.on, w, h); g.drawImage(a.edge, 0, 0); } else rect(a.box);
      badge(i + 1, a.on ? center(a.on, w, h) : [a.box[0] * w, a.box[1] * h]);
    });
    if (out?.map && (step === 'check' || step === 'fix')) {
      const { map } = out; const u = map.cell / map.w * w; const v = map.cell / map.h * h;
      const cell = (i, [r, q, b], width) => { const x = i % map.cols * u; const y = ((i / map.cols) | 0) * v; g.fillStyle = `rgb(${r} ${q} ${b} / .16)`; g.fillRect(x, y, u, v); g.strokeStyle = `rgb(${r} ${q} ${b})`; g.lineWidth = width * k; const on = cell.set; g.beginPath(); if (!on.has(i - map.cols)) { g.moveTo(x, y); g.lineTo(x + u, y); } if (!on.has(i + map.cols)) { g.moveTo(x, y + v); g.lineTo(x + u, y + v); } if (!on.has(i - 1) || i % map.cols === 0) { g.moveTo(x, y); g.lineTo(x, y + v); } if (!on.has(i + 1) || (i + 1) % map.cols === 0) { g.moveTo(x + u, y); g.lineTo(x + u, y + v); } g.stroke(); };
      const all = (cells, color, width) => { cell.set = new Set(cells); cell.set.forEach((i) => cell(i, color, width)); };
      if (view2() && out.moved) { if (show.other) all(out.moved.cells, BLUE, 1.5); } else { if (show.other) all(out.found.filter((f) => f.kind !== 'lost').flatMap((f) => f.cells), BLUE, 1.5); if (show.lost) all(out.found.filter((f) => f.kind === 'lost').flatMap((f) => f.cells), RED, 2);
        out.top.forEach((f, i) => { if (show[f.kind === 'lost' ? 'lost' : 'other']) { const c = f.cells[f.cells.length >> 1]; badge(String.fromCharCode(65 + i), [(c % map.cols + 0.5) * u, (Math.floor(c / map.cols) + 0.5) * v], `rgb(${f.kind === 'lost' ? RED : BLUE})`); } }); }
    }
    if (sel && step === 'fix') rect(sel);
    if (out?.box && step === 'check') rect(out.box, [8 * k, 6 * k]);
    if (drag) rect(box(...drag), [6 * k, 4 * k]);
    if (cross) { const [x, y] = [cross.at[0] * w, cross.at[1] * h]; if (cross.from) rect(box(cross.from, cross.at), [6 * k, 4 * k]); line(() => { g.moveTo(x - 14 * k, y); g.lineTo(x + 14 * k, y); g.moveTo(x, y - 14 * k); g.lineTo(x, y + 14 * k); }); }
  }
  function outline(on, w, h) { const c = el('canvas', { width: w, height: h }); const g = c.getContext('2d'); const d = g.createImageData(w, h); on.forEach((v, i) => { if (!v) return; const near = (r) => i % w < r || i % w >= w - r || !on[i + r] || !on[i - r] || !on[i + r * w] || !on[i - r * w]; if (near(2)) d.data.set([21, 24, 28, 255], i * 4); else if (near(4)) d.data.set([255, 255, 255, 255], i * 4); }); g.putImageData(d, 0, 0); return c; }
  function center(on, w, h) { let best = [0, 0]; let len = 0; for (let y = 0; y < h; y += 8) { let run = 0; for (let x = 0; x <= w; x++) { if (x < w && on[y * w + x]) run++; else { if (run > len) { len = run; best = [x - run / 2, y]; } run = 0; } } } return best; } // 가장 긴 가로줄의 가운데
  const view2 = () => show.old && Boolean(old); // 원본 대신 고치기 전 이미지와 견주는 중
  const base = () => (view2() ? old : src);

  /* ── 왼쪽 ── */
  function jump(at, z = Math.max(2, spot[2])) { spot = [...at, z]; view = 'zoom'; if (step !== 'check') step = 'check'; draw(); }
  const middle = ([x, y, w, h]) => [x + w / 2, y + h / 2];
  const closer = ([, , w, h]) => (Math.max(w, h) > 0.4 ? 2 : Math.max(w, h) > 0.15 ? 4 : 8);
  function zoom() {
    const [x, y, z] = spot; const pane = (o, name) => {
      const d = el('div', { className: 'pane', tabIndex: 0 }); d.setAttribute('role', 'img'); d.setAttribute('aria-label', `${name} 확대. 화살표로 옮깁니다.`); d.style.backgroundImage = `url("${o.url}")`; return el('figure', {}, d, el('figcaption', { textContent: name }));
    };
    $('zoom').replaceChildren(pane(base(), view2() ? '고치기 전' : '원본'), pane(out, '결과')); const ds = [...$('zoom').querySelectorAll('.pane')];
    const aim = () => ds.forEach((d) => { const r = d.clientWidth / d.clientHeight; const bw = z; const bh = z * r / (src.w / src.h); const pos = (c, n) => (Math.abs(n - 1) < 0.001 ? 50 : Math.min(1, Math.max(0, (c * n - 0.5) / (n - 1))) * 100); d.style.backgroundSize = `${bw * 100}% ${bh * 100}%`; d.style.backgroundPosition = `${pos(spot[0], bw)}% ${bh <= 1 ? 50 : pos(spot[1], bh)}%`; });
    const go = (dx, dy) => { spot[0] = Math.min(1, Math.max(0, spot[0] + dx)); spot[1] = Math.min(1, Math.max(0, spot[1] + dy)); aim(); };
    ds.forEach((d) => {
      let from; d.onpointerdown = (e) => { d.setPointerCapture(e.pointerId); from = [e.clientX, e.clientY]; }; d.onpointerup = d.onpointercancel = () => { from = null; };
      d.onpointermove = (e) => { if (!from) return; const w = d.clientWidth * z; go((from[0] - e.clientX) / w, (from[1] - e.clientY) / (w / (src.w / src.h))); from = [e.clientX, e.clientY]; };
      d.onkeydown = (e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { e.preventDefault(); go(m[0] * 0.1 / z, m[1] * 0.1 / z); } };
    });
    aim(); zoom.aim = aim;
  }
  addEventListener('resize', () => { if (!src) return; if (view === 'zoom' && !$('zoom').hidden) zoom.aim(); else paint(); });
  function stage() {
    const two = Boolean(out) && (step === 'check' || step === 'fix'); const fixing = step === 'fix' && two; const near = two && !fixing && view === 'zoom'; const tools = [];
    if (two && !fixing) {
      tools.push(el('div', { className: 'switch', role: 'group', ariaLabel: '비교하는 방법' }, ...[['split', '나눠 보기'], ['over', '겹쳐 보기'], ['zoom', '확대 비교']].map(([id, t]) => press(button(t, () => { view = id; draw(); $(`view-${id}`).focus(); }, '', { id: `view-${id}` }), view === id))));
      if (near) tools.push(el('div', { className: 'switch', role: 'group', ariaLabel: '배율' }, ...[2, 4, 8].map((z) => press(button(`${z}배`, () => { spot[2] = z; draw(); $(`z-${z}`).focus(); }, '', { id: `z-${z}` }), spot[2] === z))));
    }
    const tick = (key, text, color) => { const i = el('input', { type: 'checkbox', checked: show[key], onchange: (e) => { show[key] = e.target.checked; if (key === 'old') draw(); else paint(); }, id: `show-${key}` }); const key2 = color && el('i', { className: 'key' }); if (key2) key2.style.color = `rgb(${color})`; return el('label', {}, i, key2, text); };
    if (two && !near && !out.odd) { tools.push(tick('other', '차이 영역', BLUE)); if (!view2()) tools.push(tick('lost', '구조 변경 의심', RED)); }
    if (two && old && !fixing) tools.push(tick('old', '고치기 전과 비교'));
    $('tools').replaceChildren(...tools);
    $('before').src = two ? base().url : src.url; if (two) $('after').src = out.url; $('after').hidden = !two; $('after').classList.toggle('odd', Boolean(out?.odd));
    $('board').className = `board${two && !fixing ? (view === 'over' ? ' over2' : ' split') : ''}`; $('board').hidden = near; $('zoom').hidden = !near; $('edge').hidden = !two || fixing || view !== 'split';
    $('slide').hidden = !two || fixing || near; $('slide-name').textContent = view === 'over' ? '결과의 진하기' : '원본과 결과의 경계'; $('slide').value = view === 'over' ? mix : cut;
    $('board').style.setProperty('--ratio', src.w / src.h); $('board').style.maxWidth = `calc(62dvh * ${src.w / src.h})`;
    ink.className = picking() ? 'pick' : ''; ink.tabIndex = picking() ? 0 : -1; ink.setAttribute('role', 'application'); ink.setAttribute('aria-label', '자리 고르기. 화살표로 십자를 옮기고, Space로 첫 모서리를 잡은 뒤 Enter로 마칩니다.');
    const left = view2() ? '고치기 전' : '원본';
    tell(near ? '끌면 두 이미지가 함께 움직입니다.' : fixing ? (out.odd ? '' : '고칠 곳을 네모로 끌거나, 표시된 곳을 누르세요.') : two ? (view === 'over' ? `막대를 오른쪽으로 밀수록 결과가 진해집니다.` : `왼쪽이 ${left}, 오른쪽이 결과입니다. 누르면 그 자리를 확대합니다.`) : step === 'keep' ? '면은 한 번 누르고, 글자나 가구는 네모로 끌어서 표시하세요.' : '');
    if (near) zoom(); paint();
  }
  let cut = 50; let mix = 50;
  $('slide').oninput = (e) => { const v = Number(e.target.value); if (view === 'over') { mix = v; $('board').style.setProperty('--mix', v); } else { cut = v; $('board').style.setProperty('--cut', `${v}%`); } };

  /* ── 오른쪽 단계 ── */
  const state = () => ({ images: [{ id: 'a', name: src.name, role: 'source', w: src.w, h: src.h }] });
  const upload = (text, className) => el('label', { className }, text, el('input', { type: 'file', accept: 'image/*', className: 'sr', onchange: (e) => { if (e.target.files[0]) take(e.target.files[0], 'result'); } }));
  const paper = (parts, label) => { const d = el('div', { className: 'paper', lang: 'en', tabIndex: 0 }, ...parts); d.setAttribute('role', 'region'); d.setAttribute('aria-label', label); return d; };
  function copier(text, title, sheet, done) { // 복사에 실패하면 성공으로 보이지 않게 하고 글을 골라 둔다
    const note = p('', 'said'); note.setAttribute('role', 'status');
    return [button(title, async () => { try { await navigator.clipboard.writeText(text); note.className = 'said'; note.textContent = done; } catch { getSelection().selectAllChildren(sheet); note.className = 'said bad'; note.textContent = '자동으로 복사하지 못했습니다. 선택된 글을 직접 복사해 주세요.'; } }, 'main go'), note];
  }

  function keep() {
    const chips = el('div', { className: 'chips' }, ...Area.TYPES.map(([id, t]) => press(button(t, () => { type = id; draw(); $(`type-${id}`).focus({ preventScroll: true }); }, 'choice', { id: `type-${id}` }), type === id)));
    const list = el('ol', { className: 'list' }, ...areas.map((a, i) => el('li', {}, el('span', { textContent: `${i + 1}. ${typeName(a.type)}, ${place(a.spot || a.box)}` }), button('지우기', () => { areas.splice(i, 1); recheck(); draw(); }, 'text', { ariaLabel: `${i + 1}번 지우기` }))));
    const plain = pickRegion.suggest(src.pixels, src.surfaces).filter((r) => !areas.some((a) => a.on && a.on[r.y * src.pixels.width + r.x]));
    return [p('원본 그대로 두고 싶은 곳이 있을 때만 표시하세요. 건너뛰어도 구조와 물건을 지키라는 말은 항상 들어갑니다.', 'lead'), el('fieldset', { className: 'row' }, el('legend', { textContent: '무엇인가요?' }), chips), areas.length ? list : null,
      plain.length ? button(`빈 배경처럼 보이는 곳 ${plain.length}군데 비워 두기`, () => { plain.forEach((r) => areas.push({ type: 'empty', ...surface(r.on) })); recheck(); draw(); }, 'text') : null,
      p('표시는 픽셀을 잠그지 않습니다. ChatGPT에 글로 부탁하는 것이라 바뀔 수 있습니다. 글자나 로고가 꼭 같아야 하면, 받은 뒤 편집 프로그램에서 원본을 덧씌워야 합니다.', 'warn')];
  }
  // 글에서 바뀐 말이 든 문장을 잘라 보여 준다.
  function quote({ section, start, end }, text) {
    const a = Math.max(text.lastIndexOf('\n', start - 1) + 1, text.lastIndexOf('. ', start - 2) + 2, text.lastIndexOf('; ', start - 1) + 2); const z = text.slice(end).search(/[.;](\s|$)/); const b = /[.]$/.test(text.slice(0, end)) ? end : z < 0 ? text.length : end + z + 1;
    return el('p', { className: 'got', lang: 'en' }, el('i', { lang: 'ko', textContent: `${SECTION[section]} ` }), text.slice(a, start).replace(/^- /, ''), el('mark', { textContent: text.slice(start, end).replace(/\n- ?$/, '') }), text.slice(end, b).replace(/^\n?- /, ''));
  }
  function set() {
    const { prompt, effects } = control(state(), pick); const blocks = prompt.split('\n\n'); const now = control.full(pick);
    const rows = control.SETTINGS.flatMap(([key, title, , options, help]) => {
      const why = new Set(); const chips = el('div', { className: 'chips' });
      options.forEach(([id, text]) => { const stop = control.clash(pick, key, id); if (stop) why.add(`${text}: ${stop}`); const b = press(button(text, () => { if (stop) return; pick = { ...pick, [key]: id }; draw(); $(`${key}-${id}`).focus({ preventScroll: true }); }, 'choice', { id: `${key}-${id}` }), now[key] === id); if (stop) { b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-describedby', `why-${key}`); } chips.append(b); });
      const e = effects.find((x) => x.key === key); const row = el('fieldset', { className: 'row' }, el('legend', { textContent: title }), chips, help ? p(help) : null, why.size ? Object.assign(p(`지금은 못 고릅니다. ${[...why].join(' ')}`), { id: `why-${key}` }) : null, ...(e ? e.changes.map((c) => quote(c, blocks[c.at])) : []));
      if (e && !e.changes.length) row.append(p('이 선택으로 글에 더해지는 말은 없습니다.'));
      return GROUPS[key] ? [el('h3', { className: 'group', textContent: GROUPS[key] }), row] : [row];
    });
    return [p('고르면 글에 들어간 말이 바로 아래에 나옵니다. 실제 이미지로 시험한 것은 모두 ‘기본’일 때뿐이고, 나머지는 결과를 꼭 확인하세요.', 'lead'), ...rows, effects.length ? button('모두 기본으로', () => { pick = {}; draw(); }, 'text') : null];
  }
  function text() {
    const { prompt, effects } = control(state(), pick); const full = Area.protect(prompt, areas); const marks = effects.flatMap((e) => e.changes);
    const parts = []; full.split('\n\n').forEach((b, i) => { // 설정이 바꾼 말과 지킬 곳을 칠한다
      let at = 0; const spans = marks.filter((m) => m.at === i).map((m) => [m.start, m.end]); const plain = prompt.split('\n\n')[i]; if (b.length > plain.length) spans.push([plain.length + 1, b.length]);
      if (i) parts.push('\n\n'); spans.sort((x, y) => x[0] - y[0]).forEach(([s, e]) => { if (e <= at) return; s = Math.max(s, at); parts.push(b.slice(at, s), el('mark', { textContent: b.slice(s, e) })); at = e; }); parts.push(b.slice(at));
    });
    const sheet = paper(parts, '복사할 영문 글'); const [copy, note] = copier(full, '글 복사하기', sheet, `복사했어요. ChatGPT 새 채팅에 ‘${src.name}’을 첨부하고 붙여 넣으세요.`);
    return [p(effects.length || areas.length ? '칠한 부분이 설정과 지킬 곳으로 바뀐 말입니다.' : '모두 기본이라 시험했던 글 그대로입니다.', 'lead'), sheet, copy, el('a', { className: 'main go', href: 'https://chatgpt.com/', target: '_blank', rel: 'noreferrer', textContent: 'ChatGPT 열기' }), note, p('받은 이미지는 저장해서 다음 단계에 올리세요.')];
  }
  const boxOf = (n) => (n.on ? bounds(n.on) : null);
  function check() {
    if (!out) return [p('ChatGPT에서 받은 이미지를 올리면 원본과 겹쳐서 달라진 곳을 찾습니다.', 'lead'), upload('받은 이미지 올리기', 'main go')];
    if (!out.done) return [p('두 이미지를 비교하는 중입니다.', 'lead')];
    const kids = []; const row = (title, sub, at, act) => { const head = at ? button('', () => jump(middle(at), closer(at)), 'wide') : el('span', { className: 'wide' }); head.append(title, el('small', { textContent: sub })); return el('li', {}, head, act); };
    const repair = (at, ids) => button('고치기', () => { sel = at; wrong = ids; step = 'fix'; draw(); $('steps').querySelector('[open] summary').focus({ preventScroll: true }); }, 'text', { ariaLabel: `${place(at)} 고치기` });
    if (out.moved) { const n = Math.round(out.moved.outside * 100); kids.push(p(n < 3 ? '고른 곳 밖은 거의 그대로입니다.' : `고른 곳 밖도 약 ${n}%가 달라졌습니다.`, n < 3 ? 'said' : 'said bad'), p('고치기 전 이미지와 견준 값입니다. 위의 ‘고치기 전과 비교’를 켜면 어디인지 보입니다.'), button('고치기 전 이미지로 되돌리기', () => { URL.revokeObjectURL(out.url); out = old; old = null; show.old = false; draw(); }, 'text')); }
    if (out.odd) return [p('이미지 비율이 원본과 달라서 자리를 맞춰 비교하지 못했습니다. ‘겹쳐 보기’로 직접 확인하거나, 같은 비율로 다시 받아 주세요.', 'warn'), upload('다른 결과 올리기', 'choice file')];
    kids.push(el('h3', { textContent: '자동으로 찾은 곳' }), p(out.notes.length || out.found.length ? '틀릴 수 있는 후보입니다. 시험에서는 구조 의심 표시의 절반 이상이 실제로는 그대로였습니다. 누르면 확대합니다.' : '자동으로 찾은 차이가 없습니다. 아래 항목은 직접 봐 주세요.'));
    kids.push(el('ul', { className: 'list' }, ...out.notes.map((n) => row(n.fix === 'color' ? '넓은 면의 색이 원본과 다른 것 같아요.' : n.say, n.on ? place(boxOf(n)) : '이미지 전체', boxOf(n), n.fix === 'camera' ? null : repair(boxOf(n), [n.fix]))), ...out.top.map((f, i) => row(`${String.fromCharCode(65 + i)}. ${KIND[f.kind]}`, `${f.kind === 'lost' ? '구조 변경 의심' : '차이'}, ${place(f.box)}`, f.box, repair(f.box, FIX[f.kind])))));
    if (out.notes.some((n) => n.fix === 'camera')) kids.push(p('구도가 틀어진 것은 부분 수정으로 고치기 어렵습니다. 새 채팅에서 원본과 처음 글로 다시 받는 편이 낫습니다.', 'warn'));
    const more = out.found.length - out.top.length; if (more > 0) kids.push(p(`작은 차이 ${more}곳은 이미지 위에만 표시했습니다.`));
    const tickBox = (id, t, sub) => el('li', {}, el('label', { className: 'see' }, el('input', { type: 'checkbox', checked: seen.has(id), onchange: (e) => { if (e.target.checked) seen.add(id); else seen.delete(id); heads(); } }), el('span', {}, t, sub ? el('small', { textContent: sub, style: 'display:block' }) : null)));
    kids.push(el('h3', { textContent: '직접 봐야 하는 곳' }), p('자동으로 맞는지 판단할 수 없는 것들입니다. 확인한 것을 눌러 주세요.'));
    kids.push(el('ul', { className: 'list' }, ...areas.map((a, i) => { const own = cellsOf(a); const hit = out.notes.some((n) => n.area === a) || out.found.some((f) => f.cells.some((c) => own.has(c))); const li = tickBox(`area-${i}`, `${i + 1}. ${typeName(a.type)}, ${place(a.spot || a.box)}`, hit ? '이 안에 달라진 표시가 있어요' : '자동으로 찾은 차이는 없어요'); li.append(button('확대', () => jump(middle(a.box), closer(a.box)), 'text', { ariaLabel: `${i + 1}번 확대` })); return li; }), ...EYES.map(([id, t]) => tickBox(id, t))));
    return [...kids, upload('다른 결과 올리기', 'choice file')];
  }
  function fix() {
    if (!out) return [p('결과를 먼저 올려 주세요. 문제가 있는 곳만 골라 고치는 글을 만듭니다.', 'lead')];
    if (out.odd) return [p('원본과 비율이 다른 결과는 자리를 맞출 수 없어 부분 수정 글을 만들지 않습니다.', 'lead')];
    const kids = [p(sel ? `고칠 곳: ${place(sel)}. 이미지에서 다시 끌면 바뀝니다.` : '이미지에서 고칠 곳을 네모로 끌어 주세요.', 'lead')]; if (!sel) return kids;
    const chips = el('div', { className: 'chips' }, ...Area.PROBLEMS.map(([id, t]) => press(button(t, () => { wrong = wrong.includes(id) ? wrong.filter((x) => x !== id) : [...wrong, id]; draw(); $(`wrong-${id}`).focus({ preventScroll: true }); }, 'choice', { id: `wrong-${id}` }), wrong.includes(id))));
    if (sel[2] * sel[3] > 0.4) kids.push(p('고칠 곳이 넓습니다. 문제가 있는 곳만 작게 끌면 나머지가 덜 바뀝니다.'));
    kids.push(el('fieldset', { className: 'row' }, el('legend', { textContent: '무엇이 문제인가요?' }), chips)); const got = Area.repair(state(), wrong, sel, areas); if (!got) return kids;
    const sheet = paper([got.prompt], '고치는 영문 글'); const two = got.attachments.length > 1;
    const [copy, note] = copier(got.prompt, '고치는 글 복사하기', sheet, two ? '복사했어요. 받은 이미지를 먼저, 원본을 두 번째로 첨부하고 붙여 넣으세요.' : '복사했어요. 받은 이미지를 첨부하고 붙여 넣으세요.');
    if (wrong.length > 2) kids.push(p('한두 가지씩 나눠서 고치는 편이 낫습니다.')); if (wrong.includes('text')) kids.push(p('글자와 표지는 글로 완전히 되돌리기 어렵습니다. 꼭 같아야 하면 편집 프로그램에서 원본을 덧씌우세요.'));
    return [...kids, p('나머지는 그대로 두라고 부탁하지만, ChatGPT가 고른 곳 밖까지 바꿀 수 있습니다. 고친 이미지를 올리면 밖이 얼마나 달라졌는지 잽니다.', 'warn'), copy, note, sheet, upload('고친 이미지 올리기', 'choice file')];
  }

  const STEPS = [['keep', '지킬 곳', keep], ['set', '사진 설정', set], ['text', '프롬프트', text], ['check', '결과 비교', check], ['fix', '부분 수정', fix]];
  const brief = { // 접었을 때도 지금 상태가 보이게
    keep: () => (areas.length ? `${areas.length}곳` : '선택 사항'), set: () => { const n = control.SETTINGS.filter(([k, , b]) => control.full(pick)[k] !== b).length; return n ? `${n}가지 바꿈` : '모두 기본'; }, text: () => '복사하기',
    check: () => (!out ? '결과를 올려 주세요' : !out.done ? '비교하는 중' : `직접 확인 ${seen.size}/${areas.length + EYES.length}`), fix: () => (sel ? place(sel) : out ? '고칠 곳 고르기' : ''),
  };
  function heads() { STEPS.forEach(([id]) => { const s = $(`brief-${id}`); if (s) s.textContent = brief[id](); }); }
  function draw() {
    $('start').hidden = Boolean(src); $('desk').hidden = $('again').hidden = !src; if (!src) return;
    $('steps').replaceChildren(...STEPS.map(([id, title, body]) => { // 한 단계만 펼친다. 펼친 단계가 왼쪽 이미지의 쓰임을 정한다
      const s = el('summary', { onclick: (e) => { e.preventDefault(); step = step === id ? '' : id; draw(); $(`head-${id}`).focus({ preventScroll: true }); const r = $(`head-${id}`).getBoundingClientRect(); const roof = innerWidth <= 900 ? document.querySelector('.left').offsetHeight : 0; if (r.top < roof || r.top > innerHeight - 80) scrollBy(0, r.top - roof - 8); }, id: `head-${id}` }, el('b', { textContent: title }), el('small', { id: `brief-${id}`, textContent: brief[id]() }));
      return el('details', { open: step === id }, s, ...(step === id ? body() : []));
    }));
    stage();
  }

  /* ── 고르기, 끌어다 놓기, 붙여 넣기 ── */
  $('file').onchange = (e) => { if (e.target.files[0]) take(e.target.files[0], 'source'); e.target.value = ''; };
  $('again').onclick = () => $('file').click();
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
  addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) take(f); });
  addEventListener('paste', (e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); take(f); } });
})();
