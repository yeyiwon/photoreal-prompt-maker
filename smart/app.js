// 자동 추론 화면. 이미지를 올리고 원하는 점을 적으면 서버의 모델이 보고 생각해 글을 쓴다. 직접 설정은 AI 없이 검증된 문장을 고르는 방식이다.
(() => {
  'use strict';
  const { compose, Judge } = window; const $ = (id) => document.getElementById(id); const LONG = 1200;
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== false)); return n; };
  const button = (text, onclick, className = 'choice', props = {}) => el('button', { type: 'button', textContent: text, className, onclick, ...props });
  let src = null; let out = null; let mode = 'auto'; let request = ''; let remark = ''; let job = null; let got = null; let fixed = null; let spots = []; let ready = null; let lang = 'en'; let which = ''; const hand = { light: 'soft' };
  let target = 'chatgpt';
  let locks = [];
  let manualEdits = {};
  let revision = 0;
  // 새 작업은 RAM과 무관하게 정밀 분석이다. 빠른 분석은 직접 선택한 경우만 사용한다.
  let detailed = true;
  const quick = () => ready?.quick && !detailed;
  const needsWriter = () => !quick() || Boolean(request.trim());
  const STEPS = [['look', '이미지 보기'], ['intent', '요구 이해하기'], ['plan', '무엇을 지키고 바꿀지 추론하기'], ['write', '프롬프트 쓰기'], ['check', '모순과 빠진 조건 규칙으로 검사하기']];

  // 마지막 작업을 이 브라우저 안에만 두어, 새로 고치거나 다시 켜도 이어서 본다. 저장하지 못해도 작업은 계속된다
  const store = (how, run) => new Promise((ok) => { const open = indexedDB.open('smart', 1); open.onupgradeneeded = () => open.result.createObjectStore('work'); open.onerror = () => ok(null); open.onsuccess = () => { const t = open.result.transaction('work', how); const r = run(t.objectStore('work')); t.oncomplete = () => { ok(r.result); open.result.close(); }; t.onabort = t.onerror = () => { ok(null); open.result.close(); }; }; }).catch(() => null);
  const keep = () => store('readwrite', (s) => (src ? s.put({ file: src.file, facts: src.facts, locks, target, hand, lang, manualEdits, name: src.name, seen: src.seen, result: out?.file || null, signoff: out?.signoff, request, remark, got, fixed, spots: spots && spots.map(({ kind, level, box, why, on }) => ({ kind, level, box, why, on })), mode }, 'last') : s.delete('last')));
  let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(keep, 500); };
  async function restore() {
    const old = await store('readonly', (s) => s.get('last')); if (!old || src || revision) return; await take(old.file, 'source', true); if (src?.file !== old.file) return; src.name = old.name;
    src.facts = old.facts;
    locks = old.locks || [];
    manualEdits = old.manualEdits || {};
    target = old.target || 'chatgpt';
    lang = old.lang || 'en';
    Object.assign(hand, old.hand); src.seen = old.seen; ({ request, remark, mode } = old);
    got = old.got; if (ready?.web) mode = 'hand'; if (mode === 'auto' && !got?.korean && !defaultPhoto()) lang = 'en'; if (old.result) { await take(old.result, 'result', true); if (out?.file !== old.result) return; if (old.spots) spots = old.spots; out.signoff = old.signoff || {}; } fixed = old.fixed; which = fixed?.advice || ''; draw();
  }
  const canvas = (bitmap, w, h) => { const g = el('canvas', { width: w, height: h }).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bitmap, 0, 0, w, h); return g; };
  const fit = (b, long) => { const k = Math.min(1, long / Math.max(b.width, b.height)); return [Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))]; };
  function sample(bitmap, w, h) {
    const g = canvas(bitmap, w, h);
    try { return g.getImageData(0, 0, w, h); }
    finally { g.canvas.width = g.canvas.height = 0; }
  }
  // Keep only the user file and comparison pixels. Build the same opaque, 2000px
  // source on demand. Ollama can crop it directly, without a PNG/base64 round trip.
  async function sourceCanvas(file) {
    const bitmap = await createImageBitmap(file);
    try { return canvas(bitmap, ...fit(bitmap, 2000)); }
    finally { bitmap.close(); }
  }
  const png = async file => base64(await sourceCanvas(file));
  function base64(c) {
    try { return c.canvas.toDataURL('image/png').split(',')[1]; }
    finally { c.canvas.width = c.canvas.height = 0; }
  }
  async function take(file, as, again, facts = null) {
    const version = ++revision;
    $('transferStatus').textContent = '';
    $('alert').textContent = ''; let b; try { b = await createImageBitmap(file); } catch { $('alert').textContent = '이 파일은 열 수 없습니다. PNG나 JPG 이미지를 올려 주세요.'; return; }
    if (version !== revision) { b.close(); return; }
    if (b.width < 64 || b.height < 64) {
      b.close(); $('alert').textContent = '가로세로 64픽셀 이상인 이미지를 올려 주세요.'; return;
    }
    if (as === 'result') {
      if (!src) { b.close(); return; }
      if (Math.abs(b.width / b.height / (src.w / src.h) - 1) > 0.03) { b.close(); $('alert').textContent = '이미지 비율이 원본과 달라 자리를 맞춰 비교하지 못했습니다. 같은 비율로 다시 받아 주세요.'; return; }
      const { width: w, height: h } = src.pixels; if (out) URL.revokeObjectURL(out.url); out = { file, signoff: {}, w: b.width, h: b.height, url: URL.createObjectURL(file), pixels: sample(b, w, h) };
      b.close();
      fixed = null;
      if (!again) { remark = ''; resetView(); }
      spots = null;
      const candidate = out;
      if (!again) draw();
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (candidate !== out) return;
      const { items, shift } = Judge.judge(src.pixels, out.pixels);
      candidate.shift = shift;
      spots = items.filter(t => t.level !== 'low' && t.kind !== 'light').slice(0, 6).map(t => ({ ...t, on: t.level === 'high' }));
      for (const box of locks) {
        const delta = Review.regionDelta(src.pixels, out.pixels, box);
        spots.push({ kind: 'protected', box, level: 'mid', on: false, why: '평균 색 차이 ' + delta + '/255 · 조명 변화 포함' });
      }
      if (!again) { say('비교를 마쳤습니다.'); draw(); keep(); }
      return;
    }
    job?.stop.abort(); [src, out].forEach((o) => o && URL.revokeObjectURL(o.url)); const [w, h] = fit(b, LONG);
    detailed = true; locks = []; manualEdits = {}; remark = ''; resetView();
    src = { file, facts, url: URL.createObjectURL(file), name: file.name || '붙여 넣은 이미지', w: b.width, h: b.height, pixels: sample(b, w, h), seen: null }; b.close(); out = null; got = null; fixed = null; spots = []; job = null; if (again) return; draw(); keep();
  }
  async function transfer(action, item) {
    if (!item) return;
    const copy = action === 'copy';
    const status = $('transferStatus');
    const shortcut = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘V' : 'Ctrl+V';
    const current = () => item === src || item === out;
    try {
      await Frame[action](item.file);
      if (current()) status.textContent = copy
        ? (item === src ? '원본' : '결과') + ' 사진을 복사했어요. ' + $('target').selectedOptions[0].text + '에 ' + shortcut + '로 붙여넣은 뒤 프롬프트를 복사하세요.'
        : '원본 크기로 PNG 다운로드를 요청했어요. 저장한 파일을 대화창으로 끌어 놓으세요.';
    } catch {
      if (current()) status.textContent = copy
        ? '사진 복사가 차단됐어요. PNG 저장을 누른 뒤 파일을 대화창으로 끌어 놓으세요.'
        : 'PNG를 만들지 못했습니다. 이미지 파일을 직접 첨부해 주세요.';
    }
  }
  const studioLink = document.querySelector('a[href="prompt/"]');
  if (studioLink) studioLink.onclick = async event => {
    if (!src || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    try {
      const key = await Handoff.put({file:src.file, facts:src.facts, request, prompt:$('prompt')?.value || ''});
      location.assign('prompt/?from=' + encodeURIComponent(key));
    } catch { $('alert').textContent = '작업을 옮길 공간이 부족합니다. 새 탭에서 Prompt Studio를 열어 주세요.'; }
  };
  $('quickCopy').onclick = () => $('panel').querySelector('.go')?.click();
  $('copyFrame').onclick = () => transfer('copy', src);
  $('saveFrame').onclick = () => transfer('download', src);
  $('copyResult').onclick = () => transfer('copy', out);
  const say = (t) => { $('live').textContent = t; };

  // 서버가 단계마다 한 줄씩 보낸다
  async function call(url, body, on) {
    const mine = { stop: new AbortController(), step: 'look', start: Date.now() }; job = mine; $('alert').textContent = ''; draw(); const tick = setInterval(() => { const t = $('clock'); if (t) t.textContent = `${Math.round((Date.now() - mine.start) / 1000)}초`; }, 1000);
    try {
      const response = fetch(url, { method: 'POST', body: JSON.stringify(await body), signal: mine.stop.signal });
      body = null; // 긴 추론 중에 전송용 조각 배열을 붙잡지 않는다.
      const r = await response;
      if (!r.ok) throw new Error((await r.json()).problem || '추론을 시작하지 못했습니다.');
      const read = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = ''; let done = false;
      for (;;) { const { value, done: end } = await read.read(); if (end) break; rest += value; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) { const { type, data } = JSON.parse(l); if (type === 'error') throw new Error(data); if (type === 'warning' && job === mine) $('alert').textContent = data; if (type === 'done') done = true; if (job !== mine) return; on(type, data, mine); if (job === mine && type !== 'done') draw(); } }
      if (!done) throw new Error('추론이 중간에 끊겼습니다. 다시 시도해 주세요.');
    } catch (e) { if (!mine.stop.signal.aborted) $('alert').textContent = /[가-힣]/.test(e.message) ? e.message : '프로그램과 연결이 끊겼습니다. 다시 켜 주세요.'; } finally { clearInterval(tick); if (job === mine) { job = null; draw(); } }
  }
  // Apple 모델이 없는 컴퓨터(Windows 등)는 서버가 이미지를 열지 못해, 브라우저가 칸을 잘라(뒤집은 것까지) 보낸다. smart/eye.js가 받는다
  const CELLS = [0, 1].flatMap((r) => [0, 1, 2].map((c) => [c / 3, r / 2, 1 / 3, 0.5]));
  const wide = ([x, y, a, b]) => { const m = 0.03; const l = Math.max(0, x - m); const t = Math.max(0, y - m); return [l, t, Math.min(1, x + a + m) - l, Math.min(1, y + b + m) - t]; }; // smart/server.js의 wide와 같아야 한다
  async function overview(file) {
    const bitmap = (await sourceCanvas(file)).canvas;
    let g;
    try {
      const [w,h] = fit(bitmap, 896);
      g = canvas(bitmap, w, h);
      const encode = () => g.canvas.toDataURL('image/jpeg', .88).split(',')[1];
      const front = encode();
      g.translate(w, 0); g.scale(-1, 1);
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.drawImage(bitmap, 0, 0, w, h);
      return [front, encode()];
    } finally {
      bitmap.width = bitmap.height = 0;
      if (g) g.canvas.width = g.canvas.height = 0;
    }
  }
  async function cut(file, boxes, flip) {
    const b = (await sourceCanvas(file)).canvas;
    // 조각별 임시 캔버스를 쌓지 않는다. 자르는 위치·크기·JPEG 품질은 동일하다.
    const sheet = el('canvas');
    const g = sheet.getContext('2d');
    const one = ([x, y, w, h], mirror) => {
      const W = Math.max(1, Math.round(w * b.width));
      const H = Math.max(1, Math.round(h * b.height));
      sheet.width = W; sheet.height = H;
      if (mirror) { g.translate(W, 0); g.scale(-1, 1); }
      g.drawImage(b, x*b.width, y*b.height, W, H, 0, 0, W, H);
      return sheet.toDataURL('image/jpeg', 0.92).split(',')[1];
    };
    try {
      const parts = boxes.map(box => one(box, false));
      if (flip) for (const box of boxes) parts.push(one(box, true));
      return parts;
    } finally { sheet.width = sheet.height = b.width = b.height = 0; }
  }
  function think(said) {
    const im = src; got = null; fixed = null;
    const body = { w: im.w, h: im.h, facts: im.facts, request: request.trim(), said, detailed, quick: Boolean(quick()) };
    async function input() {
      if (im.seen && im.seen.visionId === ready?.visionId && Boolean(im.seen.see?.quick) === Boolean(quick())) return { ...body, seen: im.seen };
      if (quick()) return { ...body, cuts: await overview(im.file) };
      const cuts = ready?.cut ? await cut(im.file, [[0, 0, 1, 1], ...CELLS], true) : undefined;
      return cuts ? { ...body, cuts } : { ...body, image: await png(im.file) };
    }
    return call('/think', input(), (type, data, mine) => {
      if (type === 'seen') im.seen = data; else if (type === 'stage' && data === 'think') mine.step = said ? 'plan' : 'intent'; else if (type === 'intent') mine.step = 'plan'; else if (type === 'plan') mine.step = 'write'; else if (type === 'write') mine.step = 'check'; else if (type === 'done' && im === src) { got = { ...data, request: body.request }; lang = 'en'; say(data.reused ? '입력이 같아 이전 분석 결과를 사용했습니다.' : '프롬프트를 다 썼습니다.'); }
      if (type === 'seen' || type === 'done') keep();
    });
  }
  const repair = () => {
    if (mode === 'hand' || lang === 'ko' || !ready || ready?.eye || ready?.mind || spots.some(s => s.on && ['text','protected'].includes(s.kind))) {
      fixed = { partial: Review.localRepair(spots, remark, lang), advice: 'partial', spots: [],
        summary_ko: '선택한 위치로 만든 수정 지시문', why_ko: '영역 좌표와 직접 쓴 요청을 반영했습니다.' };
      which = 'partial'; draw(); keep(); return;
    }
    const body = { spots: spots.filter((s) => s.on).map(({ kind, level, box, why }) => ({ kind, level, box, why })), request: remark, base: got ? compiled(got.prompt, 'en') : '' };
    const boxes = body.spots.slice(0, 6).filter((s) => Array.isArray(s.box) && s.box.length === 4 && s.box.every(Number.isFinite)).map((s) => wide(s.box)); // 서버가 고르는 순서와 같게
    async function input(original, result) {
      if (!ready?.cut) return { ...body, before: await png(original.file), after: await png(result.file) };
      if (!boxes.length) return body;
      const before = await cut(original.file, boxes);
      const after = await cut(result.file, boxes);
      return { ...body, cuts: { before, after } };
    }
    return call('/fix', input(src, out), (type, data, mine) => { if (type === 'stage') mine.step = data === 'look' ? 'look' : 'plan'; else if (type === 'done') { fixed = data; which = data.advice; say('수정 글을 다 썼습니다.'); keep(); } });
  };
  function defaultPhoto() {
    return !!got && got.request === '' && got.plan?.wishes?.length === 0 && got.plan.scope === 'the whole picture';
  }
  const translate = () => { const im = src; lang = 'ko'; return (got.korean || defaultPhoto()) ? (draw(), keep()) : call('/korean', { prompt: got.prompt, plan: { wishes: got.plan.wishes } }, (type, data) => { if (type === 'done' && im === src) { got.korean = data.text; keep(); } }).then(() => { if (!got?.korean) { lang = 'en'; draw(); } }); };
  const pick = (label, now, list) => el('div', { className: 'switch wide', role: 'group', ariaLabel: label }, ...list.map(([id, t, go]) => { const b = button(t, go, ''); b.setAttribute('aria-pressed', String(id === now)); return b; }));

  const copier = (text) => button('프롬프트 복사', async (e) => { try { await navigator.clipboard.writeText(text ?? $('prompt').value); e.target.textContent = '복사했습니다'; $('transferStatus').textContent = '프롬프트를 복사했어요. 대화창에 붙여넣으세요.'; } catch { const t = $('prompt'); if (t.select) t.select(); else { const r = document.createRange(); r.selectNodeContents(t); getSelection().removeAllRanges(); getSelection().addRange(r); } $('alert').textContent = '자동으로 복사하지 못해 글을 선택해 두었습니다. 직접 복사해 주세요.'; } }, 'go');
  const save = (name, data) => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const group = (title, items) => (items.length ? el('div', {}, el('h3', { textContent: title }), el('ul', {}, ...items.map(([a, b]) => el('li', {}, a, b ? el('small', { textContent: b }) : null)))) : null);
  const fold = (title, ...kids) => el('details', {}, el('summary', { textContent: title }), ...kids);
  const PLACE = { left: '왼쪽', right: '오른쪽', upper: '위', top: '위', lower: '아래', bottom: '아래', frame: '이미지 전체' }; const place = (en) => Object.keys(PLACE).filter((w) => en.includes(w)).map((w) => PLACE[w]).join(' ') || '가운데';
  const eun = (w) => { const c = w.trim().slice(-1).charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '은' : '는'; }; // 받침 있으면 ‘은’
  const progress = (steps) => { const at = steps.findIndex(([id]) => id === job.step); return [el('ol', { className: 'steps' }, ...steps.map(([, t], i) => el('li', { className: i === at ? 'on' : '' }, el('i', { textContent: i < at ? '✓' : i === at ? '•' : '' }), t, i === at ? el('small', { id: 'clock', textContent: `${Math.round((Date.now() - job.start) / 1000)}초` }) : null))), el('p', { className: 'hint', textContent: `이 컴퓨터의 AI가 생각합니다.${lang === 'ko' && got ? '' : ' 같은 이미지에서 요청만 바꾸면 분석한 내용을 재사용합니다.'}` }), button('그만두기', () => { job.stop.abort(); job = null; draw(); }, 'text')]; };

  function compiled(text, language) {
    const auto = mode === 'auto';
    const plain = auto
      ? defaultPhoto()
      : hand.light === 'soft' && !hand.window && !hand.exposure && !hand.reflection;
    const coverZones = auto && plain && Review.hasBooks(got?.evidence)
      ? (src.coverZones ??= Covers.predict(src.pixels, CoverNet)) : undefined;
    const prompt = Review.compile(text, target, language, src.facts?.camera, auto ? got?.plan?.scope : undefined,
      { plain, coverZones, evidence: auto ? got?.evidence : [], facts: src.facts });
    if (!locks.length) return prompt;
    const prefix = language === 'ko' ? '보존 영역 (왼쪽 위 기준 x, y, 폭, 높이)' : 'Keep these regions intact (x, y, width, height from top left)';
    return [prompt, prefix, ...locks.map(box => box.map(v => Math.round(v * 1000) / 10 + '%').join(', '))].join('\n');
  }
  function result() {
    const key = target + lang + JSON.stringify(locks);
    const { plan: p } = got;
    const asks = p.conflicts.map((c) => ({ c, at: [c.wish_a, c.wish_b].map((n) => n - 1).find((i) => p.wishes[i].decision === 'ask') })).filter((x) => x.at !== undefined);
    const answer = (i, yes) => think({ purpose_ko: p.purpose_ko, scope: p.scope, vague: p.vague, wishes: p.wishes.map((w, n) => (n === i ? { ...w, decision: yes ? 'apply' : 'drop' } : w)) });
    const found = (got.rounds || []).flatMap((r, i) => r.map((x) => [x.ko, `${i + 1}차 ${x.by === 'ai' ? 'AI 검토' : '규칙 검사'}${x.quote ? `: ${x.quote}` : ''}`])); const sec = (got.log || []).reduce((t, l) => t + l.seconds, 0);
    return [el('p', { className: 'say', textContent: got.quick ? '빠른 분석 · 원본과 좌우 반전본 대조' : (got.reused ? '같은 입력 · 이전 추론 재사용 · ' : 'AI 추론 · ') + p.scene_ko }),
      ...asks.map(({ c, at }) => el('div', { className: 'ask' }, el('p', { textContent: c.question_ko }), el('p', { className: 'hint', textContent: `‘${p.wishes[at].said}’${eun(p.wishes[at].said)} 답을 받을 때까지 프롬프트에 넣지 않았습니다.` }), el('div', { className: 'row' }, button('원본대로 두기', () => answer(at, false)), button('요청대로 바꾸기', () => answer(at, true))))),
      pick('프롬프트 언어', lang, [['en', '영어', () => { lang = 'en'; draw(); keep(); }], ['ko', '한국어', translate]]), el('textarea', { id: 'prompt', lang, spellcheck: false, ariaLabel: '프롬프트. 직접 고칠 수 있습니다', value: got.edit?.[key] ?? compiled((lang === 'ko' ? got.korean : got.prompt) || got.prompt, lang), oninput: (e) => { (got.edit ??= {})[key] = e.target.value; $('revert').hidden = false; later(); } }), copier(), button('고친 글 되돌리기', () => { delete got.edit[key]; draw(); keep(); }, 'text', { id: 'revert', hidden: !got.edit?.[key] }),
      el('p', { className: 'hint', textContent: '원본을 함께 첨부하고 편집 후 구도와 글자를 대조하세요.' }),
      el('div', {}, el('h2', { textContent: '결과 이미지가 나왔나요?' }), el('label', { className: 'choice add' }, el('input', { type: 'file', className: 'sr', id: 'result', accept: 'image/png,image/jpeg,image/webp', onchange: (e) => e.target.files[0] && take(e.target.files[0], 'result') }), '결과 올려서 고치기')),
      got.quick ? fold('분석 근거',
        el('p', { className: 'hint', textContent: '두 화면에서 일치한 항목과 3D 측정값으로 작성했습니다. 작은 글자와 표지는 직접 확인하세요.' }),
        group('공통 관찰과 측정값', got.evidence.filter(e => e.sure).map(e => [e.text, e.where]))) :
      fold('이렇게 판단했습니다', group('이미지에서 추정한 내용', [['공간', 'place'], ['구도', 'camera'], ['배치', 'layout'], ['광원', 'light']].map(([a,b]) => [a, src.seen?.see?.whole?.[b] || '확인 불가'])), el('p', { textContent: p.strategy_ko }),
        group('요구사항', p.wishes.map((w) => [w.said, { apply: got.wishes.find((x) => x.said === w.said)?.done === false ? '반영을 확인하지 못했습니다. 글을 읽어 주세요.' : '반영함', keep: '보존 조건으로 지킴', ask: '답을 기다림', drop: '넣지 않음' }[w.decision]])),
        group('꼭 지킬 것', [...[...p.structure, ...p.things].map((x) => [x.what_ko, x.why_ko])]), group('사실감을 높일 곳', [...p.surfaces, ...p.light].map((x) => [x.what_ko, x.why_ko])),
        group('나오기 쉬운 실수', p.risks.map((x) => [x.what_ko, x.why_ko])), group('확실하지 않은 것', p.unsure.map((x) => [x.what_ko, x.why_ko || '직접 확인해 주세요.'])), 
        fold('자세한 기록', group('3D 이름·태그로 추정', got.evidence.filter(e => e.from === 'label').map(e => [e.text, e.where])), group('이미지 관찰 후보', got.evidence.filter(e => !e.from || e.from === 'image').map((e) => [e.text, e.sure ? '관찰 근거 있음 · 확인 필요' : '확인이 부족해 단정하지 않음'])), group('검토에서 고친 것', [...found, ...got.patched.map((t) => [t, '끝까지 남아 규칙으로 처리함'])]),
        el('p', { className: 'hint', textContent: (got.reused ? '최초 실행 · ' : '') + `${got.log[0].model}로 ${got.log.length}번 추론, ${Math.round(sec)}초` }), button('추론 기록 저장', () => save('추론-기록.json', got), 'text'))),
      button('요구를 바꿔 다시 쓰기', () => { got = null; draw(); keep(); }, 'text')];
  }
  function canApprove() {
    return [0,1,2].every(i => out.signoff[i]) && !spots.some(s => s.on) && !remark.trim() && !out.reading;
  }
  function signoff() {
    const state = out.signoff;
    const names = ['시점과 구조가 원본과 일치함', '가구·서가 배치와 표지·글자를 확인함', '재질·빛이 자연스럽고 왜곡이 없음'];
    const done = button(state.at ? '승인 취소' : '이 결과 승인', () => {
      if (state.at) delete state.at;
      else if (canApprove()) state.at = new Date().toISOString();
      draw(); keep();
    }, 'choice', { id: 'approve', disabled: !state.at && !canApprove() });
    const checks = names.map((name,i) => el('label', { className:'spot' },
      el('input', {type:'checkbox',checked:Boolean(state[i]), disabled:Boolean(state.at), onchange:e=>{
        state[i]=e.target.checked; done.disabled=!canApprove(); keep();
      }}), name));
    return el('div', {}, el('h2', {textContent: state.at ? '직접 승인한 결과' : '최종 확인'}),
      el('p', {className:'hint', textContent: state.at ? '이 브라우저에만 기록했습니다.' : '자동 비교가 놓친 부분을 직접 확인하세요. 고칠 곳이나 메모가 남아 있으면 승인할 수 없습니다.'}),
      ...checks, done, state.at ? button('승인 기록 저장', () => save('결과-확인.json', {
        source:src.name, result:out.file.name, reviewedAt:state.at, reviewed:names,
        camera:src.facts?.camera, comparison: out.shift, candidates:spots, target,
      }), 'text') : null);
  }
  function check() {
    if (!spots) return [el('p', { textContent: '원본과 비교하고 있습니다.' })];
    const text = fixed && fixed[which]; const both = fixed && fixed.partial && fixed.whole;
    if (fixed) return [el('p', { className: 'say', textContent: fixed.summary_ko }), text ? el('p', { textContent: `${fixed.advice === 'whole' ? '처음부터 다시 만들기를 권합니다.' : '그 자리만 고치기를 권합니다.'} ${fixed.why_ko}` }) : null,
      both ? pick('고치는 방법', which, [['partial', '그 자리만 고치기', () => { which = 'partial'; draw(); }], ['whole', '처음부터 다시', () => { which = 'whole'; draw(); }]]) : null, text ? el('textarea', { id: 'prompt', ariaLabel: '수정 프롬프트', value: text, oninput: e => { fixed[which] = e.target.value; later(); } }) : null, text ? copier() : null, text ? el('p', { className: 'hint', textContent: which === 'whole' ? '편집 도구에 원본 이미지만 올리고 붙여 넣으세요. 이번에 생긴 문제를 막는 문장을 더했습니다.' : '편집 도구에 결과 이미지를 첫 번째, 원본을 두 번째로 올리고 붙여 넣으세요. 다른 곳도 조금 바뀔 수 있습니다.' }) : null,
      el('label', {className:'choice add'}, el('input', {type:'file', className:'sr', id:'recheck', accept:'image/png,image/jpeg,image/webp', onchange:e=>{ if (e.target.files[0]) take(e.target.files[0], 'result'); }}), '수정한 결과 비교'),
      group('고칠 자리', fixed.spots.map((s) => [place(s.where), s.ko])), button('다시 고르기', () => { fixed = null; draw(); keep(); }, 'text')].filter(Boolean);
    return [el('p', { className: 'hint', textContent:
        '원본 ' + src.w + '×' + src.h + ' → 결과 ' + out.w + '×' + out.h +
        (out.w < src.w || out.h < src.h ? ' · 해상도 감소' : '') +
        ' · 정합 보정 추정 ' + out.shift.x.toFixed(1) + '%, ' + out.shift.y.toFixed(1) + '% · 배율 변화 ' + out.shift.scale.toFixed(1) + '%' }),
      ready?.vision === 'apple' ? button(out.ocr || '글자 위치와 내용 대조', compareLetters, 'choice', { disabled: !!out.reading || !!out.signoff.at }) : el('small',{textContent:'글자와 로고는 확대해서 직접 대조하세요.'}),
      el('div', {}, el('h2', { textContent: spots.length ? '달라 보이는 곳' : '달라 보이는 곳을 찾지 못했습니다' }), el('p', { className: 'hint', textContent: spots.length ? '픽셀을 재서 찾은 후보입니다. 빛 때문일 수도 있으니 고칠 곳만 골라 주세요.' : '놓친 곳이 있을 수 있습니다. 직접 보고 고칠 점을 적어 주세요.' }),
      ...spots.map((s, i) => el('label', { className: 'spot' }, el('input', { type: 'checkbox', checked: s.on, onchange: (e) => { s.on = e.target.checked; delete out.signoff.at; draw(); keep(); } }), el('span', {}, `${i + 1}. ${Judge.SAY[s.kind] || (s.kind === 'protected' ? '보존 영역 대조' : '글자 또는 위치 재확인')}`, el('small', { textContent: ['protected','text'].includes(s.kind) ? s.why : `확실한 정도: ${Judge.LEVELS[s.level]}` }))))),
      el('label', {}, el('h2', { textContent: '더 고치고 싶은 점' }), el('textarea', { id: 'remark', value: remark, disabled: Boolean(out.signoff.at), placeholder: '예: 창밖 풍경을 없애 줘', oninput: (e) => { remark = e.target.value; later(); $('approve').disabled = !canApprove(); $('fix').disabled = !remark.trim() && !spots.some((s) => s.on); } })),
      button('수정 프롬프트 만들기', repair, 'go', { id: 'fix', disabled: !remark.trim() && !spots.some((s) => s.on) }), signoff(), el('label', {className:'choice add'}, el('input', {
        id:'nextResult', type:'file', className:'sr', accept:'image/png,image/jpeg,image/webp',
        onchange:e=>{ if (e.target.files[0]) take(e.target.files[0], 'result'); }
      }), '새 결과 비교'), button('처음 프롬프트로', () => { URL.revokeObjectURL(out.url); out = null; fixed = null; spots = []; remark = ''; draw(); keep(); }, 'text')];
  }
  function manual() {
    const set = (title, key, list) => el('div', {}, el('h2', { textContent: title }), el('div', { className: 'row' }, ...list.map(([id, t]) => { const b = button(t, () => { hand[key] = id; draw(); keep(); }); b.setAttribute('aria-pressed', String((hand[key] || '') === id)); return b; })));
    const key = target + lang + JSON.stringify([hand, locks]);
    const text = lang === 'ko' ? Review.manualKo(hand) : compose({ images: [{ id: 'a', name: src.name, role: 'source', w: src.w, h: src.h }] }, Object.fromEntries(Object.entries(hand).filter(([, v]) => v)));
    return [el('p', { className: 'hint', textContent: '직접 설정 · AI 이미지 분석 없이 선택한 조건과 보존 영역을 반영합니다.' }), set('빛', 'light', [['soft', '부드러운 낮'], ['overcast', '흐린 날'], ['morning', '아침'], ['dusk', '저녁']]), set('창', 'window', [['', '모름'], ['left', '왼쪽'], ['right', '오른쪽'], ['front', '정면'], ['none', '없음']]), set('밝기', 'exposure', [['', '그대로'], ['brighter', '조금 밝게']]), set('반사', 'reflection', [['', '보통'], ['matte', '적게']]), pick('언어', lang, ['en', 'ko'].map(l => [l, l === 'ko' ? '한국어' : '영어', () => { lang = l; draw(); keep(); }])),
      el('textarea', { id: 'prompt', lang, ariaLabel: '편집 가능한 프롬프트', value: manualEdits[key] ?? compiled(text, lang), oninput: e => { manualEdits[key] = e.target.value; later(); } }),
      copier(), el('label', { className: 'choice add' }, el('input', { id: 'result', type: 'file', className: 'sr', accept: 'image/*', onchange: e => e.target.files[0] && take(e.target.files[0], 'result') }), '결과 이미지 비교')];
  }
  function requestPanel() {
    const selector = ready?.quick ? pick('이미지 분석', detailed ? 'full' : 'quick', [
      ['full', '정밀 분석', () => { detailed = true; draw(); }],
      ['quick', '빠른 분석', () => { detailed = false; draw(); }],
    ]) : null;
    const missing = ready && (ready.eye || ready.mind);
    const warning = missing ? el('div', { className: 'ask' },
      el('p', { textContent: missing }),
      el('div', { className: 'row' }, ready.web ? null : button('다시 확인', check0),
        button('직접 설정으로 하기', () => { mode = 'hand'; draw(); keep(); }))) : null;
    const go = button('프롬프트 만들기', () => think(), 'go', { id: 'go' });
    function refresh() {
      const blocked = ready && (ready.eye || (needsWriter() && ready.mind));
      go.disabled = !src || !ready || Boolean(blocked);
      if (warning) warning.hidden = !blocked;
    }
    const input = el('textarea', { id: 'request', value: request, maxLength: 2000,
      placeholder: '예: 해질녘처럼 따뜻하게. 책장은 절대 바꾸지 마.',
      oninput: e => { request = e.target.value; refresh(); later(); } });
    const hint = quick() ? '비워 두면 이미지 AI만 사용합니다. 요청을 적으면 글쓰기 AI가 이어서 처리합니다.'
      : ready?.quick ? '작은 물체와 글자까지 구역별로 확인합니다. 메모리를 아끼기 위해 이미지 분석과 글쓰기를 차례로 실행합니다.'
      : '평소 말하듯 적으세요. 비워 두면 원본을 그대로 지키며 사진처럼 만듭니다.';
    refresh();
    return [selector, el('label', {}, el('h2', { textContent: '어떤 사진이면 좋을까요?' }), input),
      el('p', { className: 'hint', textContent: hint }), warning, go];
  }
  function draw() {
    $('dimensions').textContent = src ? '원본 ' + src.w + ' × ' + src.h : '';
    $('copyFrame').textContent = out ? '원본 복사' : '사진 복사';
    $('copyResult').hidden = !out;
    $('protect').hidden = Boolean(out || job);
    $('undo').disabled = Boolean(out || job);
    if (out || job) { marking = false; view(); }
    document.querySelectorAll('#mode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode))); $('start').hidden = Boolean(src); $('from3d').hidden = Boolean(src); $('work').hidden = !src;
    if (src && $('before').src !== src.url) $('before').src = src.url; const both = Boolean(out); $('after').hidden = !both; $('slide').hidden = !both; if (both && $('after').src !== out.url) $('after').src = out.url;
    $('boxes').replaceChildren(...(both && spots && !fixed ? spots.map((s, i) => { const b = button('', () => { s.on = !s.on; delete out.signoff.at; draw(); keep(); }, '', { ariaLabel: `${i + 1}번 자리` }); b.setAttribute('aria-pressed', String(s.on)); b.style.cssText = `left:${s.box[0] * 100}%;top:${s.box[1] * 100}%;width:${s.box[2] * 100}%;height:${s.box[3] * 100}%`; b.append(el('span', { textContent: i + 1 })); return b; }) : []));
    const focus = document.activeElement?.id;
    let kids;
    if (out && !job) kids = check();
    else if (mode === 'hand' && !job) kids = src ? manual() : [el('p', { textContent: '이미지를 올리면 빛과 창의 방향을 골라 글을 받을 수 있습니다.' })];
    else if (job) kids = progress(lang === 'ko' && got ? [['look', '한국어로 옮기기']] : out ? [['look', '고른 자리 보기'], ['plan', '무엇이 달라졌는지 판단하고 수정 글 쓰기']] : quick() && !needsWriter() ? [['look', '원본과 좌우 반전본 분석하기']] : STEPS); else if (out) kids = check(); else if (got) kids = result();
    else kids = requestPanel();
    $('target').value = target;
    for (const b of $('mode').querySelectorAll('button')) b.disabled = Boolean(job || out);
    $('target').disabled = Boolean(job || out);
    if (got?.left?.length && !out && mode === 'auto' && !job) kids.unshift(el('p', {className:'ask', textContent:'보존 조건을 다시 확인하세요. ' + got.left.map(x => x.ko).join(' ')}));
    if (src?.facts) kids.unshift(fold('3D 측정 · 수직 화각 ' + src.facts.camera.fov + '°',
      Number.isFinite(src.facts.camera.pitch) ? el('p', {textContent: '시선 각도 ' + src.facts.camera.pitch + '° (수평 0°, 위쪽 +, 아래쪽 −)'}) : null,
      el('p', {textContent: '뷰어 좌표 ' + src.facts.camera.position.map(v => v.toFixed(2)).join(', ')}),
      el('p', {textContent: '축별 소실점 · 왼쪽 위 기준, 화면 밖 포함'}),
      ...(src.facts.camera.vanishing || []).map((point,i) => el('small', { textContent: 'XYZ'[i] + ' · ' + (point ? point.map(n => (n*100).toFixed(1)+'%').join(', ') : '평행') })),
      group('이름·태그 기반 후보', src.facts.things.map(t => [t.kind, t.cells.join(', ') + (t.materials.length ? ' · ' + t.materials.join(', ') : '')])),
      el('p', {className:'hint',textContent:'보이는 면만 집계합니다. 가려진 면과 재질의 실제 종류는 알 수 없습니다.'})));
    $('panel').replaceChildren(...kids.filter(Boolean));
    $('quickCopy').hidden = !$('prompt');
    drawLocks(); if (focus && $(focus)) $(focus).focus({ preventScroll: true });
  }
  async function check0() {
    if (location.protocol === 'file:') {
      ready = {web:true}; mode = 'hand'; $('mode').hidden = true;
      $('start').querySelector('span').textContent = '설치 없이 사진을 올리고 직접 설정으로 프롬프트를 만듭니다. 3D 파일과 자동 추론은 로컬 설치판에서 열어 주세요.';
      draw(); return;
    }
    try { ready = await (await fetch('/ready')).json(); } catch { ready = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? { eye: '프로그램과 연결되지 않았습니다.' } : { eye: '웹 버전에는 이미지 분석과 요청 이해가 없습니다. 내려받아 실행하는 로컬 버전(Mac, Windows)에서 쓸 수 있습니다.', web: true }; } if (ready.web) { mode = 'hand'; $('mode').hidden = true; $('start').querySelector('span').textContent = '빛과 창을 골라 한국어나 영어로 프롬프트를 만듭니다. 이 웹 버전은 AI 분석 없이 동작하고, 이미지는 브라우저 밖으로 나가지 않습니다.'; } draw(); }
  $('clear').onclick = () => { ++revision; manualEdits = {}; $('after').removeAttribute('src'); resetView(); locks = []; job?.stop.abort(); [src, out].forEach((o) => o && URL.revokeObjectURL(o.url)); src = out = job = got = fixed = null; spots = []; request = remark = ''; $('before').removeAttribute('src'); $('alert').textContent = ''; draw(); keep(); };
  $('file').onchange = $('swap').onchange = (e) => { if (e.target.files[0]) take(e.target.files[0]); e.target.value = ''; }; $('mode').onclick = (e) => { if (e.target.dataset.mode) { mode = e.target.dataset.mode; if (mode === 'auto' && !got?.korean && !defaultPhoto()) lang = 'en'; draw(); keep(); } };
  $('target').onchange = e => { target = e.target.value; $('transferStatus').textContent = ''; draw(); keep(); };
  let zoom = 1, dx = 0, dy = 0, drag = null, marking = false;
  const board = $('board');
  const clamp = (v, max = 1) => Math.max(0, Math.min(max, v));
  function view() {
    dx = -clamp(-dx, board.clientWidth * (zoom - 1));
    dy = -clamp(-dy, board.clientHeight * (zoom - 1));
    $('plane').style.transform = 'translate(' + dx + 'px,' + dy + 'px) scale(' + zoom + ')';
    const split = (board.clientWidth * Number($('cut').value) - dx * 100) / (Math.max(1, board.clientWidth) * zoom);
    board.style.setProperty('--split', split + '%');
    $('fit').textContent = Math.round(zoom * 100) + '%';
    board.classList.toggle('zoomed', zoom > 1);
    board.classList.toggle('drawing', marking);
    $('protect').setAttribute('aria-pressed', String(marking));
  }
  function resetView() {
    zoom = 1; dx = dy = 0; drag = null; marking = false; $('cut').value = 50; view();
  }
  function scale(factor) {
    const next = Math.min(8, Math.max(1, zoom * factor));
    dx = (dx - board.clientWidth / 2) * next / zoom + board.clientWidth / 2;
    dy = (dy - board.clientHeight / 2) * next / zoom + board.clientHeight / 2;
    zoom = next; view();
  }
  function drawLocks(boxes = locks) {
    $('undo').hidden = locks.length === 0 || Boolean(out || job);
    $('locks').replaceChildren(...boxes.map(([x,y,w,h]) => {
      const box = el('i');
      Object.assign(box.style, { left: x*100+'%', top: y*100+'%', width: w*100+'%', height: h*100+'%' });
      return box;
    }));
  }
  function changedLocks() {
    marking = false; fixed = null; view(); draw(); keep();
  }
  $('cut').oninput = view;
  $('plus').onclick = () => scale(1.5);
  $('minus').onclick = () => scale(1/1.5);
  $('fit').onclick = resetView;
  $('protect').onclick = () => { marking = !marking; view(); };
  $('undo').onclick = () => { locks.pop(); changedLocks(); };
  new ResizeObserver(view).observe(board);
  const position = e => {
    const r = $('plane').getBoundingClientRect();
    return [clamp((e.clientX - r.left) / r.width), clamp((e.clientY - r.top) / r.height)];
  };
  board.onpointerdown = e => {
    if (!e.isPrimary || (!marking && zoom === 1) || e.target.closest('button')) return;
    board.setPointerCapture(e.pointerId);
    drag = { point: position(e), x: e.clientX - dx, y: e.clientY - dy };
  };
  board.onpointermove = e => {
    if (!drag || !e.isPrimary) return;
    if (!marking) { dx = e.clientX - drag.x; dy = e.clientY - drag.y; view(); return; }
    const [a,b] = drag.point, [x,y] = position(e);
    drag.box = [Math.min(a,x), Math.min(b,y), Math.abs(x-a), Math.abs(y-b)];
    drawLocks([...locks, drag.box]);
  };
  board.onpointerup = e => {
    if (!drag || !e.isPrimary) return;
    if (drag.box && drag.box[2] > .005 && drag.box[3] > .005) { locks.push(drag.box); changedLocks(); }
    drag = null; drawLocks();
  };
  board.onpointercancel = () => { drag = null; drawLocks(); };

  async function compareLetters() {
    const pair = out;
    const read = async data => {
      const response = await fetch('/letters', { method: 'POST', body: JSON.stringify({ image: data }), signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw Error();
      const row = (await response.text()).trim().split('\n').map(line => JSON.parse(line)).find(x => x.type === 'done');
      if (!Array.isArray(row?.data)) throw Error();
      return row.data;
    };
    if (pair.reading) return;
    pair.reading = true;
    try {
      pair.ocr = '글자를 대조하고 있습니다'; draw();
      const cached = src.seen?.see?.texts;
      const before = cached?.some(t => t.box?.[2] < 1) ? cached : await read(await png(src.file));
      const after = await read(await png(pair.file));
      if (pair !== out || fixed || job) return;
      const missing = Review.changedText(before, after);
      pair.ocr = before.length ? '원본 글자 ' + before.length + '곳 중 재확인 ' + missing.length + '곳' : '읽힌 글자 없음 · 직접 대조 필요';
      spots = spots.filter(s => s.kind !== 'text').concat(missing.slice(0, 12).map(t => ({
        kind: 'text', box: t.box, level: 'mid', on: false, why: '글자 인식 또는 위치 차이',
      })));
      keep();
    } catch { pair.ocr = '글자 대조 실패 · 다시 시도'; }
    finally { pair.reading = false; if (out === pair) draw(); }
  }
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); }); addEventListener('dragleave', () => document.body.classList.remove('over')); addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); if (job) return; if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0], src && ($('result') || out) && !job ? 'result' : 'source'); }); addEventListener('paste', (e) => { const f = [...e.clipboardData.files][0]; if (f) { e.preventDefault(); if (job) return; take(f, src && ($('result') || out) && !job ? 'result' : 'source'); } });
  draw(); check0();
  const query = new URLSearchParams(location.search);
  if (query.get('from') === '3d') {
    history.replaceState(null, '', location.pathname);
    Handoff.take(query.get('frame')).then(f => {
      if (revision) return;
      if (!f) throw Error();
      return take(f.file || f, 'source', false, f.facts);
    }).catch(() => { $('alert').textContent = '구도를 불러오지 못했어요. 3D 화면에서 PNG로 저장해 올려 주세요.'; });
  } else restore();
})();
