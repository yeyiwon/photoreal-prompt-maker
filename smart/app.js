// 자동 추론 화면. 이미지를 올리고 원하는 점을 적으면 서버의 모델이 보고 생각해 글을 쓴다. 직접 설정은 AI 없이 검증된 문장을 고르는 방식이다.
(() => {
  'use strict';
  const { compose, Judge } = window; const $ = (id) => document.getElementById(id); const LONG = 1200;
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids.filter((k) => k !== null && k !== false)); return n; };
  const button = (text, onclick, className = 'choice', props = {}) => el('button', { type: 'button', textContent: text, className, onclick, ...props });
  let src = null; let out = null; let mode = 'auto'; let request = ''; let remark = ''; let job = null; let got = null; let fixed = null; let spots = []; let ready = null; let lang = 'en'; let which = ''; const hand = { light: 'soft' };
  const STEPS = [['look', '이미지 보기'], ['intent', '요구 이해하기'], ['plan', '무엇을 지키고 바꿀지 추론하기'], ['write', '프롬프트 쓰기'], ['check', '모순과 빠진 조건 규칙으로 검사하기']];

  // 마지막 작업을 이 브라우저 안에만 두어, 새로 고치거나 다시 켜도 이어서 본다. 저장하지 못해도 작업은 계속된다
  const store = (how, run) => new Promise((ok) => { const open = indexedDB.open('smart', 1); open.onupgradeneeded = () => open.result.createObjectStore('work'); open.onerror = () => ok(null); open.onsuccess = () => { const t = open.result.transaction('work', how); const r = run(t.objectStore('work')); t.oncomplete = () => { ok(r.result); open.result.close(); }; t.onabort = t.onerror = () => { ok(null); open.result.close(); }; }; }).catch(() => null);
  const keep = () => store('readwrite', (s) => (src ? s.put({ file: src.file, name: src.name, seen: src.seen, result: out?.file || null, request, remark, got, fixed, spots: spots && spots.map(({ kind, level, box, why, on }) => ({ kind, level, box, why, on })), mode }, 'last') : s.delete('last')));
  let timer = 0; const later = () => { clearTimeout(timer); timer = setTimeout(keep, 500); };
  async function restore() {
    const old = await store('readonly', (s) => s.get('last')); if (!old || src) return; await take(old.file, 'source', true); if (!src) return; src.name = old.name; src.seen = old.seen; ({ request, remark, mode } = old);
    got = old.got; if (old.result) { await take(old.result, 'result', true); spots = old.spots || []; } fixed = old.fixed; which = fixed?.advice || ''; draw();
  }
  const canvas = (bitmap, w, h) => { const g = el('canvas', { width: w, height: h }).getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bitmap, 0, 0, w, h); return g; };
  const fit = (b, long) => { const k = Math.min(1, long / Math.max(b.width, b.height)); return [Math.max(1, Math.round(b.width * k)), Math.max(1, Math.round(b.height * k))]; };
  const base64 = (c) => c.canvas.toDataURL('image/png').split(',')[1];
  async function take(file, as, again) {
    $('alert').textContent = ''; let b; try { b = await createImageBitmap(file); } catch { $('alert').textContent = '이 파일은 열 수 없습니다. PNG나 JPG 이미지를 올려 주세요.'; return; }
    if (as === 'result') {
      if (Math.abs(b.width / b.height / (src.w / src.h) - 1) > 0.03) { $('alert').textContent = '이미지 비율이 원본과 달라 자리를 맞춰 비교하지 못했습니다. 같은 비율로 다시 받아 주세요.'; return; }
      const { width: w, height: h } = src.pixels; if (out) URL.revokeObjectURL(out.url); out = { file, url: URL.createObjectURL(file), data: base64(canvas(b, ...fit(b, 2000))), pixels: canvas(b, w, h).getImageData(0, 0, w, h) }; fixed = null; spots = null; if (again) return; draw();
      setTimeout(() => { spots = Judge.judge(src.pixels, out.pixels).items.filter((t) => t.level !== 'low' && t.kind !== 'light').slice(0, 6).map((t) => ({ ...t, on: t.level === 'high' })); say(`달라 보이는 곳 ${spots.length}곳을 찾았습니다.`); draw(); keep(); }, 50); return;
    }
    if (b.width < 64 || b.height < 64) { $('alert').textContent = '이미지가 너무 작습니다. 가로세로 64픽셀보다 큰 이미지를 올려 주세요.'; return; }
    job?.stop.abort(); [src, out].forEach((o) => o && URL.revokeObjectURL(o.url)); const [w, h] = fit(b, LONG);
    src = { file, url: URL.createObjectURL(file), name: file.name || '붙여 넣은 이미지', w: b.width, h: b.height, data: base64(canvas(b, ...fit(b, 2000))), pixels: canvas(b, w, h).getImageData(0, 0, w, h), seen: null }; b.close(); out = null; got = null; fixed = null; spots = []; job = null; if (again) return; draw(); keep();
  }
  const say = (t) => { $('live').textContent = t; };

  // 서버가 단계마다 한 줄씩 보낸다
  async function call(url, body, on) {
    const mine = { stop: new AbortController(), step: 'look', start: Date.now() }; job = mine; $('alert').textContent = ''; draw(); const tick = setInterval(() => { const t = $('clock'); if (t) t.textContent = `${Math.round((Date.now() - mine.start) / 1000)}초`; }, 1000);
    try {
      const r = await fetch(url, { method: 'POST', body: JSON.stringify(await body), signal: mine.stop.signal }); if (!r.ok) throw new Error((await r.json()).problem || '추론을 시작하지 못했습니다.');
      const read = r.body.pipeThrough(new TextDecoderStream()).getReader(); let rest = ''; let done = false;
      for (;;) { const { value, done: end } = await read.read(); if (end) break; rest += value; const lines = rest.split('\n'); rest = lines.pop(); for (const l of lines) { const { type, data } = JSON.parse(l); if (type === 'error') throw new Error(data); if (type === 'done') done = true; on(type, data, mine); if (job === mine && type !== 'done') draw(); } }
      if (!done) throw new Error('추론이 중간에 끊겼습니다. 다시 시도해 주세요.');
    } catch (e) { if (!mine.stop.signal.aborted) $('alert').textContent = /[가-힣]/.test(e.message) ? e.message : '프로그램과 연결이 끊겼습니다. 다시 켜 주세요.'; } finally { clearInterval(tick); if (job === mine) { job = null; draw(); } }
  }
  // Apple 모델이 없는 컴퓨터(Windows 등)는 서버가 이미지를 열지 못해, 브라우저가 칸을 잘라(뒤집은 것까지) 보낸다. smart/eye.js가 받는다
  const CELLS = [0, 1].flatMap((r) => [0, 1, 2].map((c) => [c / 3, r / 2, 1 / 3, 0.5]));
  const wide = ([x, y, a, b]) => { const m = 0.03; const l = Math.max(0, x - m); const t = Math.max(0, y - m); return [l, t, Math.min(1, x + a + m) - l, Math.min(1, y + b + m) - t]; }; // smart/server.js의 wide와 같아야 한다
  async function cut(data, boxes, flip) {
    const b = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const one = ([x, y, w, h], m) => { const W = Math.max(1, Math.round(w * b.width)); const H = Math.max(1, Math.round(h * b.height)); const g = el('canvas', { width: W, height: H }).getContext('2d'); if (m) { g.translate(W, 0); g.scale(-1, 1); } g.drawImage(b, x * b.width, y * b.height, W, H, 0, 0, W, H); return g.canvas.toDataURL('image/jpeg', 0.92).split(',')[1]; };
    const out = [...boxes.map((x) => one(x, false)), ...(flip ? boxes.map((x) => one(x, true)) : [])]; b.close(); return out;
  }
  function think(said) {
    const im = src; got = null; fixed = null; const body = { ...(im.seen ? { seen: im.seen } : { image: im.data }), w: im.w, h: im.h, request, said };
    return call('/think', ready?.cut && !im.seen ? cut(im.data, [[0, 0, 1, 1], ...CELLS], true).then((cuts) => ({ ...body, cuts })) : body, (type, data, mine) => {
      if (type === 'seen') im.seen = data; else if (type === 'stage' && data === 'think') mine.step = said ? 'plan' : 'intent'; else if (type === 'intent') mine.step = 'plan'; else if (type === 'plan') mine.step = 'write'; else if (type === 'write') mine.step = 'check'; else if (type === 'done' && im === src) { got = { ...data, request }; lang = 'en'; say('프롬프트를 다 썼습니다.'); }
      if (type === 'seen' || type === 'done') keep();
    });
  }
  const repair = () => {
    const body = { before: src.data, after: out.data, spots: spots.filter((s) => s.on).map(({ kind, level, box, why }) => ({ kind, level, box, why })), request: remark, base: got?.prompt || '' };
    const boxes = body.spots.slice(0, 6).filter((s) => Array.isArray(s.box) && s.box.length === 4 && s.box.every(Number.isFinite)).map((s) => wide(s.box)); // 서버가 고르는 순서와 같게
    return call('/fix', ready?.cut && boxes.length ? Promise.all([cut(src.data, boxes), cut(out.data, boxes)]).then(([b, a]) => ({ ...body, cuts: { before: b, after: a } })) : body, (type, data, mine) => { if (type === 'stage') mine.step = data === 'look' ? 'look' : 'plan'; else if (type === 'done') { fixed = data; which = data.advice; say('수정 글을 다 썼습니다.'); keep(); } });
  };
  const translate = () => { const im = src; lang = 'ko'; return got.korean ? draw() : call('/korean', { prompt: got.prompt, plan: { wishes: got.plan.wishes } }, (type, data) => { if (type === 'done' && im === src) { got.korean = data.text; keep(); } }).then(() => { if (!got?.korean) { lang = 'en'; draw(); } }); };
  const pick = (label, now, list) => el('div', { className: 'switch wide', role: 'group', ariaLabel: label }, ...list.map(([id, t, go]) => { const b = button(t, go, ''); b.setAttribute('aria-pressed', String(id === now)); return b; }));

  const copier = (text) => button('프롬프트 복사', async (e) => { try { await navigator.clipboard.writeText(text ?? $('prompt').value); e.target.textContent = '복사했습니다'; say('복사했습니다'); } catch { const t = $('prompt'); if (t.select) t.select(); else { const r = document.createRange(); r.selectNodeContents(t); getSelection().removeAllRanges(); getSelection().addRange(r); } $('alert').textContent = '자동으로 복사하지 못해 글을 선택해 두었습니다. 직접 복사해 주세요.'; } }, 'go');
  const save = (name, data) => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' })), download: name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
  const group = (title, items) => (items.length ? el('div', {}, el('h3', { textContent: title }), el('ul', {}, ...items.map(([a, b]) => el('li', {}, a, b ? el('small', { textContent: b }) : null)))) : null);
  const fold = (title, ...kids) => el('details', {}, el('summary', { textContent: title }), ...kids);
  const PLACE = { left: '왼쪽', right: '오른쪽', upper: '위', top: '위', lower: '아래', bottom: '아래', frame: '이미지 전체' }; const place = (en) => Object.keys(PLACE).filter((w) => en.includes(w)).map((w) => PLACE[w]).join(' ') || '가운데';
  const eun = (w) => { const c = w.trim().slice(-1).charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 && c % 28 ? '은' : '는'; }; // 받침 있으면 ‘은’
  const progress = (steps) => { const at = steps.findIndex(([id]) => id === job.step); return [el('ol', { className: 'steps' }, ...steps.map(([, t], i) => el('li', { className: i === at ? 'on' : '' }, el('i', { textContent: i < at ? '✓' : i === at ? '•' : '' }), t, i === at ? el('small', { id: 'clock', textContent: `${Math.round((Date.now() - job.start) / 1000)}초` }) : null))), el('p', { className: 'hint', textContent: `이 컴퓨터의 AI가 생각합니다.${lang === 'ko' && got ? '' : ' 처음 올린 이미지는 1분 남짓, 요구만 바꾸면 30초~1분쯤 걸립니다.'}` }), button('그만두기', () => { job.stop.abort(); job = null; draw(); }, 'text')]; };

  function result() {
    const { plan: p } = got;
    const asks = p.conflicts.map((c) => ({ c, at: [c.wish_a, c.wish_b].map((n) => n - 1).find((i) => p.wishes[i].decision === 'ask') })).filter((x) => x.at !== undefined);
    const answer = (i, yes) => think({ purpose_ko: p.purpose_ko, scope: p.scope, vague: p.vague, wishes: p.wishes.map((w, n) => (n === i ? { ...w, decision: yes ? 'apply' : 'drop' } : w)) });
    const found = got.rounds.flatMap((r, i) => r.map((x) => [x.ko, `${i + 1}차 ${x.by === 'ai' ? 'AI 검토' : '규칙 검사'}${x.quote ? `: ${x.quote}` : ''}`])); const sec = got.log.reduce((t, l) => t + l.seconds, 0);
    return [el('p', { className: 'say', textContent: p.scene_ko }),
      ...asks.map(({ c, at }) => el('div', { className: 'ask' }, el('p', { textContent: c.question_ko }), el('p', { className: 'hint', textContent: `‘${p.wishes[at].said}’${eun(p.wishes[at].said)} 답을 받을 때까지 프롬프트에 넣지 않았습니다.` }), el('div', { className: 'row' }, button('원본대로 두기', () => answer(at, false)), button('요청대로 바꾸기', () => answer(at, true))))),
      pick('프롬프트 언어', lang, [['en', '영어', () => { lang = 'en'; draw(); }], ['ko', '한국어', translate]]), el('textarea', { id: 'prompt', lang, spellcheck: false, ariaLabel: '프롬프트. 직접 고칠 수 있습니다', value: got.edit?.[lang] ?? (lang === 'ko' ? got.korean : got.prompt), oninput: (e) => { (got.edit ??= {})[lang] = e.target.value; $('revert').hidden = false; later(); } }), copier(), button('고친 글 되돌리기', () => { delete got.edit[lang]; draw(); keep(); }, 'text', { id: 'revert', hidden: !got.edit?.[lang] }),
      el('p', { className: 'hint', textContent: lang === 'ko' ? '뜻을 확인하기 위한 한국어 글입니다. 이미지 생성으로 시험한 것은 영어 문장이니, 붙여 넣을 때는 영어를 권합니다.' : 'ChatGPT에 원본 이미지와 함께 붙여 넣으세요. 원본을 지켜 달라고 부탁하는 글이며, 똑같이 나온다고 보장하지는 못합니다.' }),
      el('div', {}, el('h2', { textContent: '결과 이미지가 나왔나요?' }), el('label', { className: 'choice add' }, el('input', { type: 'file', className: 'sr', id: 'result', accept: 'image/png,image/jpeg,image/webp', onchange: (e) => e.target.files[0] && take(e.target.files[0], 'result') }), '결과 올려서 고치기')),
      fold('이렇게 판단했습니다', el('p', { textContent: p.strategy_ko }),
        group('요구사항', p.wishes.map((w) => [w.said, { apply: got.wishes.find((x) => x.said === w.said)?.done === false ? '반영을 확인하지 못했습니다. 글을 읽어 주세요.' : '반영함', keep: '보존 조건으로 지킴', ask: '답을 기다림', drop: '넣지 않음' }[w.decision]])),
        group('꼭 지킬 것', [...[...p.structure, ...p.things].map((x) => [x.what_ko, x.why_ko])]), group('사실감을 높일 곳', [...p.surfaces, ...p.light].map((x) => [x.what_ko, x.why_ko])),
        group('나오기 쉬운 실수', p.risks.map((x) => [x.what_ko, x.why_ko])), group('확실하지 않은 것', p.unsure.map((x) => [x.what_ko, x.why_ko || '직접 확인해 주세요.'])), 
        fold('자세한 기록', group('AI가 이미지에서 본 것', got.evidence.map((e) => [e.text, e.sure ? '여러 번 봐서 확인함' : '확인이 부족해 단정하지 않음'])), group('검토에서 고친 것', [...found, ...got.patched.map((t) => [t, '끝까지 남아 규칙으로 처리함'])]),
        el('p', { className: 'hint', textContent: `${got.log[0].model}로 ${got.log.length}번 추론, ${Math.round(sec)}초` }), button('추론 기록 저장', () => save('추론-기록.json', got), 'text'))),
      button('요구를 바꿔 다시 쓰기', () => { got = null; draw(); keep(); }, 'text')];
  }
  function check() {
    if (!spots) return [el('p', { textContent: '원본과 비교하고 있습니다.' })];
    const text = fixed && fixed[which]; const both = fixed && fixed.partial && fixed.whole;
    if (fixed) return [el('p', { className: 'say', textContent: fixed.summary_ko }), text ? el('p', { textContent: `${fixed.advice === 'whole' ? '처음부터 다시 만들기를 권합니다.' : '그 자리만 고치기를 권합니다.'} ${fixed.why_ko}` }) : null,
      both ? pick('고치는 방법', which, [['partial', '그 자리만 고치기', () => { which = 'partial'; draw(); }], ['whole', '처음부터 다시', () => { which = 'whole'; draw(); }]]) : null, text ? el('pre', { id: 'prompt', tabIndex: 0, lang: 'en', textContent: text }) : null, text ? copier(text) : null, text ? el('p', { className: 'hint', textContent: which === 'whole' ? 'ChatGPT에 원본 이미지만 올리고 붙여 넣으세요. 이번에 생긴 문제를 막는 문장을 더했습니다.' : 'ChatGPT에 결과 이미지를 첫 번째, 원본을 두 번째로 올리고 붙여 넣으세요. 다른 곳도 조금 바뀔 수 있습니다.' }) : null,
      group('고칠 자리', fixed.spots.map((s) => [place(s.where), s.ko])), button('다시 고르기', () => { fixed = null; draw(); keep(); }, 'text')].filter(Boolean);
    return [el('div', {}, el('h2', { textContent: spots.length ? '달라 보이는 곳' : '달라 보이는 곳을 찾지 못했습니다' }), el('p', { className: 'hint', textContent: spots.length ? '픽셀을 재서 찾은 후보입니다. 빛 때문일 수도 있으니 고칠 곳만 골라 주세요.' : '놓친 곳이 있을 수 있습니다. 직접 보고 고칠 점을 적어 주세요.' }),
      ...spots.map((s, i) => el('label', { className: 'spot' }, el('input', { type: 'checkbox', checked: s.on, onchange: (e) => { s.on = e.target.checked; draw(); } }), el('span', {}, `${i + 1}. ${Judge.SAY[s.kind]}`, el('small', { textContent: `확실한 정도: ${Judge.LEVELS[s.level]}` }))))),
      el('label', {}, el('h2', { textContent: '더 고치고 싶은 점' }), el('textarea', { id: 'remark', value: remark, placeholder: '예: 창밖 풍경을 없애 줘', oninput: (e) => { remark = e.target.value; later(); $('fix').disabled = !remark.trim() && !spots.some((s) => s.on); } })),
      button('수정 프롬프트 만들기', repair, 'go', { id: 'fix', disabled: !remark.trim() && !spots.some((s) => s.on) }), button('처음 프롬프트로', () => { out = null; draw(); keep(); }, 'text')];
  }
  function manual() {
    const set = (title, key, list) => el('div', {}, el('h2', { textContent: title }), el('div', { className: 'row' }, ...list.map(([id, t]) => { const b = button(t, () => { hand[key] = id; draw(); }); b.setAttribute('aria-pressed', String((hand[key] || '') === id)); return b; })));
    const text = compose({ images: [{ id: 'a', name: src.name, role: 'source', w: src.w, h: src.h }] }, Object.fromEntries(Object.entries(hand).filter(([, v]) => v)));
    return [el('p', { className: 'hint', textContent: 'AI 추론 없이, 시험에서 가장 안정적이던 문장에 고른 것만 더합니다. 이미지 내용은 반영하지 않습니다.' }), set('빛', 'light', [['soft', '부드러운 낮'], ['overcast', '흐린 날'], ['morning', '아침'], ['dusk', '저녁']]), set('창', 'window', [['', '모름'], ['left', '왼쪽'], ['right', '오른쪽'], ['front', '정면'], ['none', '없음']]), set('밝기', 'exposure', [['', '그대로'], ['brighter', '조금 밝게']]), set('반사', 'reflection', [['', '보통'], ['matte', '적게']]), el('textarea', { id: 'prompt', spellcheck: false, ariaLabel: '프롬프트. 직접 고칠 수 있습니다', value: text }), copier(), el('p', { className: 'hint' }, 'SketchUp 연결, .skp 파일, 참고 이미지는 ', el('a', { href: '../index.html', textContent: '예전 화면' }), '에 있습니다.')];
  }
  function draw() {
    document.querySelectorAll('#mode button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode))); $('start').hidden = Boolean(src); $('from3d').hidden = Boolean(src); $('work').hidden = !src;
    if (src && $('before').src !== src.url) $('before').src = src.url; const both = Boolean(out) && mode === 'auto'; $('after').hidden = !both; $('slide').hidden = !both; if (both && $('after').src !== out.url) $('after').src = out.url;
    $('boxes').replaceChildren(...(both && spots && !fixed ? spots.map((s, i) => { const b = button('', () => { s.on = !s.on; draw(); }, '', { ariaLabel: `${i + 1}번 자리` }); b.setAttribute('aria-pressed', String(s.on)); b.style.cssText = `left:${s.box[0] * 100}%;top:${s.box[1] * 100}%;width:${s.box[2] * 100}%;height:${s.box[3] * 100}%`; b.append(el('span', { textContent: i + 1 })); return b; }) : []));
    const off = ready && (ready.eye || ready.mind); const warn = off ? el('div', { className: 'ask' }, el('p', { textContent: `지금은 AI 추론을 쓸 수 없습니다. ${off}` }), el('div', { className: 'row' }, ready.web ? null : button('다시 확인', check0), button('직접 설정으로 하기', () => { mode = 'hand'; draw(); keep(); }))) : null; const focus = document.activeElement?.id;
    let kids;
    if (mode === 'hand') kids = src ? manual() : [el('p', { textContent: '이미지를 올리면 빛과 창의 방향을 골라 글을 받을 수 있습니다.' })];
    else if (job) kids = progress(lang === 'ko' && got ? [['look', '한국어로 옮기기']] : out ? [['look', '고른 자리 보기'], ['plan', '무엇이 달라졌는지 판단하고 수정 글 쓰기']] : STEPS); else if (out) kids = check(); else if (got) kids = result();
    else kids = [warn, el('label', {}, el('h2', { textContent: '어떤 사진이면 좋을까요?' }), el('textarea', { id: 'request', value: request, maxLength: 2000, placeholder: '예: 해질녘처럼 따뜻하게. 책장은 절대 바꾸지 마.', oninput: (e) => { request = e.target.value; later(); } })), el('p', { className: 'hint', textContent: '평소 말하듯 적으세요. 비워 두면 원본을 그대로 지키며 사진처럼 만듭니다.' }), button('프롬프트 만들기', () => think(), 'go', { id: 'go', disabled: !src || Boolean(off) })].filter(Boolean);
    $('panel').replaceChildren(...kids); if (focus && $(focus)) $(focus).focus({ preventScroll: true });
  }
  async function check0() { try { ready = await (await fetch('/ready')).json(); } catch { ready = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? { eye: '프로그램과 연결되지 않았습니다.' } : { eye: '웹 버전에는 이미지 분석과 요청 이해가 없습니다. 내려받아 실행하는 로컬 버전(Mac, Windows)에서 쓸 수 있습니다.', web: true }; } if (ready.web) { mode = 'hand'; $('mode').hidden = true; $('start').querySelector('span').textContent = '빛과 창을 골라 ChatGPT에 붙여 넣을 영어 프롬프트를 만듭니다. 이 웹 버전은 AI 분석 없이 동작하고, 이미지는 브라우저 밖으로 나가지 않습니다.'; } draw(); }
  $('clear').onclick = () => { job?.stop.abort(); [src, out].forEach((o) => o && URL.revokeObjectURL(o.url)); src = out = job = got = fixed = null; spots = []; request = remark = ''; $('before').removeAttribute('src'); $('alert').textContent = ''; draw(); keep(); };
  $('file').onchange = $('swap').onchange = (e) => { if (e.target.files[0]) take(e.target.files[0]); e.target.value = ''; }; $('mode').onclick = (e) => { if (e.target.dataset.mode) { mode = e.target.dataset.mode; draw(); keep(); } }; $('cut').oninput = (e) => $('board').style.setProperty('--cut', `${e.target.value}%`);
  addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('over'); }); addEventListener('dragleave', () => document.body.classList.remove('over')); addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('over'); if (e.dataTransfer.files[0]) take(e.dataTransfer.files[0]); }); addEventListener('paste', (e) => { const f = [...e.clipboardData.files][0]; if (f) take(f); });
  draw(); check0();
  if (new URLSearchParams(location.search).get('from') === '3d') { history.replaceState(null, '', location.pathname); Handoff.take().then((f) => (f ? take(f) : restore()), restore); } else restore(); // 3D 화면에서 캡처한 구도가 있으면 지난 작업 대신 그것을 연다
})();
