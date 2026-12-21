// 쉬운 화면: 이미지를 올리면 복사할 글이 나오고, 결과를 올리면 달라진 점을 골라 고치는 글을 받는다.
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const button = (text, go, className = 'choice', props = {}) => el('button', { type: 'button', textContent: text, className, onclick: go, ...props });
  const LONG = 1200; // 화소를 볼 때 맞추는 긴 변. 보여 주는 이미지는 원래 크기 그대로다
  const FIXES = [['added', '없던 물건이나 조명이 생겼어요'], ['background', '창밖이나 빈 곳이 채워졌어요'], ['missing', '물건이 사라졌어요'], ['shape', '모양이나 구조가 달라요'], ['camera', '구도가 달라요'], ['color', '색이나 재질이 달라요'], ['text', '글자나 표지가 뭉개졌어요'], ['plastic', '가짜처럼 보여요']];
  let src = null; let out = null; let tab = 'make'; let pick = {}; let copied = false; let wrong = []; let cross = null; let open = {}; let turn = 0;

  /* ── 이미지 열기 ── */
  const shrink = (bitmap, w, h) => { const c = el('canvas', { width: w, height: h }).getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.drawImage(bitmap, 0, 0, w, h); return c; };
  async function take(file, as = tab === 'check' && src ? 'result' : 'source') {
    const my = ++turn; $('alert').textContent = '';
    if (/\.skp$/i.test(file.name)) { $('alert').textContent = 'SketchUp 파일은 여기서 열 수 없습니다. SketchUp에서 파일 → 내보내기 → 2D 그래픽으로 저장한 이미지를 올려 주세요.'; return; }
    let bitmap; try { bitmap = await createImageBitmap(file); } catch { $('alert').textContent = '이 파일은 열 수 없습니다. PNG나 JPG 이미지를 올려 주세요.'; return; }
    if (my !== turn) return; // 늦게 열린 이전 파일
    const url = URL.createObjectURL(file);
    if (as === 'source') {
      [src, out].forEach((o) => o && URL.revokeObjectURL(o.url)); src?.stop?.abort();
      const k = Math.min(1, LONG / Math.max(bitmap.width, bitmap.height)); const w = Math.max(1, Math.round(bitmap.width * k)); const h = Math.max(1, Math.round(bitmap.height * k));
      src = { url, name: file.name || '붙여 넣은 이미지', w: bitmap.width, h: bitmap.height, pixels: shrink(bitmap, w, h).getImageData(0, 0, w, h) };
      src.surfaces = pickRegion.surfaces(src.pixels); src.marks = []; pickRegion.suggest(src.pixels, src.surfaces).forEach(mark);
      out = null; pick = {}; copied = false; wrong = []; open = {}; tab = 'make'; $('before').src = url; look(src, bitmap); draw(true);
    } else {
      if (out) URL.revokeObjectURL(out.url);
      const { width: w, height: h } = src.pixels; const odd = Math.abs(bitmap.width / bitmap.height / (src.w / src.h) - 1) > 0.03;
      out = { url, odd, notes: null, pixels: shrink(bitmap, w, h).getImageData(0, 0, w, h) }; bitmap.close(); wrong = []; tab = 'check'; $('after').src = url; draw(true); setTimeout(inspect, 50, out);
    }
  }
  function inspect(mine) {
    if (mine !== out) return;
    if (out.odd) out.notes = [{ fix: 'camera', say: '이미지 비율이 원본과 달라요. 자리를 맞춰 비교하지 못했으니 직접 봐 주세요.' }];
    else {
      const thumb = (im) => { const c = el('canvas', { width: im.width, height: im.height }); c.getContext('2d').putImageData(im, 0, 0); const w = 320; const h = Math.max(8, Math.round(w * im.height / im.width)); return shrink(c, w, h).getImageData(0, 0, w, h); };
      out.notes = Check.inspect({ source: src.pixels, result: out.pixels, marks: src.marks, surfaces: src.surfaces, small: [thumb(src.pixels), thumb(out.pixels)] });
    }
    draw();
  }

  /* ── 자동 분석: 앱으로 열었고 이 컴퓨터에서 쓸 수 있을 때만. 실패해도 그대로 쓸 수 있다 ── */
  async function look(mine, bitmap) {
    try {
      if (location.protocol === 'file:' || !(await (await fetch('/status')).json()).vision) return;
      const k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height)); const c = shrink(bitmap, Math.max(1, Math.round(bitmap.width * k)), Math.max(1, Math.round(bitmap.height * k))).canvas;
      mine.stop = new AbortController(); mine.busy = true; if (mine === src) draw();
      const res = await fetch('/analyze', { method: 'POST', body: await new Promise((ok) => { c.toBlob(ok, 'image/png'); }), signal: mine.stop.signal });
      if (res.ok && !copied) mine.seen = await res.json(); // 이미 복사했으면 복사한 글과 달라지지 않게 둔다
    } catch { /* 분석 없이 계속한다 */ } finally { bitmap.close(); mine.busy = false; if (mine === src) draw(); }
  }

  /* ── 비어 있어야 하는 곳 ── */
  function mark(r) { const { width: w, height: h } = src.pixels; let light = 0; let n = 0; for (let i = 0; i < r.on.length; i += 7) if (r.on[i]) { light += src.pixels.data[i * 4 + 1]; n++; } src.marks.push({ on: r.on, layer: hatch(r.on, w, h, light / n < 130) }); }
  function hatch(on, w, h, dark) {
    const t = el('canvas', { width: 16, height: 16 }); const p = t.getContext('2d'); p.lineWidth = 2; p.strokeStyle = dark ? 'rgb(255 255 255 / .8)' : 'rgb(21 24 28 / .62)'; p.beginPath(); p.moveTo(-4, 20); p.lineTo(20, -4); p.moveTo(-4, 4); p.lineTo(4, -4); p.moveTo(12, 20); p.lineTo(20, 12); p.stroke();
    const c = el('canvas', { width: w, height: h }); const g = c.getContext('2d'); const m = g.createImageData(w, h); on.forEach((v, i) => { if (v) m.data[i * 4 + 3] = 255; }); g.putImageData(m, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = g.createPattern(t, 'repeat'); g.fillRect(0, 0, w, h); return c;
  }
  function tap(x, y) {
    const at = src.marks.findIndex((m) => m.on[y * src.pixels.width + x]);
    if (at >= 0) { src.marks.splice(at, 1); say('빗금을 지웠습니다.'); } else {
      const r = pickRegion(src.pixels, x, y);
      if (r.share < 0.0006) return say('너무 작은 자리입니다. 면의 가운데를 눌러 주세요.');
      mark(r); say('비어 있어야 하는 곳에 더했습니다. 다시 누르면 지워집니다.');
    }
    return ink();
  }
  const say = (t) => { $('under').textContent = t; };
  function ink() {
    const { width: w, height: h } = src.pixels; const c = $('ink'); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } const g = c.getContext('2d'); g.clearRect(0, 0, w, h);
    if (tab === 'make') src.marks.forEach((m) => g.drawImage(m.layer, 0, 0));
    else if (out?.notes) { // 안을 가리지 않도록 테두리만 그린다
      const d = g.createImageData(w, h); out.notes.forEach(({ on }) => on?.forEach((v, i) => { if (v && (i % w < 3 || i % w > w - 4 || !on[i + 3] || !on[i - 3] || !on[i + 3 * w] || !on[i - 3 * w])) d.data.set([154, 52, 18, 255], i * 4); })); g.putImageData(d, 0, 0);
    }
    if (cross && tab === 'make') { const [x, y] = cross; for (const [color, width] of [['#fff', 5], ['#15181c', 2]]) { g.strokeStyle = color; g.lineWidth = width; g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x + 14, y); g.moveTo(x, y - 14); g.lineTo(x, y + 14); g.stroke(); } }
  }
  $('ink').addEventListener('click', (e) => { if (tab !== 'make') return; const b = $('ink').getBoundingClientRect(); const { width: w, height: h } = src.pixels; tap(Math.min(w - 1, Math.floor((e.clientX - b.left) / b.width * w)), Math.min(h - 1, Math.floor((e.clientY - b.top) / b.height * h))); });
  $('ink').addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (tab !== 'make' || (!d && e.key !== 'Enter')) return;
    const { width: w, height: h } = src.pixels; e.preventDefault(); cross ||= [w >> 1, h >> 1]; if (d) { cross = [Math.min(w - 1, Math.max(0, cross[0] + d[0])), Math.min(h - 1, Math.max(0, cross[1] + d[1]))]; ink(); } else tap(...cross);
  });
  $('ink').addEventListener('blur', () => { if (cross) { cross = null; ink(); } });

  /* ── 오른쪽 칸 ── */
  const state = () => ({ images: [{ id: 'a', name: src.name, role: 'source', w: src.w, h: src.h, seen: src.seen }] });
  function row(key, title, options, base, hint) {
    const now = pick[key] ?? base; const chips = el('div', { className: 'chips' });
    options.forEach(([id, text]) => { const b = button(text, () => { pick[key] = id; copied = false; draw(); $(`${key}-${id}`)?.focus({ preventScroll: true }); }, 'choice', { id: `${key}-${id}` }); b.setAttribute('aria-pressed', now === id); chips.append(b); });
    const box = el('fieldset', { className: 'row' }, el('legend', { textContent: title }), chips); if (hint) box.append(el('p', { className: 'hint', textContent: hint })); return box;
  }
  const fold = (id, title, ...kids) => el('details', { className: 'fold', open: Boolean(open[id]), ontoggle: (e) => { open[id] = e.target.open; } }, el('summary', { textContent: title }), ...kids);
  const paper = (text, label) => { const p = el('div', { className: 'paper', lang: 'en', textContent: text, tabIndex: 0 }); p.setAttribute('role', 'region'); p.setAttribute('aria-label', label); return p; };
  const upload = (text, className) => el('label', { className }, text, el('input', { type: 'file', accept: 'image/*', className: 'sr', onchange: (e) => { if (e.target.files[0]) take(e.target.files[0], 'result'); } }));
  // 복사에 실패하면 성공으로 보이지 않게 하고, 글을 펼쳐 직접 복사하게 한다.
  function copier(text, title, id, done) {
    const note = el('p', { className: 'said' }); note.setAttribute('role', 'status');
    const b = button(title, async () => {
      try { await navigator.clipboard.writeText(text); } catch { const f = $('panel').querySelector(`[data-fold="${id}"]`); f.open = true; getSelection().selectAllChildren(f.querySelector('.paper')); note.className = 'said bad'; note.textContent = '자동으로 복사하지 못했습니다. 선택된 글을 직접 복사해 주세요.'; return; }
      done(note);
    }, 'main go', { id: `copy-${id}` }); return [b, note];
  }

  function make() {
    const light = row('light', '어떤 빛이 좋으세요?', [['soft', '부드러운 낮'], ['overcast', '흐린 날'], ['morning', '늦은 아침'], ['dusk', '저녁']], 'soft', pick.light === 'dusk' ? '저녁은 모델링에 조명이 있을 때 어울려요.' : '');
    const side = src.seen && { left: 'left', right: 'right', center: 'front' }[src.seen.original.glazing]; const flip = { left: 'right', right: 'left', front: 'center' };
    const guess = side && src.seen.mirrored.glazing === flip[side] ? side : undefined;
    const where = row('window', '창은 어느 쪽에 있나요?', [['left', '왼쪽'], ['front', '정면'], ['right', '오른쪽'], ['none', '안 보여요']], guess, src.busy ? '이미지를 살펴보는 중이에요. 기다리지 않아도 됩니다.' : pick.window ? '' : guess ? '자동으로 고른 답이에요. 틀리면 바꿔 주세요.' : '모르면 그냥 넘어가도 됩니다.');
    const text = compose(state(), pick); const [copy, note] = copier(text, '글 복사하기', 'make', () => { const again = copied; copied = true; draw(); $('panel').focus({ preventScroll: true }); if (again) say('다시 복사했어요.'); });
    const more = fold('more', '더 고르기', row('exposure', '밝기', [['same', '기본'], ['brighter', '조금 밝게']], 'same'), row('tone', '색온도', [['neutral', '기본'], ['warm', '조금 따뜻하게']], 'neutral'),
      row('texture', '재질의 질감', [['quiet', '은은하게'], ['base', '기본'], ['clear', '또렷하게']], 'base'), row('reflection', '반사', [['matte', '줄이기'], ['base', '기본']], 'base'), row('shadow', '물건 밑 그림자', [['gentle', '약하게'], ['base', '기본']], 'base'), row('indirect', '구석의 밝기', [['base', '기본'], ['lifted', '조금 밝게']], 'base'));
    const read = fold('make', '복사할 글 보기', row('engine', '글을 쓰는 방식', [['new', '새 방식'], ['before', '이전 방식']], 'new', pick.engine === 'before' ? '이전 방식에는 ‘더 고르기’의 재질, 반사, 그림자, 색온도, 구석 밝기가 들어가지 않습니다.' : ''), paper(text, '복사할 영문 글')); read.dataset.fold = 'make';
    if (!copied) return [el('h2', { textContent: '글이 준비됐어요' }), el('p', { textContent: '그대로 복사해도 됩니다. 원본은 바꾸지 말라는 말이 들어 있어요.' }), light, where, copy, note, more, read];
    const go = el('a', { className: 'main go', href: 'https://chatgpt.com/', target: '_blank', rel: 'noreferrer', textContent: 'ChatGPT 열기' });
    return [el('h2', { textContent: '복사했어요. 이제 ChatGPT로 가세요' }), go, el('ol', { className: 'next' },
      el('li', {}, el('b', { textContent: '새 채팅에 이미지를 첨부하고 글 붙여 넣기' }), el('p', { className: 'hint', textContent: `방금 올린 ‘${src.name}’을 첨부하세요.` })),
      el('li', {}, el('b', { textContent: '받은 이미지를 저장해 여기에 올리기' }), el('p', { className: 'hint', textContent: 'ChatGPT가 원본을 바꿀 때가 있어서 함께 확인합니다.' }), upload('받은 이미지 올리기', 'choice file'))), el('div', { className: 'under' }, button('다시 복사', () => copy.click(), 'text'), button('빛 바꾸기', () => { copied = false; draw(true); }, 'text')), note, read];
  }

  function check() {
    if (!out) return [el('h2', { textContent: '받은 이미지를 올려 주세요' }), el('p', { textContent: '원본과 겹쳐 보면서 달라진 곳을 찾습니다.' }), upload('받은 이미지 올리기', 'main go')];
    const kids = [el('h2', { textContent: '원본과 달라진 곳이 있나요?' })];
    if (!out.notes) return [...kids, el('p', { textContent: '두 이미지를 비교하는 중입니다.' })];
    if (out.notes.length) kids.push(el('p', { textContent: '먼저 이곳을 봐 주세요. 틀릴 수도 있어요.' }), el('ul', { className: 'first' }, ...[...new Set(out.notes.map((n) => n.say))].map((t) => el('li', { textContent: t }))));
    else kids.push(el('p', { textContent: '자동으로 찾은 차이는 없어요. 창밖 풍경, 가구, 문, 창틀은 놓칠 수 있으니 직접 봐 주세요.' }));
    const hot = out.notes.map((n) => n.fix); const chips = el('div', { className: 'chips' });
    [...FIXES].sort((a, b) => hot.includes(b[0]) - hot.includes(a[0])).forEach(([id, t]) => { const b = button(t, () => { wrong = wrong.includes(id) ? wrong.filter((x) => x !== id) : [...wrong, id]; draw(); $(`fix-${id}`).focus({ preventScroll: true }); }, 'choice', { id: `fix-${id}` }); b.setAttribute('aria-pressed', wrong.includes(id)); chips.append(b); });
    kids.push(el('fieldset', { className: 'row' }, el('legend', { textContent: '달라진 점을 눌러 주세요' }), chips));
    if (!wrong.length) return [...kids, el('p', { textContent: '달라진 곳이 없으면 이 이미지를 쓰면 됩니다.' }), upload('다른 결과 올리기', 'text add')];
    const fix = PromptEngine.buildFix({ ...state(), request: '' }, wrong); const both = fix.attachments.length > 1;
    const [copy, note] = copier(fix.prompt, '고치는 글 복사하기', 'fix', (n) => { n.className = 'said'; n.textContent = both ? '복사했어요. 같은 채팅에 받은 이미지, 원본 순서로 첨부하고 붙여 넣으세요.' : '복사했어요. 같은 채팅에 받은 이미지를 첨부하고 붙여 넣으세요.'; });
    const read = fold('fix', '복사할 글 보기', paper(fix.prompt, '고치는 영문 글')); read.dataset.fold = 'fix';
    if (wrong.length > 2) kids.push(el('p', { className: 'hint', textContent: '한두 가지씩 나눠서 고치면 더 잘 됩니다.' }));
    if (wrong.includes('text')) kids.push(el('p', { className: 'hint', textContent: '글자와 표지는 글로 완전히 되돌리기 어렵습니다. 꼭 같아야 하면 편집 프로그램에서 원본을 덧씌우세요.' }));
    return [...kids, copy, note, upload('고친 이미지 올리기', 'text add'), read];
  }

  function draw(fresh) {
    $('start').hidden = $('old').hidden = Boolean(src); $('desk').hidden = $('tabs').hidden = !src; if (!src) return;
    const last = tab === 'check'; const two = last && Boolean(out);
    $('tabs').replaceChildren(...[['make', '글 만들기'], ['check', '결과 확인']].map(([id, t]) => { const b = button(t, () => { tab = id; draw(true); }, ''); b.setAttribute('aria-pressed', tab === id); return b; }));
    $('panel').replaceChildren(...(last ? check() : make()));
    $('after').hidden = $('edge').hidden = $('cut').hidden = !two; $('big').hidden = !two; $('after').classList.toggle('odd', Boolean(out?.odd));
    if (!two && $('frame').classList.contains('big')) $('big').click();
    $('board').style.maxWidth = `calc(64dvh * ${src.w / src.h})`; // 세로로 긴 이미지가 화면을 넘지 않게 한다
    $('ink').classList.toggle('pick', !last); $('ink').tabIndex = last ? -1 : 0; $('ink').setAttribute('role', 'application'); $('ink').setAttribute('aria-label', '비어 있어야 하는 곳 고르기. 화살표로 십자를 옮기고 Enter로 더하거나 지웁니다.');
    if (fresh) { say(two ? '왼쪽이 원본, 오른쪽이 결과예요. 막대를 움직여 비교하세요.' : last ? '' : src.marks.length ? '빗금은 결과에서도 비어 있어야 하는 곳이에요. 누르면 지우거나 더할 수 있어요.' : '결과에서도 꼭 비어 있어야 하는 곳이 있으면 이미지에서 눌러 두세요.'); $('panel').focus({ preventScroll: true }); if (innerWidth <= 900) scrollTo(0, 0); }
    ink();
  }

  /* ── 고르기, 끌어다 놓기, 붙여 넣기 ── */
  $('file').onchange = (e) => { if (e.target.files[0]) take(e.target.files[0], 'source'); e.target.value = ''; };
  $('skp').hidden = location.protocol === 'file:'; // 파일로 연 화면에서는 자세한 화면도 .skp를 열지 못한다
  $('again').onclick = () => $('file').click();
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('over'); });
  addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) take(f); });
  addEventListener('paste', (e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); take(f); } });
  $('cut').oninput = (e) => $('board').style.setProperty('--cut', `${e.target.value}%`);
  $('big').onclick = () => { const on = $('frame').classList.toggle('big'); $('big').setAttribute('aria-pressed', on); $('big').textContent = on ? '전체 보기' : '크게 보기'; };
})();
