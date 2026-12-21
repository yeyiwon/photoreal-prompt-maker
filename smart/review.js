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
  function photographic(text, lang, scope) {
    if (scope && scope !== 'the whole picture') return { text };
    if (/change only its light|only its surfaces|빛만 바꾼다|표면만 실제 재료/.test(text)) return { text };
    const ko = lang === 'ko';
    const neutral = ['Light: soft neutral daylight with no visible source, falling off gradually with distance.',
      '빛: 광원이 보이지 않는 부드럽고 치우치지 않은 낮빛이며, 멀어질수록 서서히 약해진다.'];
    const daylight = neutral.some(line => text.includes(line)) || text.includes('조명은 부드러운 낮빛으로 설정한다.');
    const light = daylight
      ? (ko ? '기존 창이나 개구부가 보이면 그쪽에서 들어온 사광이 바닥과 가구를 가로지르게 한다. 빛이 닿는 면과 그늘의 밝기 차이를 뚜렷하게 하고, 안쪽으로 갈수록 부드럽게 어두워지게 한다.'
        : 'Use directional daylight from existing visible openings where present. Let a broad pool of light rake across the floor and furniture, falling off visibly into shade deeper in the space.')
      : (ko ? '지정한 조명 조건 안에서 광원과의 거리, 표면 각도와 가림에 따라 빛의 세기를 달리한다.'
        : 'Within the requested lighting conditions, vary illumination with distance, surface angle and occlusion.');
    const lead = ko
      ? '원본에서 구도와 설계를 가져오고 빛은 새로 계산한다. 평평한 3D 음영과 기존 그림자를 교체한다. ' + light + ' 그림자는 물체에서 멀어질수록 부드러워지고, 반사광이 그늘의 질감을 드러내게 한다. 밝은 면은 부드럽게 노출을 누르고 어두운 면은 깊이를 살린다.'
      : 'Use the reference for geometry and framing. Rebuild the illumination from scratch. Replace the flat CG shading and baked shadows. ' + light + ' Soften shadows away from contact and let bounced light reveal texture in the shade. Keep deep blacks and a gentle highlight roll-off.';
    const finish = ko
      ? '마감의 고유색은 유지하되 빛에 따른 명암과 반사는 충분히 달라지게 한다. 보이는 재질에만 적용한다. 천은 미세한 직조와 눌린 부분의 주름, 유리는 비스듬히 볼 때 강해지는 실내 반사와 투과, 바닥은 미세한 거칠기 차이로 표현한다. 창밖 지형이나 건물을 지어내지 않는다.'
      : 'Preserve intrinsic finish colours while allowing large differences between lit and shaded surfaces. Where visible, show fine upholstery weave and subtle compression at seams, see-through glass with angle-dependent interior reflections, and subtle variations in floor roughness. Keep the exterior view free of invented scenery or buildings.';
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
    return { text: lines.join('\n'), lead: lead+'\n'+finish };
  }
  function compile(text, target, lang, camera, scope) {
    if (!Object.hasOwn(profiles, target)) throw Error('지원하지 않는 대상입니다.');
    const lock = Number.isFinite(camera?.fov) && camera.fov > 0 && camera.fov < 180
      ? (lang === 'ko' ? '캡처 기준 수직 화각 ' : 'Captured vertical field of view ') + camera.fov + '°.'
      : '';
    const edit = photographic(text,lang,scope);
    text = edit.text;
    const body = target === 'gemini'
      ? text.split(/\n\n/).map(section => section.replace(/^0\d .*\n/, '').replace(/^- /gm, '').replace(/\n/g, ' ')).join('\n\n')
      : text;
    return [profiles[target][lang], edit.lead, [lock, pitchLock(camera?.pitch,lang)].filter(Boolean).join(' '), protect[lang], body].filter(Boolean).join('\n\n');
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
  return { compile, manualKo, changedText, localRepair, regionDelta };
})();
if (typeof module !== 'undefined') module.exports = Review;
