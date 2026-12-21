// 화면 시안의 동작. 프롬프트는 실제 엔진이 쓰고, 비교 화면의 측정값은 STEP 02 기록(step02/runs/measure.txt)이다.
(() => {
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  const W = 1200; const H = 601;
  const STEPS = ['원본', '지킬 것', '빛과 질감', '프롬프트', '비교'];
  const KINDS = { empty: '빈 곳', glass: '유리', keep: '꼭 지킬 곳' };
  const source = { images: [{ id: 'a', name: '라운지.png', role: 'source', w: 2880, h: 1442, seen: SAMPLE.seen }] };
  const S = { step: 0, reached: 0, pick: {}, marks: [], run: 'C', say: {}, cross: null, focus: null };
  let pixels; const ctx = $('ink').getContext('2d');

  /* 이미지 위 표시: 도면의 해칭처럼 종류마다 다른 빗금을 쓴다 */
  function hatch(kind, dark) {
    const c = el('canvas', { width: 16, height: 16 }); const p = c.getContext('2d'); p.lineWidth = 2; p.strokeStyle = dark ? 'rgb(255 255 255 / .8)' : 'rgb(21 24 28 / .62)'; p.beginPath();
    if (kind !== 'glass') { p.moveTo(-4, 20); p.lineTo(20, -4); p.moveTo(-4, 4); p.lineTo(4, -4); p.moveTo(12, 20); p.lineTo(20, 12); }
    if (kind !== 'empty') { p.moveTo(-4, -4); p.lineTo(20, 20); p.moveTo(12, -4); p.lineTo(20, 4); p.moveTo(-4, 12); p.lineTo(4, 20); }
    p.stroke(); return c;
  }
  function addMark(x, y, kind) {
    const i = y * W + x; const old = S.marks.findIndex((m) => m.on[i]); if (old >= 0) return S.marks[old];
    const r = pickRegion(pixels, x, y); let sx = 0; let sy = 0; let n = 0; let light = 0;
    r.on.forEach((v, j) => { if (v) { sx += j % W; sy += (j / W) | 0; n++; light += pixels.data[j * 4 + 1]; } });
    const m = { kind, on: r.on, share: r.share, x: sx / n, y: sy / n };
    const layer = el('canvas', { width: W, height: H }); const c = layer.getContext('2d'); const mask = c.createImageData(W, H);
    r.on.forEach((v, j) => { if (v) mask.data[j * 4 + 3] = 255; }); m.mask = mask; m.layer = layer; m.dark = light / n < 130; paint(m); S.marks.push(m); return m;
  }
  function paint(m) { const c = m.layer.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.putImageData(m.mask, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = c.createPattern(hatch(m.kind, m.dark), 'repeat'); c.fillRect(0, 0, W, H); }
  function ink() {
    ctx.clearRect(0, 0, W, H); document.querySelectorAll('.tag').forEach((t) => t.remove());
    const shown = S.step === 1 ? S.marks : S.step === 4 && S.focus ? S.marks.filter((m) => m.kind === S.focus) : [];
    if (S.step === 4) { // 비교할 때는 안을 가리지 않도록 테두리만 그린다
      const c = ctx.createImageData(W, H);
      shown.forEach(({ on }) => on.forEach((v, j) => { if (!v) return; const x = j % W; const edge = x < 3 || x > W - 4 || [3, -3, 3 * W, -3 * W].some((d) => !on[j + d]); if (edge) { c.data.set([154, 52, 18, 255], j * 4); } }));
      ctx.putImageData(c, 0, 0); return;
    }
    const seen = {};
    shown.forEach((m) => { ctx.drawImage(m.layer, 0, 0); seen[m.kind] = (seen[m.kind] || 0) + 1; const t = el('span', { className: 'tag', textContent: `${KINDS[m.kind]} ${seen[m.kind]}` }); t.style.left = `${100 * m.x / W}%`; t.style.top = `${100 * m.y / H}%`; $('board').append(t); });
    if (S.cross && S.step === 1) { const [x, y] = S.cross; for (const [color, width] of [['#fff', 5], ['#15181c', 2]]) { ctx.strokeStyle = color; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x - 14, y); ctx.lineTo(x + 14, y); ctx.moveTo(x, y - 14); ctx.lineTo(x, y + 14); ctx.stroke(); } }
  }
  const tap = (x, y) => { const had = S.marks.length; const m = addMark(x, y, 'empty'); S.now = m; $('under').textContent = S.marks.length > had ? '누른 면을 골랐습니다. 옆에서 종류를 바꾸거나 지울 수 있습니다.' : '이미 고른 면입니다.'; draw(); };
  $('ink').addEventListener('click', (e) => { if (S.step !== 1) return; const b = $('ink').getBoundingClientRect(); tap(Math.min(W - 1, Math.floor((e.clientX - b.left) / b.width * W)), Math.min(H - 1, Math.floor((e.clientY - b.top) / b.height * H))); });
  $('ink').addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[e.key]; if (S.step !== 1 || (!d && e.key !== 'Enter')) return;
    e.preventDefault(); S.cross = S.cross || [W / 2, H / 2]; if (d) { S.cross = [Math.min(W - 1, Math.max(0, S.cross[0] + d[0])), Math.min(H - 1, Math.max(0, S.cross[1] + d[1]))]; ink(); } else tap(...S.cross);
  });
  $('ink').addEventListener('blur', () => { S.cross = null; ink(); });

  /* 화면 조각 */
  const button = (text, go, className = 'choice', props = {}) => el('button', { type: 'button', textContent: text, className, onclick: go, ...props });
  const next = (text, to = S.step + 1) => button(text, () => move(to), 'main go');
  function ask(key, title, options, note) {
    const box = el('fieldset', { className: 'ask-one' }, el('legend', { textContent: title }));
    const row = el('div', { className: 'chips' });
    options.forEach(([id, text, off]) => { const b = button(text, () => { S.pick[key] = S.pick[key] === id ? undefined : id; draw(`${key}-${id}`); }, 'choice', { id: `${key}-${id}`, disabled: Boolean(off) }); b.setAttribute('aria-pressed', S.pick[key] === id || (S.pick[key] === undefined && options.base === id)); row.append(b); });
    box.append(row); const say = typeof note === 'function' ? note(S.pick[key]) : note; if (say) box.append(el('p', { className: 'hint', textContent: say })); return box;
  }
  const based = (base, ...options) => Object.assign(options, { base });

  const VIEW = [
    () => [el('h2', { textContent: '모델링 화면을 올려 주세요' }), el('p', { textContent: 'SketchUp에서 저장한 PNG나 JPG 한 장이면 됩니다. 이미지는 이 컴퓨터 밖으로 나가지 않습니다.' }),
      el('p', { textContent: '시안에서는 왼쪽의 라운지 화면이 올라온 것으로 봅니다.' }), next('이 화면으로 시작')],

    () => {
      const marks = el('div', { className: 'marks' }); const seen = {};
      S.marks.forEach((m) => { seen[m.kind] = (seen[m.kind] || 0) + 1; marks.append(button(`${KINDS[m.kind]} ${seen[m.kind]} 지우기`, () => { S.marks.splice(S.marks.indexOf(m), 1); if (S.now === m) S.now = null; draw(); }, 'text')); });
      const first = el('fieldset', { className: 'ask-one' }, el('legend', { textContent: '결과에서도 비어 있어야 하는 곳' }), el('p', { className: 'hint', textContent: '빗금 친 곳이 자동으로 찾은 후보입니다. 틀렸으면 지우고, 빠졌으면 이미지에서 그 면을 누르세요.' }), marks);
      if (S.now && S.marks.includes(S.now)) {
        const row = el('div', { className: 'chips' }); Object.entries(KINDS).forEach(([id, text]) => { const b = button(text, () => { S.now.kind = id; paint(S.now); draw(`kind-${id}`); }, 'choice', { id: `kind-${id}` }); b.setAttribute('aria-pressed', S.now.kind === id); row.append(b); });
        first.append(el('p', { className: 'hint', textContent: '방금 누른 면은 무엇인가요?' }), row);
      }
      const kept = el('ul', { className: 'kept' }); [['카메라와 프레임', '높이, 방향, 잘린 자리'], ['벽, 기둥, 천장, 단차, 문과 창', '위치와 크기, 개수, 나눔'], ['가구와 선반', '자리와 모양, 칸 수'], ['비어 있는 바닥, 선반, 탁자 위', '채우지 않음'], ['조명의 위치', '새 조명을 달지 않음'], ['재질과 색상', '다른 소재로 바꾸지 않음'], ['책 표지, 글자, 로고', '자리와 모양']].forEach(([a, b]) => kept.append(el('li', {}, el('b', { textContent: a }), el('span', { textContent: b }))));
      return [el('h2', { textContent: '원본은 모두 그대로 두라고 요청합니다' }), el('p', { textContent: '아래는 이미지만 보고 정하기 어려운 것입니다. 답하지 않아도 다음으로 갈 수 있습니다.' }), first,
        ask('glass', '유리 너머', based(undefined, ['glass', '비워 두기'], ['free', '바깥 풍경이 생겨도 됨']), (v) => (v === 'glass' ? '비워 두라는 문장을 한 줄 더합니다.' : '원본에는 아무것도 없습니다. ChatGPT가 나무나 거리를 그려 넣는 일이 많습니다.')),
        ask('lamps', '천장에 조명이 있나요?', based(undefined, ['none', '없음'], ['lamps', '있음']), (v) => (v === 'none' ? '결과에 조명이 생기면 비교 단계에서 알려 드립니다.' : '')),
        ask('text', '책 표지나 로고가 원본과 똑같아야 하나요?', based(undefined, ['loose', '비슷하면 됨'], ['exact', '똑같아야 함']), (v) => (v === 'exact' ? '글로는 보장할 수 없습니다. 결과를 받은 뒤 편집 프로그램에서 원본 표지를 그 자리에 덧씌워 주세요.' : '')),
        el('details', { className: 'more' }, el('summary', { textContent: '그대로 두는 일곱 가지 보기' }), kept), next('빛과 질감 고르기')];
    },

    () => {
      const lamp = S.pick.lamps === 'lamps'; if (!lamp && S.pick.light === 'dusk') S.pick.light = undefined;
      return [el('h2', { textContent: '어떤 사진처럼 보이면 좋을까요?' }), el('p', { textContent: '구조와 물건은 건드리지 않고 빛과 표면만 바꿉니다. 그대로 두면 기본값을 씁니다.' }),
        ask('light', '빛', based('soft', ['soft', '부드러운 낮빛'], ['overcast', '흐린 날'], ['morning', '늦은 아침'], ['dusk', '저녁', !lamp]), lamp ? '' : '저녁은 천장에 조명이 있다고 답했을 때 고를 수 있습니다. 없는 조명이 생기지 않게 하기 위해서입니다.'),
        ask('exposure', '밝기', based('same', ['same', '기본'], ['brighter', '조금 밝게'])),
        ask('tone', '색온도', based('neutral', ['neutral', '중성'], ['warm', '조금 따뜻하게'])),
        el('details', { className: 'more', open: S.more, ontoggle(e) { S.more = e.target.open; } }, el('summary', { textContent: '표면과 그림자 세부 조절' }),
          ask('texture', '재질의 질감', based('base', ['quiet', '은은하게'], ['base', '기본'], ['clear', '또렷하게'])),
          ask('reflection', '반사', based('base', ['matte', '줄이기'], ['base', '기본'])),
          ask('shadow', '물건 밑 그림자', based('base', ['gentle', '약하게'], ['base', '기본'])),
          ask('indirect', '구석까지 퍼지는 빛', based('base', ['base', '기본'], ['lifted', '조금 더']))),
        next('프롬프트 만들기')];
    },

    () => {
      const text = compose(source, S.pick); const said = el('span', { textContent: '프롬프트 복사' }); const b = el('button', { type: 'button', className: 'main go' }, said); const note = el('p', { className: 'hint' }); note.setAttribute('role', 'status');
      b.onclick = async () => { try { await navigator.clipboard.writeText(text); note.textContent = '복사했습니다. ChatGPT에 붙여 넣으세요.'; } catch { fold.open = true; getSelection().selectAllChildren(paper); note.textContent = '자동으로 복사하지 못해 글을 선택해 두었습니다. 복사 단축키를 누르세요.'; } };
      const paper = el('div', { className: 'paper', lang: 'en', textContent: text, tabIndex: 0 }); paper.setAttribute('role', 'region'); paper.setAttribute('aria-label', '영문 프롬프트');
      const fold = el('details', { className: 'more' }, el('summary', { textContent: '영문 프롬프트 보기' }), paper);
      return [el('h2', { textContent: 'ChatGPT에 보낼 글이 준비됐습니다' }), b, note,
        el('ol', { className: 'told' }, el('li', { textContent: 'ChatGPT에서 새 채팅을 엽니다.' }), el('li', { textContent: '원본 화면을 첨부하고 복사한 글을 붙여 넣습니다.' }), el('li', { textContent: '받은 이미지를 저장해 여기로 돌아옵니다.' })),
        el('p', { textContent: '이 글은 원본을 그대로 두라는 요청입니다. ChatGPT를 강제로 막지는 못하니, 받은 결과를 다음 단계에서 꼭 확인해 주세요.' }), fold, button('받은 결과 비교하기', () => move(4), 'choice go')];
    },

    () => {
      const bad = S.run === 'D'; const free = S.pick.glass === 'free';
      const rows = [
        ['empty', '비어 있어야 하는 곳', bad ? ['원본에 없던 점이 5개 보입니다. 조명이 생겼는지 보세요.', 1] : ['새로 생긴 것이 보이지 않습니다.'], 'added'],
        ['glass', '유리 너머', free ? ['풍경이 생겨도 된다고 하셔서 확인하지 않습니다.', 0, 1] : bad ? ['원본처럼 비어 있습니다.'] : ['원본에 없던 무늬가 많습니다. 풍경이 생겼는지 보세요.', 1], 'background'],
        ['camera', '구도', bad ? ['크기가 2% 정도 다릅니다. 큰 차이는 아닙니다.'] : ['원본과 겹칩니다.'], 'camera'],
        ['colour', '재질과 색상', ['오른쪽 위 회색 면이 원본보다 밝습니다. 괜찮은지 보세요.', 1], 'color'],
        ['shape', '벽, 기둥, 창틀', ['자동 확인이 정확하지 않아 직접 보셔야 합니다.'], 'shape'],
        ['furniture', '가구와 선반', ['직접 보셔야 합니다. 문 손잡이와 의자 다리를 먼저 보세요.'], 'shape'],
        ['text', '책 표지와 글자', [S.pick.text === 'exact' ? '똑같아야 한다고 하셨습니다. 원본 표지를 덧씌워 주세요.' : '직접 보셔야 합니다.'], 'text'],
      ].sort((a, b) => (b[2][1] || 0) - (a[2][1] || 0));
      const list = el('ul', { className: 'found' });
      rows.forEach(([id, title, [say, look, skip], fix]) => {
        const li = el('li', {}, el('b', { textContent: title }), el('span', { textContent: say, className: look ? 'look' : '' }));
        if (!skip) { const sw = el('div', { className: 'switch' }); sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', title); [['ok', '그대로예요'], ['bad', '달라졌어요']].forEach(([v, t]) => { const b = button(t, () => { S.say[id] = { v, fix }; S.focus = KINDS[id] ? id : null; draw(`say-${id}-${v}`); }, '', { id: `say-${id}-${v}` }); b.setAttribute('aria-pressed', (S.say[id] || {}).v === v); sw.append(b); }); li.append(sw); }
        list.append(li);
      });
      const need = rows.filter((r) => !r[2][2]); const wrong = need.filter((r) => (S.say[r[0]] || {}).v === 'bad'); const left = need.filter((r) => !S.say[r[0]]).length;
      const out = [el('h2', { textContent: '원본과 달라진 곳이 있나요?' }), el('p', { textContent: '먼저 볼 곳을 위에 두었습니다. 자동 확인은 틀릴 수 있어 직접 보고 눌러 주세요.' }), list];
      const end = el('div', { className: 'ask-one' }); end.setAttribute('role', 'status');
      if (wrong.length) {
        const fix = PromptEngine.buildFix({ ...source, request: '' }, [...new Set(wrong.map((r) => S.say[r[0]].fix))]).prompt; const note = el('p', { className: 'hint' });
        end.append(el('h3', { textContent: `${wrong.map((r) => r[1]).join(', ')}만 되돌리는 글` }), el('p', { className: 'hint', textContent: '같은 채팅에 받은 결과와 원본을 순서대로 첨부하고 붙여 넣으세요.' }), button('수정 프롬프트 복사', async () => { try { await navigator.clipboard.writeText(fix); note.textContent = '복사했습니다.'; } catch { note.textContent = '복사하지 못했습니다. 아래 글을 직접 선택해 복사하세요.'; } }, 'main go'), note, el('details', { className: 'more' }, el('summary', { textContent: '영문 보기' }), el('div', { className: 'paper', lang: 'en', textContent: fix, tabIndex: 0 })));
      } else end.append(el('p', { className: 'hint', textContent: left ? `아직 보지 않은 것이 ${left}개 있습니다.` : '모두 원본 그대로입니다. 이 결과를 쓰면 됩니다.' }));
      return [...out, end];
    },
  ];

  function draw(focus) {
    $('steps').replaceChildren(...STEPS.map((t, i) => { const b = button(`${i + 1} ${t}`, () => move(i), '', { disabled: i > S.reached }); if (i === S.step) b.setAttribute('aria-current', 'step'); return el('li', {}, b); }));
    $('panel').replaceChildren(...VIEW[S.step]());
    const last = S.step === 4; $('after').hidden = $('edge').hidden = $('cut-row').hidden = $('demo-result').hidden = !last; if (!last && $('frame').classList.contains('big')) $('big').click(); if (last) $('after').src = `../step02/results/${S.run}.png`;
    $('ink').classList.toggle('pick', S.step === 1); $('ink').tabIndex = S.step === 1 ? 0 : -1;
    ink(); if (focus) { const n = $(focus); if (n) n.focus({ preventScroll: true }); }
  }
  function move(to) { S.step = to; S.reached = Math.max(S.reached, to); S.now = null; $('under').textContent = to === 1 ? '이미지의 면을 누르면 윤곽선까지 한 번에 골라집니다.' : ''; draw(); $('panel').focus({ preventScroll: true }); if (innerWidth <= 1000) scrollTo(0, 0); }
  document.querySelectorAll('[data-run]').forEach((b) => { b.onclick = () => { S.run = b.dataset.run; S.say = {}; S.focus = null; document.querySelectorAll('[data-run]').forEach((o) => o.setAttribute('aria-pressed', o === b)); draw(); }; });
  $('big').onclick = () => { const on = $('frame').classList.toggle('big'); $('big').setAttribute('aria-pressed', on); $('big').textContent = on ? '전체 보기' : '크게 보기'; };
  $('cut').oninput = (e) => $('board').style.setProperty('--cut', `${e.target.value}%`);

  $('before').onload = () => {
    const c = el('canvas', { width: W, height: H }).getContext('2d', { willReadFrequently: true }); c.drawImage($('before'), 0, 0); pixels = c.getImageData(0, 0, W, H);
    pickRegion.suggest(pixels).forEach((r) => addMark(r.x, r.y, 'empty'));
    draw();
  };
  $('before').src = SAMPLE.image;
})();
