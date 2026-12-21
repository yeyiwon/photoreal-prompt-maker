// 구조 보존 중심 프롬프트(V2). 요청 해석과 이미지 판독은 기존 engine.js를 그대로 쓰고 문장만 새로 쓴다.
// 설계 이유는 PROMPT_ENGINE_V2.md에 있다.
(function (root) {
  'use strict';
  const E = root.PromptEngine || require('../engine.js');

  const AREAS = { camera: '카메라', geometry: '건축 구조', objects: '물체', material: '마감', light: '조명' };
  const LENS = /\b\d{2,3}\s?mm\b|\bf\/\d|wide[- ]angle|telephoto|tilt[- ]shift|fisheye/i;
  const HYPE = /\b(?:\d+k|masterpiece|award[- ]winning|(?:ultra|hyper)[- ]?\w*real\w*|ultra[- ]?detailed|unreal engine|octane)\b/i;
  const REFRAME = /\b(?:zoom|reframe|recompose|wider view|show more of|tilt up|look up|centre the|center the)\b/i;
  const list = (xs) => (xs.length < 3 ? xs.join(' and ') : `${xs.slice(0, -1).join(', ')}, and ${xs.at(-1)}`);

  // 허락한 변경(allow)과 고정(locks)이 부딪치면 고정이 이긴다. 조용히 버리지 않고 이유를 남긴다.
  function permit(allow = [], locks = {}) {
    const kept = []; const conflicts = [];
    allow.forEach((x) => {
      const name = `${AREAS[x.area]}: ${x.part || ''} ${x.change || ''}`.trim();
      if (!AREAS[x.area] || !(x.change || '').trim()) conflicts.push('바꿀 부위와 내용이 비어 있어 넣지 않았습니다.');
      else if (locks[x.area] === true) conflicts.push(`‘${name}’은 직접 고정한 항목이라 넣지 않았습니다.`);
      else if (x.area !== 'camera' && (LENS.test(x.change) || REFRAME.test(x.change))) conflicts.push(`‘${name}’에 구도를 바꾸는 말이 있어 넣지 않았습니다. 카메라 변경으로 따로 허락해 주세요.`);
      else {
        const before = kept.findIndex((y) => y.area === x.area && y.part === x.part);
        if (before >= 0) { conflicts.push(`‘${AREAS[x.area]}: ${x.part}’을 두 번 적어 나중 것을 썼습니다.`); kept.splice(before, 1); }
        kept.push(x);
      }
    });
    return { kept, conflicts };
  }

  // scene은 사람이 확인한 목록이다: fixed 구조, joints 실제 줄눈과 틀, blank 모델링하지 않은 곳, objects 물체, colours 색, opening 빛이 들어올 수 있는 창
  function build(state, scene = {}) {
    const a = E.analyze(state); const im = a.images.find((i) => i.role === 'source');
    if (a.images.length !== 1 || !im || a.scope.id !== 'realize' || a.open.length || a.quote) return { prompt: '', conflicts: ['이 시험판은 모델링 이미지 한 장의 전체 실사화만 다룹니다. 다른 작업은 기존 제작기를 쓰세요.'] };
    const { kept, conflicts } = permit(state.allow, state.locks);
    const free = (area) => kept.filter((x) => x.area === area);
    const but = (area) => (free(area).length ? ' The permitted change in 01 is the only exception.' : '');
    const seen = a.seen ? a.seen.features.filter((f) => f.on).map((f) => f.en) : [];
    const things = (state.facts || '').split('\n').map((t) => t.trim()).filter(Boolean);
    const lights = [...a.directives.filter((d) => d.element === 'lighting').map((d) => d.en), ...free('light').map((x) => x.change)];
    const exact = /^(\d+:\d+) \(/.exec(E.ratioText(im)); const ratio = exact ? exact[1] : im.w ? `${im.w} by ${im.h}` : 'original';
    const window = scene.opening || a.light.open;
    const top = a.seen && a.seen.view === 'top';

    const sections = [
      ['TASK DEFINITION', [
        'Edit Image 1. Turn this 3D modelling view into a photorealistic photograph of the same place, already built exactly as designed.',
        'Change only surface texture, light, shadow, reflection and exposure. Image 1 is a finished design, not a suggestion, and it decides everything this text leaves out.',
        ...(kept.length ? [`Permitted change, for the named part only: ${kept.map((x) => `${x.part || AREAS[x.area]} – ${x.change}`).join('; ')}.`] : []),
        `Priority when anything conflicts: ${kept.length ? 'the permitted change, then ' : ''}02 and 03, then 04, then 05, then 06, then 07. A more attractive picture is never a reason to break 02, 03 or 04.`,
      ]],
      ['GEOMETRY PRESERVATION', [
        `Follow the structural edges of Image 1 line for line. Every plane, opening, level change and division keeps its position, size, angle and count.${but('geometry')}`,
        ...(scene.fixed || []).map((t) => `Fixed: ${t}.`),
        `Drawing strokes that trace an outline disappear. Thin lines that divide a surface or repeat as a grid are real joints, frames or profiles and stay at the same spacing${scene.joints ? `: ${scene.joints}` : ''}.`,
        `Where Image 1 shows only empty viewport background, nothing has been designed${scene.blank ? `: ${scene.blank}` : ''}. Keep that area plain, softly bright and featureless, and put nothing in it.`,
        ...(top ? ['This is a cutaway seen from above. The cut walls and the open top are intentional and stay open.'] : []),
      ]],
      ['CAMERA & PERSPECTIVE', free('camera').length ? [`Use the camera described in the permitted change. Parts hidden in Image 1 stay plain and consistent with what is visible.`] : [
        `Keep the camera of Image 1: position, height, direction, field of view, vanishing points and any tilt. Frame edges and the ${ratio} shape stay the same, and whatever the frame cuts is cut at the same place.`,
      ]],
      ['OBJECT INVENTORY', [
        `Every object keeps its count, position, orientation, spacing and overlap order. Empty floor, empty shelves and clear tabletops stay empty.${but('objects')}`,
        ...(scene.objects || []).map((t) => `Present: ${t}.`),
        ...(!scene.objects && seen.length ? [`Easy to find in Image 1: ${list(seen)}. This is a partial list; everything else in Image 1 is kept as well.`] : []),
        ...things.map((t) => `User note about the source: ${t}`),
      ]],
      ['MATERIAL & SURFACE', [
        `Each part keeps the base colour it has in Image 1; light may only shift it slightly.${scene.colours ? ` ${scene.colours}.` : ''}${but('material')}`,
        'Where the material is not evident, keep that colour in a plain matte finish normal for that kind of object. Do not exchange it for a richer material.',
        'Realism comes from surface response: fine texture at true scale, slight roughness variation, thin highlights on edges, and different reflections for matte, satin and transparent surfaces.',
        'Existing printed images and lettering stay in place. Lettering too small to read stays soft.',
        ...a.surfaces.map((x) => x.en),
      ]],
      ['PHYSICAL LIGHTING', [
        lights.length ? `Light: ${list(lights)}.` : `Light: soft neutral daylight${window ? ` entering through ${window}` : ' with no visible source'}, falling off gradually with distance.`,
        'If the light needs another explanation, leave its source outside the frame.',
        'Small dark contact shadows where objects touch, softer with distance; indirect light in recesses and under tops; one consistent direction.',
      ]],
      ['ARCHITECTURAL PHOTOGRAPHY', [
        'A calm professional photograph taken on a tripod: balanced exposure, neutral white balance, tone kept in white and dark surfaces, sharp from front to back. This affects exposure and tone only, never 02 to 04.',
      ]],
      ['NEGATIVE CONSTRAINTS', [
        `Nothing is added that Image 1 does not show, and nothing it shows is removed, merged, resized or restyled.${kept.length ? ' The permitted change is the only exception.' : ''} When unsure what a shape is, keep its shape and colour and leave it plain.`,
        'No captions, watermark, borders or comparison layout.',
      ]],
      ['FINAL VERIFICATION', [
        'Compare the result with Image 1 and correct any difference before returning it:',
        `(a) frame edges and vanishing points; (b) structural lines and their count${scene.fixed ? ', including every item marked Fixed' : ''}; (c) objects and their count; (d) undesigned areas still plain; (e) base colours.`,
        `Return one image in the ${ratio} shape.`,
      ]],
    ];
    const prompt = sections.map(([t, lines], i) => `0${i + 1} ${t}\n${lines.map((l) => `- ${l}`).join('\n')}`).join('\n\n');
    return { prompt, conflicts, sections: sections.map(([t]) => t) };
  }

  // 프롬프트 글만 보고 위험한 문장을 찾는다. 결과 이미지의 품질을 뜻하지 않는다.
  const THINGS = /\b(?:windows?|doors?|fixtures?|lamps?|pendants?|recessed lights?|coves?|beams?|furniture|plants?|people|decorations?|props|books?)\b/gi;
  const DENY = /\b(?:no|not|never|avoid|without|nothing)\b/i;
  function lint(prompt) {
    const lines = prompt.split('\n').filter((l) => l.trim());
    const hit = (re) => lines.filter((l) => re.test(l));
    return {
      words: prompt.split(/\s+/).filter(Boolean).length,
      lens: hit(LENS), hype: hit(HYPE),
      reframe: lines.filter((l) => REFRAME.test(l) && !DENY.test(l)),
      camera: hit(/\b(?:camera|crop|frame edges|exactly this frame)\b/i).length,
      denied: [...new Set(lines.filter((l) => DENY.test(l)).flatMap((l) => l.toLowerCase().match(THINGS) || []))],
      counts: lines.filter((l) => /^- (?:Fixed|Present):/.test(l) && /\b(?:one|two|three|four|five|six|twelve)\b/i.test(l)).length,
    };
  }

  const api = { build, permit, lint, AREAS };
  root.PromptV2 = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
