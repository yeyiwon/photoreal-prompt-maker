// 검증한 C 문장에 사용자의 선택만 더한다. 아무것도 고르지 않으면 C와 글자까지 같다.
// 지킬 것은 02와 04에만, 빛과 표면 조절은 05, 06, 07에만 들어간다.
(function (root) {
  'use strict';
  const V1 = root.PromptEngine || require('../engine.js'); const V2 = root.PromptV2 || require('../v2/prompt.js');
  const LIGHT = { soft: '', overcast: '흐린 날', morning: '아침', dusk: '저녁' };
  const WINDOW = { left: ['left', 'right', 'on the left'], right: ['right', 'left', 'on the right'], front: ['center', 'center', 'straight ahead'], none: ['none', 'none', ''] }; // 원본에서 본 쪽, 반전본에서 본 쪽, 문장
  const TUNE = { // [C에 있는 말, 바꿀 말]
    brighter: ['balanced exposure', 'slightly brighter exposure that still holds highlight detail'],
    warm: ['neutral white balance', 'slightly warm white balance'],
    quiet: ['transparent surfaces.', 'transparent surfaces. Keep the texture quiet, noticeable only up close.'],
    clear: ['transparent surfaces.', 'transparent surfaces. Let the texture read clearly from this distance without changing its colour or scale.'],
    matte: ['transparent surfaces.', 'transparent surfaces. Keep reflections faint, so floors and tabletops look nearly matte.'],
    gentle: ['Small dark contact shadows', 'Small soft contact shadows'],
    lifted: ['indirect light in recesses', 'slightly stronger indirect light in recesses'],
    lamps: ['Empty floor, empty shelves', 'Light fixtures already on the ceiling keep their count, size and position. Empty floor, empty shelves'],
    glass: ['nothing has been designed.', 'nothing has been designed, and this includes the view beyond the glass.'], // D에서 떼어 낸 문장. 단독 시험을 통과하기 전이라 실제 화면에는 선택지를 두지 않는다
  };
  // 사용자가 고른 창의 자리가 자동 분석보다 우선한다. 분석이 본 다른 쪽 창은 목록에서도 뺀다.
  function windows(state, side) {
    const [a, b] = WINDOW[side]; const fix = (pass, glazing) => ({ ...pass, glazing, items: pass.items.filter((t) => !/glaz|glass|window/i.test(t.thing)) });
    return { ...state, images: state.images.map((im) => (im.seen && im.seen.original.glazing !== a ? { ...im, seen: { ...im.seen, original: fix(im.seen.original, a), mirrored: fix(im.seen.mirrored, b) } } : im)) };
  }
  function compose(state, pick = {}) {
    const before = pick.engine === 'before'; const light = LIGHT[pick.light || 'soft'];
    const request = [light, before && pick.exposure === 'brighter' ? '조금 밝게' : ''].filter(Boolean).join(', ');
    const from = { ...(pick.window ? windows(state, pick.window) : state), request, scope: 'realize' }; // 분석이 없으면 빛 요청만 보고 '빛만 바꾸기'로 해석해 글이 비어 버린다
    if (before) return V1.build(from).prompt; // 되돌리기용 이전 방식(B). 세부 조절은 들어가지 않는다
    const opening = pick.window && pick.window !== 'none' ? `the existing glazing ${WINDOW[pick.window][2]}` : V1.analyze(from).light.open;
    let { prompt } = V2.build(from, { opening });
    if (light && opening) prompt = prompt.replace(/^- Light: .*$/m, `$& Outside light enters through ${opening}.`); // V2는 빛을 따로 고르면 창의 자리를 빼고 쓴다
    for (const id of [pick.glass, pick.light === 'dusk' ? 'lamps' : pick.lamps, pick.texture, pick.shadow, pick.indirect, pick.reflection, pick.exposure, pick.tone]) {
      if (!TUNE[id]) continue;
      const [old, now] = TUNE[id];
      if (!prompt.includes(old)) throw new Error(`문장을 찾지 못했습니다: ${old}`); // 조용히 빠지면 고른 것이 반영된 줄 안다
      prompt = prompt.replace(old, now);
    }
    return prompt;
  }
  root.compose = compose; if (typeof module !== 'undefined') module.exports = compose;
})(typeof globalThis !== 'undefined' ? globalThis : this);
