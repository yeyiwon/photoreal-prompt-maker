// Prompt delivery profiles. No image or prompt leaves the browser here.
const Review = (() => {
  const protect = {
    en: 'Where present, lock shelf edges and dividers to their original pixel positions. Treat book covers, lettering and logos as fixed source textures. Preserve their artwork, order, size, tilt and partial occlusion. Relight around the printed areas. Never redraw or sharpen unreadable type.',
    ko: '보이는 책장 모서리와 칸막이는 원본 픽셀 위치에 고정한다. 책 표지와 글자, 로고는 원본 인쇄면 그대로 두고 그림, 순서, 크기, 기울기와 가려진 부분을 유지한다. 인쇄면 주변의 빛만 조정하고 읽히지 않는 글자를 다시 그리거나 선명하게 만들지 않는다.',
  };
  const profiles = {
    chatgpt: {
      en: 'Edit the attached source in place. Match its framing and return one photograph.',
      ko: '첨부한 원본의 구도를 유지해 사진 한 장으로 편집한다.',
    },
    gemini: {
      en: 'Use the uploaded image as the sole visual reference. In this turn apply only the changes described below. Preserve everything else, including the original aspect ratio.',
      ko: '업로드한 한 장을 기준으로 이번 단계에서 아래에 허용된 부분만 수정한다. 원본 비율과 나머지 영역을 유지한다.',
    },
  };
  // Pitch is signed relative to horizontal, not an inference about the room or a lens.
  function pitchLock(pitch, lang) {
    if (!Number.isFinite(pitch) || Math.abs(pitch)>90) return '';
    const ko = lang === 'ko';
    if (pitch === 0) return ko ? '카메라의 수평 시선을 유지한다.' : 'Keep the viewing direction level.';
    const angle = Math.abs(pitch) + '°';
    return ko ? '수평선에서 ' + (pitch<0?'아래':'위') + '로 ' + angle + ' 기울인 시선을 유지한다.'
      : 'Keep the view ' + angle + (pitch<0?' below':' above') + ' horizontal.';
  }
  // Apply only to full edits. Never replace a chosen time, light direction or exposure.
  function photographic(text, lang, scope, context) {
    if (scope && scope !== 'the whole picture') return { text };
    if (/change only its light|only its surfaces|빛만 바꾼다|표면만 실제 재료/.test(text)) return { text };
    const neutral = ['Light: soft neutral daylight with no visible source, falling off gradually with distance.',
      '빛: 광원이 보이지 않는 부드럽고 치우치지 않은 낮빛이며, 멀어질수록 서서히 약해진다.'];
    const daylight = neutral.some(line => text.includes(line)) || text.includes('조명은 부드러운 낮빛으로 설정한다.');
    const lead = photograph(photoPlan(context),lang,daylight);
    const remove = [...neutral,
      'Each part keeps the base colour it has in Image 1; light may only shift it slightly.',
      '각 부분은 이미지 1의 바탕색을 지키며, 빛 때문에 조금만 달라질 수 있다.',
      'Where the material is not evident, keep that colour in a plain matte finish normal for that kind of object. Do not exchange it for a richer material.',
      '재질을 알 수 없으면 그 색 그대로, 그런 물건에 흔한 무광 마감으로 둔다. 더 고급스러운 재료로 바꾸지 않는다.'];
    const lines = text.split('\n').filter(line => {
      const instruction = line.replace(/^- /, '');
      if (remove.includes(instruction)) return false;
      return !daylight || !/\b(?:keeps|preserves|retains) (?:its |the )?(?:leaf shading|baked shadows)\b/i.test(instruction);
    });
    // Keep explicitly chosen exposure, drop the template's conflicting focus instruction.
    const body = lines.map(line => /^- (A calm professional photograph taken on a tripod|삼각대로 찍은 차분한 전문가 사진)/.test(line)
      ? line.replace(', sharp from front to back', '').replace('계조가 살아 있으며, 앞부터 뒤까지 또렷하다', '계조가 살아 있다') : line);
    return { text: body.join('\n'), lead };
  }
  // Compile a fresh photographic brief for the default task. Only repeated image
  // observations can confirm a subject. Labels can cue conditional instructions.
  function photoPlan({ evidence = [], facts } = {}) {
    const seen = evidence.filter(e => e.sure && e.from === 'image');
    const visible = pattern => seen.some(e => pattern.test(e.text));
    const hints = Array.isArray(facts?.things) ? facts.things : [];
    const glass = /\b(?:windows?|glazing|glass panes?)\b/i;
    const singleSide = locations => {
      const sides = new Set(locations.flatMap(s => s.match(/\b(?:left|right|centre|center)\b/g) || []));
      return sides.size === 1 && !sides.has('centre') && !sides.has('center') ? [...sides][0] : '';
    };
    const panes = seen.filter(e => glass.test(e.text) && !/\b(?:no|without|possible|unknown|no visible)\b/i.test(e.text));
    const side = singleSide(panes.map(e => e.where+' '+e.text));
    const labels = hints.filter(t => t.kind === 'glazing');
    const tagged = singleSide(labels.flatMap(t => t.cells || []));
    const has = (pattern,kind) => visible(pattern) || hints.some(t => t.kind===kind && t.share>=.01);
    return {
      side: side && (!labels.length || side===tagged) ? side : '',
      glass: panes.length>0 || labels.length>0,
      paper: has(/\b(?:books?|bookcases?|(?:book)?shel(?:f|ves)|magazines?|covers?)\b/i,'bookshelves'),
      tables: has(/\b(?:tables?|desks?|chairs?|stools?)\b/i,'tables'),
      upholstery: has(/\b(?:sofas?|couches|upholstery|armchairs?|cushions?)\b/i,'sofas'),
      leaves: has(/\b(?:trees?|leaves|plants?|foliage)\b/i,'plants'),
    };
  }

  function photograph(plan, lang, relight = true) {
    const line = (en,ko) => lang === 'ko' ? ko : en;
    const side = line(plan.side,plan.side === 'right' ? '오른쪽' : '왼쪽');
    const light = !relight ? line(
      'Respect the specified light. Vary shadow softness with the distance to the casting object.',
      '지정된 빛을 따르고, 그림자를 드리우는 물체와의 거리에 따라 그림자 가장자리의 부드러움을 달리한다.')
      : plan.side ? line(
        'Use the existing '+side+' glazing as a broad daylight source. Meter for the midtones. Avoid theatrical sunbeams and orange colour grading. Let the brightest part of the glass approach white. The far side receives weaker, warmer light bounced from nearby surfaces.',
        '기존 '+side+' 유리창을 넓은 낮빛 광원으로 쓴다. 과장된 햇살이나 주황색 보정을 피하고 중간 밝기에 노출을 맞춰 유리의 가장 밝은 부분은 흰색에 가까워지게 한다. 반대편에는 주변 표면에서 반사된 따뜻한 빛이 약하게 닿는다.')
      : line(
        'Follow the light direction the reference supports. Use broad, uneven available daylight with soft falloff into recesses. Where no source is visible keep it off camera. Avoid invented shafts of sun or window patterns.',
        '원본에서 확인되는 빛의 방향을 따른다. 넓게 퍼진 자연광이 안쪽으로 갈수록 약해지게 한다. 광원이 보이지 않으면 화면 밖에 둔다. 임의로 햇살 줄기나 창틀 그림자를 만들지 않는다.');
    const detail = [
      plan.tables && line('On visible tables and seats let grazing light pick up fine finish variation, the thickness of an edge and the tiny shadow of a joint. Let occasional hairline wipe marks catch the light at a shallow angle. Keep clear tops bare.', '보이는 상판과 좌판에는 스치는 빛으로 미세한 마감 차이와 판 두께, 접합부의 가는 그림자를 살린다. 비스듬히 빛을 받는 부분에만 닦은 흔적이 희미하게 보인다. 빈 상판은 비워 둔다.'),
      plan.paper && line('Let the thickness of existing paper show only at its edges, without changing ink. Let each shelf lip cast a narrow shadow that widens with distance.', '원래 인쇄를 유지하며 종이 모서리에서만 얇은 두께를 드러낸다. 선반 모서리의 가는 그림자는 멀어지며 퍼진다.'),
      plan.upholstery && line('Where upholstered, show the soft change of tension at seams, with fibres resolving only close to camera.', '천으로 된 부분은 봉제선 옆의 부드러운 장력 변화를 살리고 가까운 곳에서만 섬유가 보이게 한다.'),
      plan.glass && line('In existing glass, reflect only the faint shapes already in the room, strongest at oblique angles. Retain the original view beyond the glass with no added detail.', '유리에는 기존 실내의 형태만 희미하게 반사되고 비스듬한 각도에서 반사가 가장 강해진다. 유리 너머는 세부를 추가하지 않고 원본대로 둔다.'),
      plan.leaves && line('Let backlit leaves transmit light selectively, with overlaps darkening naturally.', '역광을 받은 잎은 부분적으로 빛이 통하고 겹친 곳은 자연스럽게 어둡게 한다.'),
    ].filter(Boolean);
    return [
      line('Make this read as an ordinary on-site architectural photograph in available light. Replace the computer shading inside the fixed outlines. Preserve the actual pale or dark tones of each finish. Give surfaces a low-key, uneven response to light, with barely perceptible handling marks only where hands touch.',
        '자연광에서 촬영한 일상의 건축 현장 사진처럼 만든다. 고정된 윤곽 안쪽의 인공 음영을 교체한다. 밝고 어두운 각 마감의 고유색을 지킨다. 빛에 따른 미세한 표면 차이를 살리고 손이 닿는 곳에만 희미한 사용감을 남긴다.'),
      light+' '+line('Use a single exposure. Allow quiet shadows, small reflected colour shifts and smooth highlights without HDR halos. Ground every contact without dark outlines.',
        '한 번의 노출처럼 그늘을 무리하게 밝히지 않고, 미세한 반사색과 부드러운 밝은 계조를 남긴다. 닿는 곳은 선을 두르지 않고 접촉 그림자로 붙인다.'),
      detail.join(' ') || line('Show fine differences in surface roughness through reflected light at grazing angles. Retain the existing finish and scale.', '마감과 실제 크기를 유지하며 비스듬한 반사광으로 미세한 거칠기 차이를 드러낸다.'),
      line('Resolve fine texture near the focus plane. Let distant detail soften slightly through real optics. Preserve straight lines and natural contrast without artificial blur, excessive sharpening, repeating texture or a uniform noise overlay.',
        '초점면에서는 질감이 보이고 멀어지면 세부 대비만 자연스럽게 낮아진다. 직선은 유지한다. 인위적 흐림, 과한 선명도, 반복 무늬와 균일한 노이즈 효과를 피한다.'),
    ].filter(Boolean).join('\n\n');
  }

  // Shelf labels alone (or an isolated patch of texture) do not establish printed content.
  function hasBooks(evidence) {
    return evidence?.some(e => e.sure && e.from === 'image' &&
      /\b(books?|book covers?|magazines?)\b/i.test(e.text) &&
      !/\b(no|without|possible|unknown|empty|not|cannot|uncertain)\b/i.test(e.text));
  }
  function coverNote(ids, lang) {
    const names = lang === 'ko'
      ? ['왼쪽 위','가운데 위','오른쪽 위','왼쪽 중간','정중앙','오른쪽 중간','왼쪽 아래','가운데 아래','오른쪽 아래']
      : ['upper left','upper center','upper right','middle left','center','middle right','lower left','lower center','lower right'];
    const zones = ids?.filter(i=>Number.isInteger(i) && i>=0 && i<9).slice(0,2).map(i=>names[i]);
    if (!zones?.length) return '';
    return lang === 'ko'
      ? '특히 ' + zones.join(', ') + ' 영역에 이미 인쇄된 부분이 있다면 원본과 대조해 그대로 둔다. 빈 칸은 비워 둔다.'
      : 'Double-check any existing print in the ' + zones.join(' and ') + ' against Image 1. Keep empty slots empty.';
  }
  function compile(text, target, lang, camera, scope, context) {
    if (!Object.hasOwn(profiles, target)) throw Error('지원하지 않는 대상입니다.');
    const lock = Number.isFinite(camera?.fov) && camera.fov > 0 && camera.fov < 180
      ? (lang === 'ko' ? '캡처 기준 수직 화각 ' : 'Captured vertical field of view ') + camera.fov + '°.'
      : '';
    const framing = [lock, pitchLock(camera?.pitch,lang)].filter(Boolean).join(' ');
    const whole = !scope || scope === 'the whole picture';
    if (whole && context?.plain === true) {
      const plan = photoPlan(context);
      const ko = lang === 'ko';
      const limits = ko
        ? '원본 위에 정확히 겹쳐지는 편집을 한다. 원본 테두리 네 변, 비율, 소실점, 모든 가구의 실루엣과 접점, 겹침과 잘린 물체를 그대로 둔다. 추가, 이동, 삭제, 확대, 원근 보정 금지. 빈 곳과 창밖은 원래대로 비워 둔다. 천장·풍경·창문·조명·사람을 만들어 넣지 않는다.'
        : 'Keep the edit registered to Image 1 as if laid directly over it. Match all four borders, aspect ratio, vanishing points, furniture silhouettes, joints, overlaps and cropped objects pixel for pixel. No zoom, perspective correction, additions, deletions or moves. Leave blank areas and empty views through glass blank. No new ceiling, exterior scenery, windows, lamps or people.';
      const ink = plan.paper ? (ko
        ? '인쇄된 부분은 편집 대상에서 제외한다. 선반 안쪽의 빛과 접촉 그림자만 바꾼다.'
        : 'Exclude printed faces from the edit. Change light and contact shadows on the shelf around them.') : '';
      const note = plan.paper && hasBooks(context.evidence) ? coverNote(context.coverZones,lang) : '';
      const verify = ko ? '마지막으로 원본과 겹쳐 모서리나 표지 위치가 어긋났다면 원본에 맞춘다. 설명 없이 사진 한 장만 출력한다.'
        : 'Before returning one photo, overlay against Image 1 mentally and restore any shifted corners, cover images or shelf lines. No captions.';
      return [profiles[target][lang], framing, limits, protect[lang], ink, note, photograph(plan,lang), verify].filter(Boolean).join('\n\n');
    }
    const edit = photographic(text,lang,scope,context);
    text = edit.text;
    const body = target === 'gemini'
      ? text.split(/\n\n/).map(section => section.replace(/^0\d .*\n/, '').replace(/^- /gm, '').replace(/\n/g, ' ')).join('\n\n')
      : text;
    return [profiles[target][lang], edit.lead, framing, protect[lang], body].filter(Boolean).join('\n\n');
  }
  function manualKo(settings) {
    const light = { soft: '부드러운 낮빛', overcast: '흐린 날의 확산광', morning: '아침빛', dusk: '해질녘 빛' };
    const side = { left: '왼쪽', right: '오른쪽', front: '정면' };
    return [
      '원본의 시점, 원근, 경계선, 구조와 여백을 고정한다. 가구와 사물의 수, 위치, 크기와 방향을 유지한다. 물체를 추가하거나 지우지 않는다.',
      '표면의 기본색을 유지하며 이음새, 미세한 질감과 접촉 그림자만 자연스럽게 표현한다.',
      '조명은 ' + light[settings.light] + '으로 설정한다.',
      side[settings.window] ? side[settings.window] + ' 기존 창에서 빛이 들어오게 한다.' : '창이나 새로운 광원을 만들지 않는다.',
      settings.reflection === 'matte' && '반사를 줄인다.',
      settings.exposure === 'brighter' && '밝기를 조금 높인다.',
      '사진의 비율과 프레임이 원본과 일치하는지 확인한다.',
    ].filter(Boolean).join(' ');
  }

  // OCR differences only flag candidates. Match by location as repeated titles are common.
  function changedText(before, after) {
    const normal = s => s.normalize('NFC').replace(/\s+/g, '');
    return before.filter(({text, box}) => box[2] < 1 && !after.some(b =>
      normal(text) === normal(b.text) &&
      Math.hypot(box[0] - b.box[0], box[1] - b.box[1]) < 0.04));
  }
  function localRepair(spots, note, lang) {
    const ko = lang === 'ko';
    const regions = spots.filter(s => s.on).map(s => {
      const area = s.box.map(x => Math.round(x * 1000) / 10 + '%').join(', ');
      const actions = {
        camera: ['Match the original framing and perspective', '원래 구도와 원근을 복원'],
        color: ['Restore the base colour and material', '기본색과 재질을 복원'],
        dots: ['Remove added marks or lights', '추가된 점이나 조명을 제거'],
        born: ['Remove additions', '추가된 물체를 제거'],
        lost: ['Restore missing objects in place', '사라진 물체와 자리를 복원'],
        protected: ['Restore the exact original content of this protected area', '보존 영역의 내용을 원본 그대로 복원'],
        text: ['Restore the exact original artwork and type', '원래의 그림과 글자를 복원'],
        line: ['Reinstate original edges and spacing', '구조선과 간격을 복원'],
      };
      return '- ' + (actions[s.kind] || actions.line)[ko ? 1 : 0] + ' (' + area + ')';
    });
    return [ko ? '첫 번째 결과 이미지를 수정한다. 두 번째 원본에서 아래 영역만 복원한다. 좌표는 왼쪽 위 기준 x, y, 폭, 높이 순서다.' :
      'Edit image 1 (result). Use image 2 (source) to restore only the listed areas. Boxes are x, y, width, height from top left.',
      ...regions, note.trim(), ko ? '나머지 부분의 빛과 질감, 배치를 유지한다.' : 'Keep all other lighting, finishes and placement unchanged.'].filter(Boolean).join('\n');
  }
  // 사용자 지정 영역 안에서 위치가 그대로인 픽셀의 차이를 측정한다.
  // 실사화에 따른 조명 변화도 포함되므로 결과 판정에 쓰지 않는다.
  function regionDelta(a, b, box) {
    const {width, height} = a;
    const [x, y, w, h] = box;
    const right = Math.min(width, Math.ceil((x+w)*width));
    const bottom = Math.min(height, Math.ceil((y+h)*height));
    let sum = 0, n = 0;
    for (let j=Math.max(0,Math.floor(y*height)); j<bottom; j++) {
      for (let i=Math.max(0,Math.floor(x*width)); i<right; i++) {
        const at = (j*width+i)*4;
        for (let c=at; c<at+3; c++) sum += Math.abs(a.data[c]-b.data[c]);
        n++;
      }
    }
    return n ? Math.round(sum/(3*n)) : null;
  }
  return { compile, hasBooks, manualKo, changedText, localRepair, regionDelta };
})();
if (typeof module !== 'undefined') module.exports = Review;
