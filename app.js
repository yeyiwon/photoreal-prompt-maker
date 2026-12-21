(function () {
  'use strict';
  const E = globalThis.PromptEngine;
  const L = globalThis.PhotoLibrary;
  const { RULES, VIDEOS, DOCS, CHECKED, MODELS } = globalThis.PhotoRules;
  const $ = (id) => document.getElementById(id);
  const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
  // 앞을 줄여 파일명 끝을 남긴다. bdi가 없으면 '07_서가.png'의 글자 순서가 뒤집힌다.
  const tail = (name) => el('span', { className: 'tail' }, el('bdi', { dir: 'ltr', textContent: name }));

  const state = { request: '', images: [], tool: 'chatgpt', limit: 0, resolution: '', preset: 'auto', scope: 'auto', subject: 'auto', kind: 'auto', locks: {}, region: '', facts: '', placeholderColors: false, view: 0, picks: [], surfaces: {} };
  // 브라우저로 파일만 연 경우에는 앱의 서버가 없다. 이미지를 올려 프롬프트를 만드는 일은 그대로 된다.
  const ALONE = location.protocol === 'file:';
  const NO_APP = '앱이 꺼져 있습니다. 앱을 다시 켜 주세요.';
  const can = { vision: false, skp: false }; // 서버가 알려 준 이 컴퓨터의 기능
  let key = ''; // 사용자가 넣은 OpenAI 키. 이 변수에만 둔다
  let form = 'pro'; // 복사할 형식: pro 전문 프롬프트, line 빠른 한 줄
  let out = null;
  let problem = '';
  let fix = null;

  /* ── 파일 ── */
  const hashOf = (bytes) => { let h = 0x811c9dc5; for (let i = 0; i < bytes.length; i++) h = Math.imul(h ^ bytes[i], 0x01000193); return `${bytes.length}-${h >>> 0}`; };
  const guessRole = (name) => {
    if (!state.images.some((i) => i.role === 'source' || i.role === 'target')) return { role: 'source' };
    return { role: /표지|로고|라벨|cover|logo|label|artwork/i.test(name) ? 'artwork' : 'style', guessed: true };
  };
  async function readImage(file) {
    const bitmap = await createImageBitmap(file);
    const k = Math.min(1, 160 / Math.min(bitmap.width, bitmap.height));
    const c = el('canvas', { width: Math.max(1, Math.round(bitmap.width * k)), height: Math.max(1, Math.round(bitmap.height * k)) });
    c.getContext('2d').drawImage(bitmap, 0, 0, c.width, c.height);
    const info = { w: bitmap.width, h: bitmap.height, thumb: c.toDataURL('image/webp', 0.8) };
    bitmap.close();
    return { ...info, hash: hashOf(new Uint8Array(await file.arrayBuffer())) };
  }
  async function addFiles(list, role, old, extra) {
    if (!extra && (old || !mainImage())) grabbing?.abort(); // 사용자가 다른 이미지를 골랐으면 늦게 온 SketchUp 화면으로 덮지 않는다
    const model = [...list].find((f) => /\.skp$/i.test(f.name));
    if (model) openModel(model);
    const files = [...list].filter((f) => !/\.sk[pb]$/i.test(f.name));
    if (!files.length) return;
    const failed = [];
    $('file-status').textContent = files.length > 3 ? '이미지를 여는 중입니다.' : '';
    for (const file of files) {
      try {
        const info = await readImage(file);
        const im = { id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()), name: file.name, size: file.size, file, note: '', ...info, ...extra, ...(role ? { role } : guessRole(file.name)) };
        const at = state.images.indexOf(old); if (at >= 0) { old.stop?.abort(); state.images.splice(at, 1, im); } else state.images.push(im);
      } catch { failed.push(file.name); }
    }
    $('file-status').textContent = failed.length ? `열 수 없는 파일입니다: ${failed.join(', ')}. PNG, JPG, WebP로 바꿔 주세요.` : '';
    render();
  }

  /* ── SketchUp Desktop: 지금 열린 화면을 받는다. 미리보기, 저장, 분석이 모두 이 파일 하나를 쓴다 ── */
  let grabbing = null;
  function grabSays(text, failed = false) { $('grab-status').textContent = text; $('grab-row').classList.toggle('failed', failed); $('grab-retry').hidden = !failed; }
  async function grab() {
    if (grabbing) return;
    const job = grabbing = new AbortController(); $('grab').setAttribute('aria-disabled', true); grabSays('SketchUp 화면을 캡처하는 중입니다.');
    try {
      const res = await fetch('sketchup', { method: 'POST', signal: job.signal }).catch((e) => { throw e.name === 'AbortError' ? e : new Error(NO_APP); });
      if (!res.ok) { const { state: why, problem: text } = await res.json(); throw new Error(`${{ off: '연결 안 됨', 'no-model': '모델이 열려 있지 않음' }[why] || '캡처 실패'}. ${text}`); }
      const name = decodeURIComponent(res.headers.get('x-model')) || '이름 없는 모델'; const shot = decodeURIComponent(res.headers.get('x-scene')) || '현재 시점';
      const blob = await res.blob();
      if (job.signal.aborted) return;
      const old = state.images.find((i) => i.role === 'source');
      if (locked) { delete state.locks.camera; locked = false; } // 뷰어에서 잠근 시점은 이 화면과 다르다
      await addFiles([new File([blob], `${name} ${shot}.png`.replace(/[\\/:*?"<>|]/g, '-'), { type: 'image/png' })], 'source', old, { live: true, called: old?.live ? old.called : '' });
      const im = state.images.find((i) => i.role === 'source');
      grabSays(`캡처 완료. ${name}, ${shot}, ${im.w}×${im.h}. SketchUp에서 시점을 바꾼 뒤 다시 누르면 새 화면으로 바뀝니다.`);
    } catch (e) {
      if (e.name === 'AbortError') grabSays(''); else grabSays(`${e.message} ${mainImage() ? '이전 캡처는 그대로 있습니다.' : '캡처 이미지를 직접 올려도 됩니다.'}`, true);
    } finally { grabbing = null; $('grab').removeAttribute('aria-disabled'); }
  }
  $('grab').onclick = $('grab-retry').onclick = grab;
  // 브리지가 켜진 것을 확인한 뒤에만 버튼을 보인다. 한 번 보인 뒤에는 끊겨도 남겨 이유를 알린다.
  let bridged = false;
  async function findBridge() {
    const on = await fetch('sketchup').then((r) => r.json()).then((r) => r.ready, () => false);
    $('bridge-state').textContent = on ? '연결됐습니다. 이미지 아래 버튼으로 지금 보이는 시점을 가져옵니다.' : '연결되지 않았습니다. 없어도 캡처 이미지를 올려 쓸 수 있습니다.';
    $('bridge-steps').hidden = on;
    if (on && !bridged) { bridged = true; render(); }
  }

  /* ── 스케치업 파일: 열어서 시점을 정하면 그 화면이 모델링 캡처가 된다 ── */
  let viewer = null; let model = null; let aiming = false; let opening = null; let goal = ''; let candidates = null; let locked = false;
  async function openModel(file) {
    grabbing?.abort();
    const job = opening = { name: file.name, since: Date.now(), step: '읽고 변환하는' };
    const tick = () => { if (opening === job) $('opening').textContent = `${job.name} 파일을 ${job.step} 중입니다. ${Math.round((Date.now() - job.since) / 1000)}초. 큰 파일은 20초쯤 걸립니다.`; };
    const timer = setInterval(tick, 1000); tick(); $('file-status').textContent = ''; render();
    try {
      if (ALONE) throw new Error('브라우저용에서는 스케치업 파일을 열 수 없습니다. 캡처 이미지를 올려 주세요.');
      const res = await fetch('open', { method: 'POST', body: file }).catch(() => { throw new Error(NO_APP); });
      if (!res.ok) throw new Error(`열지 못했습니다. ${(await res.json()).problem || '이 스케치업 파일을 읽지 못했습니다.'}`);
      const data = await res.arrayBuffer();
      if (opening !== job) return;
      job.step = '화면에 올리는'; tick();
      if (!viewer) { viewer = globalThis.Viewer.create($('model-view')); viewer.onchange = renderAim; }
      const got = await viewer.load(data);
      model = { name: file.name, ...got }; aiming = true; goal = ''; candidates = null;
    } catch (e) { if (opening === job) $('file-status').textContent = e.message; } finally { clearInterval(timer); }
    if (opening !== job) return;
    opening = null; render();
    if (aiming) { viewer.redraw(); $('live').textContent = `${model.name} 변환이 끝났습니다.`; }
  }
  const button = (label, pressed, onclick, className = 'choice') => { const b = el('button', { type: 'button', className, textContent: label, onclick }); if (pressed !== null) b.setAttribute('aria-pressed', Boolean(pressed)); return b; };
  // 다시 그려도 같은 자리의 버튼에 포커스를 남긴다.
  function fill(node, kids) { const at = [...node.children].indexOf(document.activeElement); node.replaceChildren(...kids); if (at >= 0) (node.children[Math.min(at, node.children.length - 1)])?.focus({ preventScroll: true }); }
  const percent = (v) => `${Math.round(v * 100)}%`;
  const HELP = { turn: '끌면 돌아갑니다. 휠로 다가가고, Shift를 누른 채 끌면 옮겨집니다.', move: '끌면 화면이 옮겨집니다. Shift를 누른 채 끌면 돌아갑니다.', stand: '설 자리의 바닥을 누르세요. 그 자리에 눈높이로 섭니다.' };
  let settle = 0;
  function renderAim() {
    if (!model || !viewer.camera) return;
    const cam = viewer.camera;
    fill($('modes'), [['turn', '회전'], ['move', '이동'], ['stand', '눈높이로 서기']].map(([m, ko]) => { const b = button(ko, viewer.mode === m, () => { viewer.mode = m; }, ''); b.disabled = viewer.locked; return b; }));
    ['fit', 'level', 'nearer', 'farther'].forEach((k) => { $(k).disabled = viewer.locked; });
    $('undo').disabled = viewer.locked || !viewer.canUndo;
    $('lock').setAttribute('aria-pressed', viewer.locked); $('lock').textContent = viewer.locked ? '잠금 풀기' : '시점 잠금';
    $('model-view').classList.toggle('locked', viewer.locked); $('model-view').classList.toggle('moving', viewer.mode !== 'turn');
    $('aim-help').textContent = viewer.locked ? '시점을 잠갔습니다. 지금 보이는 화면이 그대로 캡처됩니다.' : HELP[viewer.mode];
    const places = [...(model.saved ? [['마지막 저장 화면', model.saved, 0]] : []), ...model.pages.map((p, i) => [p.name, p, i + 1])];
    fill($('scenes'), places.length ? places.map(([name, c, state]) => { const b = button(name, cam.name === name && cam.state === state, () => viewer.go({ ...c, name }, state)); b.disabled = viewer.locked; return b; }) : [el('span', { className: 'hint', textContent: '이 파일에는 저장된 카메라가 없습니다.' })]);
    fill($('goals'), [['layout', '배치 전경', '서가와 가구 위치를 위에서 설명합니다'], ['ceiling', '천장·공간감 강조', '들어섰을 때의 높이와 깊이를 보여줍니다']].map(([id, ko, why]) => { const b = button('', goal === id, () => choose(id)); b.append(ko, el('small', { textContent: why })); return b; }));
    $('tags-section').hidden = !model.tags.length;
    fill($('tags'), model.tags.map((t, i) => { const b = button(t, cam.on.includes(i), () => viewer.toggleTag(i)); b.disabled = viewer.locked; return b; }));
    clearTimeout(settle); settle = setTimeout(advise, 120);
  }
  // 지금 화면을 모델에서 재서 알려 준다.
  function advise() {
    if (!aiming || !viewer.camera) return;
    const m = viewer.measure(); const node = $('advice');
    if (!goal) { node.textContent = ''; return; }
    if (goal === 'layout') { node.textContent = m && m.pitch > -15 ? '배치를 설명하려면 조금 위에서 내려다보는 편이 낫습니다. ‘화면 맞춤’을 누르면 전체가 들어옵니다.' : '바닥과 서가 배치가 잘 읽히는 시점입니다. 천장은 보이지 않아도 됩니다.'; return; }
    if (!m) { node.textContent = '평행 투영이거나 이 브라우저가 측정을 지원하지 않아 천장이 얼마나 보이는지 잴 수 없습니다.'; return; }
    const now = `지금 화면에서 천장 ${percent(m.ceiling)}, 바닥 ${percent(m.floor)}.`;
    const off = model.tags.filter((t, i) => /천장|천정|ceiling/i.test(t) && !viewer.camera.on.includes(i));
    node.textContent = `${now} ${m.ceiling < 0.06 && off.length ? `파일에서 ‘${off.join(', ')}’ 태그가 꺼져 있어 천장이 보이지 않습니다. 아래에서 켤 수 있습니다.`
      : m.ceiling < (m.step ? 0.06 : 0.12) ? `천장이 ${m.ceiling < 0.02 ? '보이지 않습니다' : '조금만 보입니다'}. ‘수평으로 보기’로 내려보는 각도를 낮추거나 뒤로 물러나 다시 잡으세요.`
        : m.floor > 0.35 ? '바닥이 많습니다. 내려보는 각도를 조금 낮추세요.'
          : `${m.step ? '천장 높이가 달라지는 자리가 보입니다.' : '천장 면이 보입니다.'}${m.contact ? ' 기둥과 천장이 닿는 자리도 보입니다.' : ''}`}`;
  }
  function choose(id) {
    goal = goal === id ? '' : id;
    if (goal !== 'ceiling') { $('candidates').hidden = true; renderAim(); return; }
    renderAim();
    if (!candidates) {
      $('advice').textContent = '모델 안에서 천장과 깊이가 잘 보이는 자리를 찾는 중입니다.';
      // 안내가 먼저 그려진 뒤에 찾는다.
      requestAnimationFrame(() => setTimeout(() => {
        candidates = viewer.suggest(model.pages.map((c, i) => ({ c, state: i + 1 })).concat(model.saved ? [{ c: { ...model.saved, name: '마지막 저장 화면' }, state: 0 }] : []));
        renderCandidates(); advise();
      }, 0));
    } else renderCandidates();
  }
  function renderCandidates() {
    const box = $('candidates'); box.hidden = goal !== 'ceiling';
    const on = (c) => c.on.filter((i) => !viewer.camera.on.includes(i)).map((i) => model.tags[i]);
    let k = 0;
    box.replaceChildren(...candidates.map((x) => {
      const name = x.from === 'saved' ? `저장된 시점 ‘${x.name}’` : `찾은 자리 ${++k}${x.door ? ', 출입문 쪽' : ''}`;
      const b = button('', null, () => { if (viewer.locked) { $('advice').textContent = '시점이 잠겨 있습니다. 잠금을 풀고 고르세요.'; return; } viewer.take(x.c); $('model-view').scrollIntoView({ block: 'nearest' }); });
      const tags = on(x.c);
      b.append(el('img', { src: x.image, alt: `${name}에서 본 모델` }), name, el('small', { textContent: `천장 ${percent(x.m.ceiling)}, 바닥 ${percent(x.m.floor)}${x.m.step ? ', 천장 단차 보임' : ''}${x.m.contact ? ', 기둥 윗부분 보임' : ''}${tags.length ? `. ‘${tags.join(', ')}’ 태그를 켭니다` : ''}` }));
      return b;
    }), ...(candidates.length ? [] : [el('p', { className: 'hint', textContent: '천장이 보이는 자리를 찾지 못했습니다. ‘눈높이로 서기’를 누르고 바닥을 골라 직접 잡아 보세요.' })]));
  }
  // 변환하면서 남은 것과 빠진 것을 숨기지 않는다.
  function fileInfo() {
    const { info, pages, textures, unreadable, tags } = model; const lost = info.lostTextures.length + unreadable;
    return [
      `변환을 마쳤습니다. ${info.version ? `SketchUp ${info.version > 2000 || info.version < 13 ? info.version : 2000 + info.version} 파일, ` : ''}장면 ${pages.length}개, 텍스처 ${textures - unreadable}장${tags.length ? `, 꺼진 태그 ${tags.length}개` : ''}.`,
      lost ? `누락된 텍스처가 ${lost}장 있어 그 면은 단색으로 보입니다${info.lostTextures.length ? `: ${info.lostTextures.slice(0, 3).join(', ')}` : ''}.` : '',
      info.untested ? '확인하지 못한 새 버전이라 일부가 다르게 보일 수 있습니다.' : '',
      info.noCamera.length ? `카메라가 저장되지 않은 장면은 목록에서 뺐습니다: ${info.noCamera.join(', ')}.` : '',
      info.notes ? `치수와 글자 ${info.notes}개는 그리지 않습니다.` : '', info.sections ? `단면 ${info.sections}개는 적용하지 않습니다.` : '',
      '그림자, 배경색, 선 스타일은 스케치업 화면과 다릅니다.',
    ].filter(Boolean).join(' ');
  }
  $('undo').onclick = () => viewer.back(); $('fit').onclick = () => viewer.fit(); $('level').onclick = () => viewer.level();
  $('nearer').onclick = () => viewer.zoom(1); $('farther').onclick = () => viewer.zoom(-1); $('lock').onclick = () => { viewer.locked = !viewer.locked; };
  $('shoot').onclick = async () => {
    // 캡처, 측정값, 이름을 같은 순간의 카메라에서 얻는다.
    const cam = viewer.camera; const frame = viewer.measure(); const { above } = viewer; const keep = viewer.locked; const meant = goal;
    viewer.locked = true; let blob; try { blob = await viewer.capture(); } finally { viewer.locked = keep; }
    const shot = cam.name || (meant === 'ceiling' ? '천장 시점' : '직접 잡은 시점');
    const file = new File([blob], `${model.name} ${shot.replace(/[\\/:*?"<>|]/g, '-')}.png`, { type: 'image/png' });
    aiming = false;
    const old = mainImage(); await addFiles([file], 'source', old);
    Object.assign(mainImage(), { fromModel: true, above, frame, shot, on: cam.on.map((i) => model.tags[i]), cam, called: old?.fromModel ? old.called : '' });
    // 잠근 시점은 프롬프트에서도 구도를 고정한다.
    if (keep) state.locks.camera = true; else if (locked) delete state.locks.camera;
    locked = keep;
    state.picks = state.picks.filter((id) => id !== 'ceiling-depth');
    if (meant === 'ceiling') pickPreset('ceiling-depth', true);
    render();
  };
  $('reaim').onclick = () => { aiming = true; render(); viewer.redraw(); };
  $('cancel-aim').onclick = () => { aiming = false; render(); };
  $('save-shot').onclick = () => { const im = mainImage(); const a = el('a', { href: URL.createObjectURL(im.file), download: im.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };

  /* ── 이미지 분석: 키를 넣었으면 OpenAI로, 아니면 이 Mac의 Apple 모델로. 둘 다 없으면 사용자가 고른다 ── */
  async function look(im) {
    if (!key && !can.vision) { im.look = 'none'; return; }
    const mine = key; im.look = 'pending'; im.stop = new AbortController();
    try {
      const bitmap = await createImageBitmap(im.file);
      const k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const c = el('canvas', { width: Math.max(1, Math.round(bitmap.width * k)), height: Math.max(1, Math.round(bitmap.height * k)) });
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bitmap, 0, 0, c.width, c.height);
      let to = 'analyze'; let headers = {}; let body;
      if (mine) {
        const first = c.toDataURL('image/png'); g.setTransform(-1, 0, 0, 1, c.width, 0); g.drawImage(bitmap, 0, 0, c.width, c.height);
        to = 'cloud'; headers = { 'x-openai-key': mine }; body = JSON.stringify({ model: $('cloud-model').value.trim(), images: [first, c.toDataURL('image/png')] });
      } else body = await new Promise((ok) => { c.toBlob(ok, 'image/png'); });
      bitmap.close();
      const res = await fetch(to, { method: 'POST', headers, body, signal: im.stop.signal }).catch((e) => { throw e.name === 'AbortError' ? e : new Error(NO_APP); });
      const data = await res.json();
      if (!res.ok) throw new Error(data.problem || '모델이 이 이미지를 읽지 못했습니다.');
      im.seen = data; im.look = 'done';
    } catch (e) {
      if (e.name === 'AbortError') return;
      im.look = 'failed'; im.why = e.message;
    }
    if (!state.images.includes(im)) return;
    render();
    $('live').textContent = im.look === 'done' ? '이미지 분석이 끝났습니다.' : `이미지를 분석하지 못했습니다. ${im.why}`;
  }
  // 자동 분석이 없을 때 고르는 화면 종류
  const VIEWS = [['room', '실내'], ['outside', '건물 바깥'], ['top', '위에서 내려다본 화면'], ['front', '물건 정면'], ['angle', '물건 비스듬히']];
  function renderHand(base) {
    const set = (hand) => () => { base.hand = hand; render(); };
    fill($('hand-views'), [
      ...VIEWS.map(([id, ko]) => button(ko, base.hand?.view === id, set(base.hand?.view === id ? null : { view: id }))),
      ...(base.hand?.view === 'room' ? [button('천장이 보임', base.hand.ceiling, set({ view: 'room', ceiling: !base.hand.ceiling }))] : []),
    ]);
  }
  let editing = '';
  function renderSeen(base) {
    const { seen, askMaterials } = out.analysis;
    $('hand').hidden = !base || Boolean(base.seen);
    if (base && !base.seen) renderHand(base);
    $('seen').hidden = !seen;
    if (!seen) return;
    const toggle = (key, id) => () => { const l = base[key] || []; base[key] = l.includes(id) ? l.filter((x) => x !== id) : [...l, id]; render(); };
    $('seen-title').textContent = base.seen ? '이미지에서 본 것' : '화면에 보이는 것';
    $('seen-view').textContent = !base.seen ? '꼭 지켜야 할 것을 적으면 프롬프트에 들어갑니다.' : `${seen.viewKo}. ${seen.features.length ? '틀린 항목은 눌러서 고치거나 빼세요.' : '확실한 물체가 없어 구도와 형태만 고정했습니다.'}`;
    fill($('seen-features'), seen.features.map((f) => { const b = button(f.ko, null, () => { editing = editing === f.id ? '' : f.id; render(); if (editing) { $('edit-text').value = f.ko; $('edit-text').focus(); } }); b.classList.toggle('off', !f.on); b.classList.toggle('mine', f.from === 'user'); b.setAttribute('aria-expanded', editing === f.id); return b; }));
    const f = seen.features.find((x) => x.id === editing); $('edit-box').hidden = !f;
    if (f) {
      const own = f.id.startsWith('user-'); const at = Number(f.id.slice(5));
      $('edit-drop').textContent = f.on ? '빼기' : '다시 넣기';
      $('edit-drop').onclick = () => { editing = ''; if (own) { base.added.splice(at, 1); render(); } else toggle('dropped', f.id)(); };
      $('edit-save').onclick = () => { const t = $('edit-text').value.trim(); if (!t) return; editing = ''; if (own) base.added[at] = t; else (base.edited ||= {})[f.id] = t; render(); };
    }
    $('unsure').hidden = !seen.unsure.length;
    fill($('unsure-items'), seen.unsure.map((t) => button(t, null, () => addSeen(t))));
    if (document.activeElement !== $('called')) $('called').value = base.called || '';
    $('unknown').textContent = `이미지만으로 정할 수 없어 단정하지 않은 것: ${seen.unknown.join(', ')}.`;
    $('ask-materials').hidden = !askMaterials.length;
    fill($('materials'), askMaterials.map((m) => button(m.ko, m.on, toggle('materials', m.id))));
  }
  const addSeen = (t) => { const base = mainImage(); if (!t.trim() || !base) return; (base.added ||= []).push(t.trim()); render(); };
  $('add-item').onclick = () => { addSeen($('add-text').value); $('add-text').value = ''; };
  [['add-text', 'add-item'], ['edit-text', 'edit-save']].forEach(([k, b]) => { $(k).onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); $(b).click(); } }; });
  $('called').oninput = (e) => { mainImage().called = e.target.value; render(); };

  /* ── 연출 프리셋 ── */
  let cat = '';
  function pickPreset(id, quiet) {
    const p = L.BY_ID[id];
    if (state.picks.includes(id)) { state.picks = state.picks.filter((x) => x !== id); $('preset-note').textContent = ''; } else {
      const gone = state.picks.filter((x) => L.clashes(L.BY_ID[x], p));
      state.picks = [...state.picks.filter((x) => !gone.includes(x)), id];
      $('preset-note').textContent = gone.length ? `함께 쓸 수 없어 ${gone.map((x) => `‘${L.BY_ID[x].ko}’`).join(', ')}을 뺐습니다.` : '';
    }
    if (!quiet) render();
  }
  function renderPresets() {
    const row = (id) => { const p = L.BY_ID[id]; const b = button(p.ko, state.picks.includes(id), () => pickPreset(id)); b.title = p.does; return b; };
    fill($('preset-chips'), [...state.picks, ...out.suggested].map(row));
    fill($('cats'), [['', '전체'], ...Object.entries(L.CATS)].map(([k, ko]) => button(ko, cat === k, () => { cat = k; renderPresets(); })));
    if (!$('library').open) return;
    const found = L.search($('find').value, cat);
    fill($('library-list'), found.length ? found.map((p) => {
      const b = button('', state.picks.includes(p.id), () => pickPreset(p.id), 'entry'); const clash = L.ITEMS.filter((x) => L.clashes(x, p)).map((x) => x.ko);
      b.append(el('b', { textContent: p.ko }), el('span', { lang: 'en', textContent: p.en }), el('span', { textContent: p.does }),
        el('small', { textContent: [`언제: ${p.when}`, p.area && `영향: ${p.area}`, p.ref && `참고 사진: ${p.ref.shot}`, clash.length && `함께 못 씀: ${clash.slice(0, 4).join(', ')}${clash.length > 4 ? ` 외 ${clash.length - 4}개` : ''}`].filter(Boolean).join('. ') }));
      return el('li', {}, b);
    }) : [el('li', { className: 'hint', textContent: '맞는 프리셋이 없습니다. 다른 낱말로 찾거나 위 입력란에 그대로 적으세요.' })]);
  }
  $('find').oninput = renderPresets; $('library').ontoggle = renderPresets;

  /* ── 복사: 실제로 복사된 뒤에만 성공을 표시한다 ── */
  async function copy(btn, text, node) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const t = el('textarea', { value: text, readOnly: true }); t.style.cssText = 'position:fixed;opacity:0';
      document.body.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); btn.focus();
    }
    const label = btn.querySelector('span') || btn;
    btn.dataset.label = btn.timer ? btn.dataset.label : label.textContent;
    if (!ok && node) getSelection().selectAllChildren(node);
    label.textContent = ok ? '복사했습니다' : '복사가 막혔습니다. 선택된 글을 직접 복사하세요';
    btn.classList.toggle('done', ok);
    $('live').textContent = label.textContent;
    clearTimeout(btn.timer);
    btn.timer = setTimeout(() => { btn.timer = 0; label.textContent = btn.dataset.label; btn.classList.remove('done'); }, ok ? 1800 : 5000);
  }

  /* ── 프롬프트 속 Image N ↔ 첨부 목록 ── */
  function fillPrompt(text) {
    return text.split(/(Images? \d+(?:[–, and]+\d+)*)/).map((part, i) => {
      if (i % 2 === 0) return part;
      const m = el('mark', { textContent: part });
      const nums = part.replace(/(\d+)–(\d+)/g, (_, a, b) => Array.from({ length: b - a + 1 }, (_x, k) => +a + k).join(' ')).match(/\d+/g).map(Number);
      m.onmouseenter = () => nums.forEach((n) => $('attachments').children[n - 1]?.classList.add('lit'));
      m.onmouseleave = () => document.querySelectorAll('.lit').forEach((x) => x.classList.remove('lit'));
      return m;
    });
  }
  function fillSections(node, text) {
    node.replaceChildren(...text.split('\n\n').map((part) => { const [title, ...lines] = part.split('\n'); return el('section', {}, el('h3', { textContent: title }), el('ul', {}, ...lines.map((t) => el('li', {}, ...fillPrompt(t.replace(/^(?:-|\d+\.) /, '')))))); }));
  }

  /* ── 지킬 것 / 바꿀 것 ── */
  const pieces = Object.fromEntries(Object.entries(E.ELEMENTS).map(([id, e]) => {
    const b = el('button', { type: 'button', className: 'piece', textContent: e.ko });
    b.onclick = () => { state.locks[id] = !out.analysis.locks[id]; render(); b.focus({ preventScroll: true }); };
    return [id, el('li', {}, b)];
  }));
  function renderTrays() {
    const lists = { true: $('tray-lock').lastElementChild, false: $('tray-free').lastElementChild };
    Object.entries(pieces).forEach(([id, li]) => {
      const locked = out.analysis.locks[id]; const b = li.firstChild;
      b.setAttribute('aria-pressed', locked);
      b.setAttribute('aria-label', `${E.ELEMENTS[id].ko} 고정`);
      b.toggleAttribute('data-mine', Object.hasOwn(state.locks, id));
      if (li.parentNode !== lists[locked]) lists[locked].append(li);
    });
  }

  /* ── 첨부 목록 ── */
  const ICON = { up: 'M8 12.5v-9M4 7l4-4 4 4', down: 'M8 3.5v9M4 9l4 4 4-4', x: 'm4 4 8 8M12 4l-8 8' };
  const icon = (d, label, onclick, disabled) => { const b = el('button', { type: 'button', className: 'icon', onclick, disabled: Boolean(disabled) }); b.setAttribute('aria-label', label); b.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`; return b; };
  function renderAttachments() {
    const guessed = state.images.filter((i) => i.guessed);
    $('bulk').hidden = guessed.length < 2;
    $('bulk-text').textContent = `역할을 추정한 ${guessed.length}장을 한 번에`;
    $('bulk-role').value = '';
    const listNode = $('attachments');
    const active = document.activeElement; const keep = listNode.contains(active) ? [active.closest('li').dataset.id, active.dataset.k, active.selectionStart] : null;
    listNode.replaceChildren(...state.images.map((im, i) => {
      const move = (d, k) => () => { state.images.splice(i + d, 0, state.images.splice(i, 1)[0]); render(); focusRow(im.id, k); };
      const role = el('select', { className: 'role' }, ...Object.entries(E.ROLES).map(([v, r]) => el('option', { value: v, textContent: r.ko, selected: v === im.role })));
      role.setAttribute('aria-label', `${i + 1}번 이미지 역할`); role.dataset.k = 'role';
      role.onchange = () => { im.role = role.value; im.guessed = false; render(); };
      const up = icon(ICON.up, `${im.name} 위로`, move(-1, 'up'), i === 0); up.dataset.k = 'up';
      const down = icon(ICON.down, `${im.name} 아래로`, move(1, 'down'), i === state.images.length - 1); down.dataset.k = 'down';
      const x = icon(ICON.x, `${im.name} 빼기`, () => { im.stop?.abort(); state.images.splice(i, 1); render(); ($('attachments').children[Math.min(i, state.images.length - 1)]?.querySelector('select') || $('files')).focus(); });
      const name = el('span', { className: 'name', title: im.name }, tail(im.name));
      if (im.guessed) name.prepend(el('span', { className: 'guess', textContent: '추정' }));
      const li = el('li', {}, el('span', { className: 'n', textContent: i + 1 }), el('img', { src: im.thumb, alt: '' }), el('div', { className: 'who' }, role, name), el('div', { className: 'moves' }, up, down, el('span'), x));
      li.dataset.id = im.id;
      if (['material', 'artwork', 'display'].includes(im.role)) {
        const note = el('input', { className: 'note', value: im.note, placeholder: '어디에 쓸지. 예: 왼쪽 진열대' });
        note.setAttribute('aria-label', `${i + 1}번 이미지를 쓸 위치`); note.dataset.k = 'note';
        note.oninput = () => { im.note = note.value; render(); };
        li.append(note);
      }
      return li;
    }));
    if (keep) focusRow(...keep);
  }
  $('bulk-role').append(el('option', { value: '', textContent: '역할 고르기' }), ...Object.entries(E.ROLES).map(([v, r]) => el('option', { value: v, textContent: r.ko })));
  $('bulk-role').onchange = (e) => {
    if (!e.target.value) return;
    state.images.filter((i) => i.guessed).forEach((i) => { i.role = e.target.value; i.guessed = false; });
    render(); $('attachments').querySelector('select').focus();
  };
  function focusRow(id, k, caret) {
    const row = [...$('attachments').children].find((li) => li.dataset.id === id);
    let t = row?.querySelector(`[data-k="${k}"]`);
    if (t?.disabled) t = row.querySelector('.moves button:not(:disabled)');
    t?.focus(); if (caret != null && t?.setSelectionRange) t.setSelectionRange(caret, caret);
  }

  /* ── 추천 ── */
  const links = (docs) => docs.map((d) => el('a', { href: DOCS[d].url, target: '_blank', rel: 'noreferrer', textContent: DOCS[d].title }));
  function renderRecommend() {
    const r = out.recommend;
    $('recommend').replaceChildren('이미지는 본인의 ', el('a', { href: 'https://chatgpt.com/', target: '_blank', rel: 'noreferrer', textContent: 'ChatGPT' }), `에서 만듭니다. 새 채팅에 ${state.images.length > 1 ? '아래 순서대로 이미지를' : '캡처를'} 첨부하고 붙여 넣으세요.${mainImage()?.fromModel || mainImage()?.live ? ' 캡처는 이미지 아래 ‘캡처 저장’에서 받습니다.' : ''}`);
    const guide = [el('p', { textContent: r.reason }), el('p', { textContent: r.usesRegion ? r.region : r.where })];
    if (r.alternative) guide.push(el('p', {}, el('b', { textContent: `영역을 더 엄격하게 지정하려면 ${r.alternative.name}. ` }), r.alternative.why));
    $('model').replaceChildren(el('h3', { textContent: r.name }), ...guide, el('h3', { textContent: 'OpenAI API로 쓰는 경우' }),
      el('p', { className: 'hint', textContent: '아래 ID는 API 호출용입니다. ChatGPT 화면에서 고르는 항목이 아닙니다.' }),
      el('ul', { className: 'plain' }, ...r.api.map((m) => el('li', {}, el('code', { textContent: m.id }), ` ${m.first}. ${m.why}`))),
      el('p', { className: 'rules' }, ...links(['oaiModels', 'oaiGen', ...r.docs])),
      el('h3', { textContent: `구조와 표지가 조금도 달라지면 안 될 때: ${MODELS.render.name}` }), el('p', { textContent: MODELS.render.why }), el('ul', { className: 'plain' }, ...MODELS.render.needs.map((t) => el('li', { textContent: t }))), el('p', { className: 'rules' }, ...links(MODELS.render.docs)),
      el('p', { className: 'hint', textContent: `${CHECKED}에 공식 문서에서 확인했습니다. ${r.plan}` }));
  }
  function renderReferences() {
    $('refs').replaceChildren(...out.references.map((r) => {
      const input = el('input', { type: 'file', accept: 'image/*', onchange: (e) => addFiles(e.target.files, r.role) });
      const add = el('label', { className: 'text add' }, input, '추가'); input.setAttribute('aria-label', `${r.roleKo} 추가`);
      return el('li', {}, el('div', {}, el('b', { textContent: `${r.roleKo}: ` }), r.shot, el('small', { textContent: `이런 조건이 비슷해야 합니다: ${r.match}` }), el('small', { textContent: `쓰는 곳: ${r.controls}` })), add);
    }));
  }

  /* ── 재편집 ── */
  Object.entries(E.FAILURES).forEach(([id, f]) => {
    const b = el('button', { type: 'button', className: 'choice', textContent: f.ko, onclick: () => { problem = problem === id ? '' : id; renderFix(); } });
    b.dataset.id = id; $('problems').append(b);
  });
  function renderFix() {
    [...$('problems').children].forEach((b) => b.setAttribute('aria-pressed', b.dataset.id === problem));
    $('fix-region-label').hidden = !problem || !E.FAILURES[problem].region;
    fix = problem ? E.buildFix(state, [problem], { region: $('fix-region').value }) : null;
    $('fix-result').hidden = !fix;
    if (!fix) return;
    $('fix-line').textContent = fix.line;
    // 같은 역할이 이어지면 한 줄로 묶는다.
    const groups = [];
    fix.attachments.forEach((i) => { const g = groups.at(-1); if (g && g[0].role === i.role) g.push(i); else groups.push([i]); });
    $('fix-attachments').replaceChildren(...groups.map((g) => el('li', {}, el('b', { textContent: E.ranges(g.map((i) => i.n)) }), g[0].id === 'result' ? '방금 받은 결과 이미지' : g.length > 1 ? `${g[0].roleKo} ${g.length}장` : `${g[0].name} (${g[0].roleKo})`)));
    $('fix-tips').replaceChildren(...fix.tips.map((t) => el('li', { textContent: t })));
  }

  /* ── 세부 옵션 ── */
  const table = { subject: E.SUBJECTS, kind: E.KINDS, scope: E.SCOPES };
  const BASIS = { request: '요청에서 인식', seen: '이미지에서 확인', assumed: '요청이나 파일명으로 추정', none: '', user: '직접 선택' };
  function renderOptions() {
    const a = out.analysis;
    Object.entries(table).forEach(([key, t]) => {
      const node = $(key); const mine = state[key] !== 'auto';
      node.replaceChildren(...Object.entries(t).map(([v, o]) => el('option', { value: v, textContent: o.ko })), ...(mine ? [el('option', { value: 'auto', textContent: '자동으로 되돌리기' })] : []));
      node.value = a[key].id;
      node.disabled = key !== 'kind' && a[key].basis === 'user' && !mine;
      $(`${key}-basis`).textContent = node.disabled ? '작업 방식이 정함' : a[key].basis === 'seen' && !mainImage()?.seen ? '고른 화면 종류로 추정' : BASIS[a[key].basis];
    });
  }
  $('preset').append(...Object.entries(E.PRESETS).map(([v, o]) => el('option', { value: v, textContent: o.ko })));
  ['subject', 'kind', 'scope', 'preset'].forEach((k) => { $(k).onchange = (e) => { state[k] = e.target.value; render(); }; });
  ['region', 'facts'].forEach((k) => { $(k).oninput = (e) => { state[k] = e.target.value; render(); }; });
  $('surfaces').lastElementChild.append(...Object.entries(E.SURFACES).map(([k, [, ko]]) => el('label', {}, ko, el('input', { type: 'text', placeholder: { floor: '예: 유광 강화마루', wall: '예: 무광 베이지 페인트', ceiling: '예: 무광 화이트', other: '예: 현재 마감 유지' }[k], oninput: (e) => { state.surfaces[k] = e.target.value; render(); } }))));
  $('placeholder-colors').onchange = (e) => { state.placeholderColors = e.target.checked; render(); };

  const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  function renderInfo() {
    $('rules').replaceChildren(...out.rules.map((id) => {
      const r = RULES[id];
      return el('li', {}, el('b', { textContent: r.title }), el('br'), `${r.solves}를 줄입니다.`, el('br'),
        ...r.video.map(([v, from]) => el('a', { href: `${VIDEOS[v].url}&t=${from}s`, target: '_blank', rel: 'noreferrer', textContent: `영상 ${v} ${clock(from)}` })), ...links(r.docs));
    }));
  }

  /* ── 전체 그리기 ── */
  const mainImage = () => state.images.find((i) => i.role === 'target') || state.images.find((i) => i.role === 'source');
  function render() {
    const base = mainImage();
    if (base && !base.look && !aiming) look(base);
    out = E.build(state);
    const looking = base?.look === 'pending';
    const any = state.images.length > 0; const ready = Boolean(out.line) && !looking && !aiming && !opening; // 시점을 다시 잡는 동안 이전 결과를 보여주지 않는다
    if (base?.look === 'failed') out.notices.unshift({ level: 'warn', text: `이미지를 분석하지 못했습니다. ${base.why} 아래 문장은 이미지 내용 없이 쓴 것입니다.` });
    $('retry').hidden = base?.look !== 'failed';
    $('retry').onclick = () => { base.look = ''; render(); };
    $('sheet').setAttribute('aria-busy', looking);
    $('line-empty').textContent = aiming ? '시점을 정하면 그 화면을 보고 새로 씁니다.' : looking ? '이미지를 보는 중입니다. 10초쯤 걸립니다.' : '캡처를 올리면 ChatGPT에 붙여 넣을 영문 프롬프트가 나옵니다.';
    $('line-empty').classList.toggle('looking', looking);
    document.body.classList.toggle('has-image', any);
    if (ready) { $('line').replaceChildren(...fillPrompt(out.line)); fillSections($('detail'), out.prompt); }
    fill($('forms'), [['pro', '전문 프롬프트'], ['line', '빠른 한 줄']].map(([k, ko]) => button(ko, form === k, () => { form = k; render(); }, '')));
    $('forms').hidden = !ready; $('line').hidden = !ready || form !== 'line'; $('detail').hidden = !ready || form !== 'pro';
    $('line-empty').hidden = ready || (any && !looking && !aiming && !opening); $('copy').disabled = !ready;
    if (!$('copy').timer) $('copy').firstChild.textContent = form === 'pro' ? '전문 프롬프트 복사' : '한 줄 복사';
    $('notices').replaceChildren(...(any && !looking && !aiming ? out.notices.filter((n) => n.level !== 'info') : []).map((n) => el('li', { className: n.level, textContent: n.text })));
    // 이미지가 한 장이면 순서도 역할도 고를 것이 없다.
    $('attach-section').hidden = aiming || state.images.length < 2 && !(any && (state.preset !== 'auto' || out.notices.some((n) => n.level === 'error')));
    $('drop').hidden = any || aiming || Boolean(opening); $('tools').hidden = !base || aiming || Boolean(opening);
    $('model-view').hidden = $('aim').hidden = !aiming || Boolean(opening);
    $('opening').hidden = !opening;
    $('reaim').hidden = !base?.fromModel; $('save-shot').hidden = !base?.fromModel && !base?.live; $('grab-row').hidden = !bridged || aiming || Boolean(opening);
    $('cancel-aim').hidden = !base; $('folds').hidden = !ready;
    if (aiming) { $('file-info').textContent = fileInfo(); renderAim(); }
    $('recommend').hidden = $('fix-section').hidden = !ready;
    $('refs-section').hidden = !ready || !out.references.length;
    renderTrays();
    $('reset-locks').hidden = !Object.keys(state.locks).length;
    const { viewOptions, view } = out.analysis;
    $('views').hidden = !ready || !viewOptions.length;
    $('view-options').replaceChildren(...viewOptions.map((v, i) => {
      const b = el('button', { type: 'button', className: 'choice', onclick: () => { state.view = i; render(); $('view-options').children[i].focus(); } }, v.ko, el('small', { textContent: v.why }));
      b.setAttribute('aria-pressed', v === view); return b;
    }));
    $('presets').hidden = !ready;
    renderSeen(base); if (!ready) $('seen').hidden = $('hand').hidden = true; renderPresets(); renderAttachments(); renderRecommend(); renderReferences(); renderOptions(); renderInfo(); renderFix();
    showPhoto(base); $('photo').hidden = !base || aiming || Boolean(opening);
  }

  let shown = '';
  function showPhoto(im) {
    if ((im?.id || '') === shown) return;
    shown = im?.id || '';
    const photo = $('photo'); photo.hidden = !im;
    if (photo.src) URL.revokeObjectURL(photo.src);
    if (im) { photo.src = URL.createObjectURL(im.file); photo.alt = `작업할 이미지 ${im.name}`; } else photo.removeAttribute('src');
  }

  /* ── 입력 ── */
  $('work').onsubmit = (e) => e.preventDefault();
  $('request').oninput = (e) => { state.request = e.target.value.replace(/\n/g, ' '); render(); };
  $('request').onkeydown = (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (!$('copy').disabled) $('copy').focus(); } };
  $('files').onchange = $('add').onchange = (e) => { addFiles(e.target.files); e.target.value = ''; };
  $('swap').onchange = (e) => { const old = mainImage(); addFiles(e.target.files, old.role, old); e.target.value = ''; };
  $('copy').onclick = () => (form === 'pro' ? copy($('copy'), out.prompt, $('detail')) : copy($('copy'), out.line, $('line')));
  $('copy-fix').onclick = () => copy($('copy-fix'), fix.line, $('fix-line'));
  $('fix-region').oninput = renderFix;
  $('reset-locks').onclick = () => { state.locks = {}; render(); };
  $('save-md').onclick = () => {
    const a = el('a', { href: URL.createObjectURL(new Blob([E.toMarkdown(out)], { type: 'text/markdown' })), download: '실사화-프롬프트.md' });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  let depth = 0;
  const isFiles = (e) => e.dataTransfer?.types.includes('Files');
  addEventListener('dragenter', (e) => { if (isFiles(e)) { depth++; document.body.classList.add('dragging'); } });
  addEventListener('dragleave', (e) => { if (isFiles(e) && --depth <= 0) { depth = 0; document.body.classList.remove('dragging'); } });
  addEventListener('dragover', (e) => { if (e.dataTransfer?.types.includes('Files')) e.preventDefault(); });
  addEventListener('drop', (e) => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); depth = 0; document.body.classList.remove('dragging'); addFiles([...e.dataTransfer.files].filter((f) => f.type.startsWith('image/') || !f.type)); });

  /* ── 이 컴퓨터에서 되는 기능에 맞춘다 ── */
  function renderSetup() {
    $('drop-title').textContent = can.skp ? '캡처 이미지나 스케치업 파일을 놓으세요' : '캡처 이미지를 놓으세요';
    $('drop-note').textContent = `눌러서 골라도 됩니다. ${key ? '분석을 위해 이미지를 OpenAI로 보냅니다.' : '이미지는 이 컴퓨터 밖으로 나가지 않습니다.'}`;
    $('files').accept = $('swap').accept = `image/*${can.skp ? ',.skp' : ''}`;
    $('key-drop').hidden = !key;
    $('vision-state').textContent = key ? '내 OpenAI 키로 분석합니다. 키를 지우기 전까지 올리는 이미지마다 전송됩니다.' : can.vision ? '이 Mac의 Apple 모델로 분석합니다. 이미지를 보내지 않고 요금도 없습니다.' : `꺼져 있습니다. ${can.problem || ''} 없어도 화면 종류를 직접 골라 쓸 수 있습니다.`;
  }
  function useKey(value) {
    key = value; $('key').value = ''; renderSetup();
    const im = mainImage(); if (im) { im.stop?.abort(); im.look = ''; im.seen = null; }
    render();
  }
  $('key-use').onclick = () => { const v = $('key').value.trim(); if (v) useKey(v); else $('key').focus(); };
  $('key-drop').onclick = () => { useKey(''); $('key').focus(); };
  $('key').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); $('key-use').click(); } };
  renderSetup(); render();
  if (!ALONE) {
    $('setup').hidden = false; findBridge(); addEventListener('focus', findBridge);
    fetch('status').then((r) => r.json()).then((s) => {
      Object.assign(can, { vision: s.vision, skp: s.skp, problem: s.problem }); renderSetup();
      const im = mainImage(); if (im?.look === 'none') im.look = ''; // 확인되기 전에 올린 이미지
      render();
    }, () => {});
  }
})();
