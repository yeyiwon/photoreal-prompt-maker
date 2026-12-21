// 사진 설정 → 프롬프트. 모든 선택이 기본이면 STEP 02에서 시험한 C와 글자까지 같다.
// 조절은 05, 06, 07에만 들어간다. 조명기구를 켜거나 유리 너머를 비울 때만 02와 04에 보존 문장이 더해진다.
(function (root) {
  'use strict';
  const compose = root.compose || require('../simple/compose.js');
  const SETTINGS = [ // [키, 이름, 기본값, [[값, 이름]...], 도움말]
    ['light', '자연광', 'soft', [['soft', '부드러운 낮'], ['overcast', '흐린 날'], ['morning', '늦은 아침'], ['dusk', '저녁']]],
    ['window', '창의 위치', 'unknown', [['unknown', '모름'], ['left', '왼쪽'], ['front', '정면'], ['right', '오른쪽'], ['none', '안 보임']]],
    ['lamps', '모델링에 있는 조명', 'unknown', [['unknown', '따로 정하지 않음'], ['on', '켜기'], ['off', '끄기']], '모델링에 조명기구가 보일 때만 고르세요. 새 조명을 만드는 설정이 아닙니다.'],
    ['shadow', '물건 밑 그림자', 'base', [['gentle', '약하게'], ['base', '기본'], ['clear', '또렷하게']]],
    ['indirect', '구석에 도는 빛', 'base', [['base', '기본'], ['lifted', '조금 밝게']]],
    ['texture', '재질과 표면', 'base', [['quiet', '은은하게'], ['base', '기본'], ['clear', '또렷하게']]],
    ['reflection', '반사', 'base', [['matte', '줄이기'], ['base', '기본']]],
    ['glass', '유리 너머', 'base', [['base', '기본'], ['empty', '비워 두기']], '기본으로 두면 창밖에 나무나 건물이 생길 수 있습니다.'],
    ['exposure', '노출', 'same', [['darker', '조금 어둡게'], ['same', '기본'], ['brighter', '조금 밝게']]],
    ['tone', '화이트밸런스', 'neutral', [['cool', '차갑게'], ['neutral', '기본'], ['warm', '따뜻하게']]],
    ['realism', '사진 느낌', 'base', [['clean', '깨끗하게'], ['base', '기본'], ['natural', '필름처럼 자연스럽게']]],
  ];
  const BASE = Object.fromEntries(SETTINGS.map(([key, , base]) => [key, base]));
  // 함께 쓰면 글이 서로 다른 말을 하는 짝. [키, 값, 키, 값들, 이유]
  const CLASH = [
    ['light', 'dusk', 'lamps', ['unknown', 'off'], '저녁 빛은 모델링에 있는 조명을 켤 때만 쓸 수 있어요.'],
    ['light', 'dusk', 'tone', ['warm'], '저녁은 푸른 빛이라 따뜻한 화이트밸런스와 반대예요.'],
    ['light', 'overcast', 'shadow', ['clear'], '흐린 날에는 또렷한 그림자가 생기지 않아요.'],
    ['indirect', 'lifted', 'shadow', ['clear'], '구석을 밝히면 물건 밑 그림자는 옅어져요.'],
    ['window', 'none', 'glass', ['empty'], '창이 보이지 않으면 유리 너머도 없어요.'],
  ];
  const EXTRA = { // compose.js에 없는 조절. [C에 있는 말, 바꿀 말]
    'shadow.clear': ['Small dark contact shadows', 'Small dark, clearly defined contact shadows'],
    'exposure.darker': ['balanced exposure', 'slightly darker exposure that still holds shadow detail'],
    'tone.cool': ['neutral white balance', 'slightly cool white balance'],
    'realism.clean': ['sharp from front to back.', 'sharp from front to back, with clean noise-free tones that still keep surface texture.'],
    'realism.natural': ['sharp from front to back.', 'sharp from front to back, with very fine photographic grain, gradual highlight roll-off and no oversharpened or HDR look.'],
    'lamps.on': ['- If the light needs', '- Only the light fixtures already visible in Image 1 are switched on, each where it is. No other lamp or glow appears.\n- If the light needs'],
    'lamps.off': ['- If the light needs', '- Light fixtures visible in Image 1 stay switched off. Daylight does all the lighting.\n- If the light needs'],
  };
  const full = (pick) => ({ ...BASE, ...pick });
  // 이 값을 고르면 부딪히는 이유. 없으면 빈 글
  function clash(pick, key, id) {
    const p = { ...full(pick), [key]: id };
    const hit = CLASH.find(([a, v, b, vs]) => (key === a || key === b) && p[a] === v && vs.includes(p[b])); return hit ? hit[4] : '';
  }
  function write(state, pick) {
    const p = full(pick); const old = { light: p.light, window: p.window === 'unknown' ? undefined : p.window, texture: p.texture, shadow: p.shadow, indirect: p.indirect, reflection: p.reflection, exposure: p.exposure, tone: p.tone, glass: p.glass === 'empty' ? 'glass' : '', lamps: p.lamps === 'on' ? 'lamps' : '' };
    let text = compose(state, old);
    for (const [key, id] of Object.entries(p)) {
      const swap = EXTRA[`${key}.${id}`]; if (!swap) continue;
      if (!text.includes(swap[0])) throw new Error(`문장을 찾지 못했습니다: ${swap[0]}`);
      text = text.replace(swap[0], swap[1]);
    }
    return text;
  }
  // 앞뒤로 같은 낱말을 걷어 내고 달라진 부분만 남긴다.
  function change(before, after) {
    const a = before.split(/(?<=\s)/); const b = after.split(/(?<=\s)/); let s = 0; while (s < a.length && s < b.length && a[s] === b[s]) s++;
    let e = 0; while (e < a.length - s && e < b.length - s && a[a.length - 1 - e] === b[b.length - 1 - e]) e++;
    const start = b.slice(0, s).join('').length; return { from: a.slice(s, a.length - e).join('').trim(), to: b.slice(s, b.length - e).join('').trim(), start, end: start + b.slice(s, b.length - e).join('').trimEnd().length };
  }
  // 설정마다 그것만 기본으로 되돌린 글과 견주어 실제로 달라진 말을 낸다. 설명문을 따로 적지 않으므로 글과 어긋나지 않는다.
  function control(state, pick = {}) {
    const p = full(pick); const bad = SETTINGS.map(([key]) => clash(p, key, p[key])).find(Boolean); if (bad) throw new Error(bad);
    const prompt = write(state, p); const blocks = prompt.split('\n\n');
    const effects = SETTINGS.filter(([key, , base]) => p[key] !== base).map(([key, title, base, options]) => {
      const was = write(state, { ...p, [key]: base }).split('\n\n');
      const changes = blocks.flatMap((b, i) => (b === was[i] ? [] : [{ section: b.slice(0, 2), ...change(was[i], b), at: i }]));
      return { key, title, choice: options.find(([id]) => id === p[key])[1], changes };
    });
    return { prompt, effects };
  }
  Object.assign(control, { SETTINGS, BASE, CLASH, clash, full });
  root.control = control; if (typeof module !== 'undefined') module.exports = control;
})(typeof globalThis !== 'undefined' ? globalThis : this);
