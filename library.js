// 연출 프리셋. 화면의 목록과 engine.js의 문장이 모두 이 파일을 읽는다.
// line은 한 줄에, say와 check는 전문 프롬프트에 들어간다. o는 이미지에서 확인한 값이다:
//   ceiling, steps, shelf 참거짓, fore 앞쪽에 보이는 좌석, middle 중간에 보이는 것, parts 이 컷에서 확인한 공간 요소
// compose는 카메라와 구도, finish는 사진 마감 섹션에 들어간다. mood는 기존 실사 시안을 빛의 참고로만 권한다.
//   thru ' through the glazing on the left' 또는 '', open 'the existing glazing on the left' 또는 '', side, far, B 'Image 1', shelf
// 같은 group끼리, 그리고 clash에 적은 것끼리는 함께 고를 수 없다. on은 바꾸는 요소, keep은 고정하는 요소다.
(function (root) {
  'use strict';
  const CATS = { light: '빛과 노출', camera: '카메라와 구도', material: '재질과 디테일', purpose: '목적과 편집 범위' };
  const LIGHT_ONLY = '조명 참조 전용. 공간 배치와 가구는 가져오지 않음';
  const TEXTURE_ONLY = '표면 질감과 광택만. 형태와 색 배치는 가져오지 않음';
  const VIEW_ONLY = '카메라 높이와 화면 구성만';
  const SIDE_MATCH = '창과 실내가 한 화면에 있어 밝기 차이가 보일 것';

  const light = (id, ko, en, x) => ({ id, cat: 'light', on: 'lighting', ko, en, area: '창가, 바닥, 벽, 그림자', ...x });
  const camera = (id, ko, en, x) => ({ id, cat: 'camera', ko, en, area: '화면 전체', ...x });
  const view = (id, ko, en, x) => camera(id, ko, en, { group: 'view', on: 'camera', clash: ['lock-camera', 'lock-frame'], ...x, view: { en: x.say0, ko: x.view } });
  const material = (id, ko, en, x) => ({ id, cat: 'material', on: 'material', ko, en, ...x, ref: { role: 'material', match: '실제 크기를 짐작할 수 있고 빛이 비스듬히 닿은 사진', only: TEXTURE_ONLY, ...x.ref } });
  const purpose = (id, ko, en, x) => ({ id, cat: 'purpose', group: 'purpose', ko, en, area: '화면 전체', ...x });
  const follow = (o) => (o.open ? `through ${o.open}` : `from the direction already implied in ${o.B}`);

  const ITEMS = [
    /* ── 빛과 노출 ── */
    light('morning', '확산된 오전 자연광', 'Diffused morning daylight', {
      group: 'time', does: '창가는 밝고 안쪽으로 갈수록 서서히 어두워지며, 그림자 가장자리가 부드러워집니다.', when: '창이 있는 실내의 기본 컷', find: '아침 오전 부드러운 빛 soft',
      line: (o) => `soft late-morning daylight${o.thru} with gentle shadow edges`,
      say: (o) => [`Soft diffused late-morning daylight enters only ${follow(o)}.`, 'Shadow edges are gentle and shadows lead away from the light.', 'The space is brightest beside the light and falls off gradually; the back stays a little darker but readable.'],
      check: () => 'Shadows share one soft direction, and the back of the space is darker than the front without losing detail.',
      ref: { shot: '오전에 찍은', match: SIDE_MATCH } }),
    light('overcast', '흐린 날의 균일광', 'Overcast, even light', {
      group: 'time', does: '햇빛 자국이 사라지고 그림자가 넓고 옅어져 재질 색이 고르게 보입니다.', when: '재질과 배치를 차분하게 보여줄 때', find: '흐림 구름 cloudy 균일',
      line: (o) => `soft overcast daylight${o.thru} with broad, faint shadows`,
      say: (o) => [`Even overcast daylight enters ${follow(o)}, with no visible sun.`, 'Shadows are broad and faint with no hard edge; contact shadows remain where objects touch.', 'Contrast is low and exposure is close to equal between the light source side and the back.'],
      check: () => 'There are no sun patches or hard-edged shadows anywhere.',
      ref: { shot: '흐린 날에 찍은', match: SIDE_MATCH } }),
    light('side', '한쪽 창의 직접 측광', 'Direct side light', {
      group: 'time', clash: ['backlit'], needs: 'opening', does: '한쪽 창에서 해가 들어와 바닥과 가구에 윤곽이 또렷한 그림자가 생깁니다.', when: '입체감과 시간감을 강조할 때', find: '왼쪽 창 측광 오른쪽 창 햇빛 직사광 direct sun window left right',
      line: (o) => `direct sunlight${o.thru} casting defined shadows${o.far ? ` toward the ${o.far}` : ''}`,
      say: (o) => [`Direct sunlight enters ${follow(o)}${o.far ? ` and travels toward the ${o.far}` : ''}.`, 'Shadows have clear edges and all fall in that one direction; sunlit patches take the shape of the existing opening.', 'Expose for the sunlit surfaces so they keep texture; shaded areas are clearly darker but not black.'],
      check: (o) => `Every shadow falls ${o.far ? `toward the ${o.far}` : 'in one direction'}, and sunlit surfaces still show texture.`,
      ref: { shot: '햇빛이 직접 드는 시간에 찍은', match: '빛이 바닥에 닿은 자국과 그림자 가장자리가 또렷할 것' } }),
    light('bounce', '깊은 실내로 들어오는 반사광', 'Bounced fill light', {
      does: '밝은 바닥과 천장에 튕긴 빛이 안쪽까지 닿아 깊은 곳의 어둠이 풀립니다.', when: '안쪽이 깊고 어두운 공간', area: '천장, 안쪽 벽, 가구 아랫면', find: '간접광 필라이트 fill indirect',
      line: () => 'light bounced softly into the depth of the space',
      say: (o) => [`Light reflected from the existing floor${o.ceiling ? ', walls and ceiling' : ' and walls'} reaches the depth of the space and takes a slight tint from those surfaces.`, 'This fill has no visible source: do not add fixtures.'],
      check: () => 'The deepest area is readable and no new light fixture has appeared.',
      ref: { shot: '안쪽 벽까지 자연광이 닿는', match: '안쪽 깊이가 비슷하고 조명을 켜지 않은 사진' } }),
    light('hold-window', '창밖 하이라이트 유지', 'Window highlight retention', {
      needs: 'opening', does: '창밖이 하얗게 날아가지 않고 창틀과 바깥 톤이 남습니다.', when: '창이 화면에 크게 들어올 때', area: '창, 창틀, 창 주변', find: '노출 날아감 exposure',
      line: () => 'window highlights kept in detail',
      say: (o) => [`Hold highlight detail in ${o.open || 'the existing windows'}: mullions stay crisp and the outside is bright but not blank white.`, 'Show outside only what is already visible; where nothing is modelled, keep a plain bright sky tone.'],
      check: () => 'Window frames are crisp and the outside is not pure white.',
      ref: { shot: '창밖과 실내가 함께 노출된', match: '창틀과 바깥이 둘 다 보일 것' } }),
    light('lift-rear', '후면 진열대 그림자 완화', 'Lifted rear shadows', {
      does: '안쪽 선반과 칸 속의 어둠만 살짝 밝혀 진열물이 읽힙니다.', when: '뒤쪽 책장이나 진열대가 묻힐 때', area: '안쪽 선반과 칸 속', find: '책장 어두움 shelf shadow fill',
      line: (o) => `readable shadow detail in the rear ${o.shelf ? 'shelves' : 'area'}`,
      say: (o) => [`Raise only the deepest shadows in the rear ${o.shelf ? 'shelving' : 'of the space'} until the contents read; compartments still darken naturally toward the back.`, 'Keep the overall contrast and light direction as they are.'],
      check: (o) => `The rear ${o.shelf ? 'shelves are' : 'area is'} readable without looking evenly lit, and empty compartments are still empty.`,
      ref: { shot: '뒤쪽 선반까지 읽히는', match: '선반 안쪽이 자연스럽게 어두워지는 사진' } }),
    light('backlit', '역광 실내', 'Backlit interior', {
      group: 'time', does: '뒤쪽 창이 빛을 내고 가구 가장자리에 밝은 선이 생깁니다.', when: '정면에 큰 창이 있는 컷', find: '실루엣 rim 백라이트',
      line: () => 'controlled backlight with readable shadow detail',
      say: (o) => [o.open ? `The main light comes from ${o.open}, toward the camera.` : 'The main light comes from behind the subject.', 'Edges facing the light carry a thin bright rim; surfaces facing the camera are darker but keep their colour and texture.', 'Shadows fall toward the camera. No lens flare.'],
      check: () => 'Front-facing surfaces keep colour, and the rim light stays thin.',
      ref: { shot: '창을 마주 보고 찍은', match: '창이 피사체 뒤에 있고 앞면 색이 남아 있을 것' } }),
    light('golden', '골든아워', 'Golden hour', {
      group: 'time', clash: ['neutral-wb'], does: '낮고 따뜻한 해가 길고 부드러운 그림자를 만듭니다.', when: '외관이나 감성적인 대표컷', find: '석양 노을 해질녘 sunset warm',
      line: (o) => `warm low sunset light${o.thru} with long soft shadows`,
      say: (o) => [`Low, warm sunlight arrives ${follow(o)} at a shallow angle.`, 'Shadows are long with soft edges; sunlit surfaces are warm while shaded ones stay slightly cool.', 'White surfaces still read as white, not orange.'],
      check: () => 'Only surfaces that face the sun are warm; shaded surfaces stay neutral or cool.',
      ref: { shot: '해 지기 직전에 찍은', match: '해가 닿는 면과 그늘진 면이 함께 있을 것' } }),
    light('blue', '블루아워', 'Blue hour', {
      group: 'time', clash: ['neutral-wb'], does: '하늘은 푸르고 켜져 있는 조명만 따뜻하게 빛납니다.', when: '외관이나 유리가 많은 매장', find: '저녁 해진 뒤 dusk twilight evening',
      line: () => 'cool dusk light balanced by the existing fixtures',
      say: () => ['After sunset, cool ambient light surrounds the scene; only light fixtures that already exist are lit and give a warm glow.', 'Interior and sky are close in brightness, so glass shows both reflection and depth.', 'If no fixture is visible, keep the cool ambient light only.'],
      check: () => 'No new lamps or signs are lit, and the sky is not black.',
      ref: { shot: '해가 진 직후에 찍은', match: '하늘과 실내 조명의 밝기가 비슷할 것' } }),
    light('night', '야간 실내조명', 'Night, interior lighting', {
      group: 'time', does: '창밖은 어둡고 보이는 조명 아래만 밝은 웅덩이가 생깁니다.', when: '조명 계획을 보여줄 때', find: '밤 야경 night lamp', clash: ['hold-window', 'bounce'],
      line: () => 'night light from the existing fixtures',
      say: () => ['Night: light comes only from fixtures that already exist, with bright pools below them and natural falloff.', 'Windows are dark and reflect the interior faintly.', 'If no fixture is visible, use a low, even ambient level rather than adding lamps.'],
      check: () => 'Every bright area traces back to a fixture that exists in the source.',
      ref: { shot: '밤에 실내조명만 켜고 찍은', match: '조명 종류와 높이가 비슷할 것' } }),
    light('studio', '큰 소프트박스 조명', 'Large softbox studio light', {
      group: 'time', does: '넓고 부드러운 광원으로 형태가 또렷해지고 바닥 그림자가 깔끔해집니다.', when: '제품과 가구 단독 컷', area: '물체의 윗면과 가장자리, 바닥 그림자', find: '스튜디오 제품 촬영 softbox',
      line: () => 'soft studio light with one clean contact shadow',
      say: () => ['One large soft source above and to the side shapes the form, with a weak fill on the other side.', 'Highlights are broad and follow the form; one soft contact shadow sits under the subject.'],
      check: () => 'There is one main highlight direction and one contact shadow.',
      ref: { shot: '소프트박스로 찍은 같은 종류 제품의', match: '광원이 하나이고 그림자가 바닥에 보일 것' } }),
    light('neutral-wb', '중성 화이트밸런스', 'Neutral white balance', {
      group: 'wb', does: '흰 벽과 종이가 노랗거나 푸르지 않게 보입니다.', when: '재질 색과 브랜드 색이 중요할 때', area: '흰색과 회색 면', find: '색온도 흰색 white balance',
      line: () => 'neutral white balance',
      say: () => ['White and grey surfaces read as neutral; no warm or cool cast over the whole image.'],
      check: () => 'White surfaces look neutral.',
      ref: { shot: '흰 벽이 중성으로 보이는', match: '흰 면과 회색 면이 함께 있을 것' } }),
    light('mixed', '혼합광의 색온도 균형', 'Balanced mixed light', {
      group: 'wb', does: '자연광은 중성으로, 켜진 조명은 살짝 따뜻하게 남아 서로 싸우지 않습니다.', when: '창빛과 실내조명이 함께 보일 때', area: '창가와 조명 아래', find: '색온도 color temperature 섞인 빛',
      line: () => 'balanced daylight and warm existing fixtures',
      say: () => ['Daylight areas stay neutral and areas under existing lit fixtures are slightly warm, with a gradual transition between them.', 'No green or magenta cast where the two meet.'],
      check: () => 'The transition between daylight and lamp light is gradual.',
      ref: { shot: '창빛과 실내등이 함께 켜진', match: '두 빛이 만나는 자리가 보일 것' } }),

    /* ── 카메라와 구도 ── */
    camera('lock-camera', '소스 카메라 고정', 'Lock source camera', { keep: ['camera'], clash: ['verticals'], does: '카메라 위치, 높이, 방향, 원근이 캡처와 같게 유지됩니다.', when: '시점을 이미 정했을 때. 기본값입니다', find: '구도 유지 카메라 유지', say: (o) => [`Do not move, rotate, zoom or re-level the camera of ${o.B}.`], check: (o) => `Vanishing points and horizon match ${o.B}.` }),
    camera('lock-frame', '프레임 경계 고정', 'Lock frame edges', { keep: ['camera'], clash: ['verticals'], does: '화면 가장자리에서 잘린 물체까지 같은 자리에서 잘립니다.', when: '원본과 겹쳐 비교하거나 합칠 때', area: '화면 네 가장자리', find: '크롭 비율 crop edge', say: (o) => [`Objects cut by the frame in ${o.B} are cut at the same place; do not extend or crop the canvas.`], check: (o) => `Overlaying ${o.B} shows the same objects at all four edges.` }),
    view('eye-entrance', '눈높이 입구 뷰', 'Eye-level view from the entrance', { say0: 'an eye-level view from the entrance', view: '입구에서 본 눈높이', does: '들어선 사람이 보는 높이로 동선과 첫인상이 드러납니다.', when: '매장과 전시의 첫 장면', fits: ['books', 'interior'], ref: { role: 'composition', shot: '입구에 서서 찍은 실내 사진', match: '공간 크기와 천장 높이가 비슷할 것', only: VIEW_ONLY } }),
    view('interior-diagonal', '실내 사선', 'Interior diagonal', { say0: "a corner view along the room's diagonal", view: '모서리에서 본 사선', does: '두 벽이 함께 보여 공간 전체와 깊이가 읽힙니다.', when: '평면을 한 장으로 설명할 때', fits: ['books', 'interior'], ref: { role: 'composition', shot: '방 모서리에서 대각선으로 찍은 실내 사진', match: '두 벽면이 함께 보일 것', only: VIEW_ONLY } }),
    view('one-point', '1점 투시', 'One-point perspective', { say0: 'a one-point perspective view facing the main wall squarely', view: '정면 1점 투시', does: '정면 벽이 반듯하고 선이 한 점으로 모여 질서와 대칭이 강조됩니다.', when: '복도, 서가 열, 대칭 공간', fits: ['books', 'interior'], find: '대칭 symmetry', ref: { role: 'composition', shot: '벽을 정면으로 보고 찍은 1점 투시 사진', match: '바닥과 천장 선이 한 점으로 모일 것', only: VIEW_ONLY } }),
    view('two-point', '2점 투시', 'Two-point perspective', { say0: 'a level two-point perspective view with upright verticals', view: '수직이 바로 선 2점 투시', does: '세로선은 똑바로 서고 두 방향으로 깊이가 생깁니다.', when: '건축 사진의 표준 구도', fits: ['interior', 'exterior', 'books'], ref: { role: 'composition', shot: '세로선이 똑바로 선 건축 사진', match: '두 면이 보이고 수직이 맞을 것', only: VIEW_ONLY } }),
    view('high', '높은 시점의 공간 설명 컷', 'Elevated overview', { say0: 'an elevated overview looking down at the layout', view: '위에서 내려다본 전경', does: '가구 배치와 동선이 한눈에 보입니다.', when: '배치 검토와 설명 자료', fits: ['books', 'interior', 'exterior'], find: '조감도 bird eye 탑뷰', ref: { role: 'composition', shot: '높은 곳에서 내려다본 공간 사진', match: '바닥 배치가 가려지지 않을 것', only: VIEW_ONLY } }),
    view('facade-front', '외관 정면', 'Frontal façade', { say0: 'a straight-on view of the main façade', view: '외관 정면', does: '입면 비례와 창 배열이 왜곡 없이 읽힙니다.', when: '입면 검토와 포트폴리오 첫 장', fits: ['exterior'], ref: { role: 'composition', shot: '도로 건너에서 정면으로 찍은 건물 사진', match: '층수와 폭이 비슷할 것', only: VIEW_ONLY } }),
    view('product-34', '제품 3/4 각도', 'Product three-quarter view', { say0: 'a three-quarter view showing the front, one side and a little of the top', view: '제품 3/4 각도', does: '앞면, 옆면, 윗면이 함께 보여 두께와 형태가 이해됩니다.', when: '가구와 제품 소개 첫 컷', fits: ['furniture', 'package', 'product'], ref: { role: 'composition', shot: '같은 종류 제품을 3/4로 찍은 사진', match: '물체 높이와 카메라 높이가 비슷할 것', only: VIEW_ONLY } }),
    view('detail', '재질 디테일 컷', 'Material detail shot', { say0: 'a close detail view of a surface and joint already visible in the source', view: '표면과 접합부 근접', does: '한 부분에 가까이 가서 결, 이음, 모서리가 주인공이 됩니다.', when: '마감과 품질을 보여줄 때', fits: ['furniture', 'product', 'package', 'interior'], find: '클로즈업 macro close-up', ref: { role: 'composition', shot: '마감과 접합부를 가까이서 찍은 사진', match: '보여줄 재질이 같을 것', only: VIEW_ONLY } }),
    camera('verticals', '수직선 제어', 'Vertical line control', { on: 'camera', clash: ['lock-camera', 'lock-frame', 'high', 'detail'], does: '기울어 보이는 벽과 기둥이 똑바로 섭니다. 원본의 원근이 바뀝니다.', when: '올려보거나 내려본 캡처를 건축 사진처럼 다듬을 때', area: '벽, 기둥, 책장, 창틀', find: '수직 보정 tilt shift keystone', line: () => 'with upright verticals', say: () => ['Correct converging verticals so walls, columns and shelving stand upright. Keep the same camera position and viewing direction; slight edge cropping is acceptable.'], check: () => 'Walls and columns are parallel to the frame edges.' }),
    camera('ceiling-depth', '천장·공간감 강조', 'Ceiling and depth', { keep: ['camera'], clash: ['high', 'detail', 'product-34', 'facade-front', 'select-focus'], fits: ['books', 'interior'], does: '화면에 이미 보이는 천장 면, 단차, 기둥과 닿는 자리가 빛으로 또렷해지고 앞에서 뒤까지 깊이가 읽힙니다. 시점은 바꾸지 않습니다.', when: '입구나 통로에서 눈높이로 잡은 실내 대표컷', area: '천장 면, 단차 모서리, 기둥 위쪽, 안쪽 벽', find: '천장 높이 공간감 깊이 단차 ceiling height depth',
      line: (o) => (o.ceiling ? `with the visible ceiling ${o.steps ? 'planes and steps' : 'plane'} and the depth of the space clearly readable` : ''),
      check: (o) => (o.ceiling ? `The ceiling ${o.steps ? 'planes separate by tone, the step edges are' : 'is not a blank white area, and its edges are'} crisp.` : '') }),
    camera('deep-focus', '깊은 피사계 심도', 'Deep depth of field', { group: 'focus', does: '앞 가구부터 뒤쪽 선반까지 모두 또렷합니다.', when: '공간 설명과 설계 검토', find: '초점 팬포커스 f8', line: () => 'sharp from front to back', say: () => ['Everything from the nearest object to the back of the space is in focus; distant detail softens only through scale.'], check: () => 'Near and far objects are both sharp.' }),
    camera('select-focus', '선택적 초점', 'Selective focus', { group: 'focus', does: '주인공만 또렷하고 앞뒤가 살짝 흐려집니다.', when: '제품, 가구, 디테일 컷', area: '주인공의 앞과 뒤', find: '아웃포커스 배경흐림 bokeh shallow', line: () => 'focus on the main subject', say: () => ['The main subject is fully sharp; objects clearly in front of or behind it soften slightly. Outlines of the subject stay clean.'], check: () => 'The whole main subject is sharp, not only its front edge.' }),

    /* ── 재질과 디테일 ── */
    material('wood-grain', '목재 결 방향과 스케일', 'Wood grain direction and scale', { mat: 'wood', does: '나뭇결이 판재 길이 방향을 따르고 실제 크기로 보입니다.', when: '테이블, 선반, 바닥', area: '목재 면', find: '원목 우드 나무결 오크', line: 'natural wood grain', say: 'Wood: grain runs along the length of each part at real scale, changes direction at joints and does not repeat from board to board.', check: 'Wood grain follows each part and changes at the joints.', ref: { shot: '결 방향과 이음이 보이는 목재 근접 사진' } }),
    material('matte-paint', '매트 도장', 'Matte painted finish', { mat: 'matte painted', does: '도장면의 번들거림이 사라지고 빛이 넓게 퍼집니다.', when: '벽, 책장 옆판, 가구 패널', area: '도장된 벽과 패널', find: '무광 페인트 paint', line: 'matte painted surfaces', say: 'Matte paint: broad soft shading without mirror reflections, with a very fine roller or spray texture visible only up close.', check: 'Painted panels show no sharp reflection.', ref: { shot: '빛이 스치는 매트 도장면 사진' } }),
    material('satin', '새틴 마감', 'Satin finish', { mat: 'satin-finished', does: '면에 은은한 광이 돌고 모서리에 가는 하이라이트가 생깁니다.', when: '가구 도어, 패널, 손잡이', area: '반광 패널', find: '반광 semi gloss', line: 'a soft satin sheen', say: 'Satin surfaces: a soft, wide sheen with blurred reflections and a thin highlight along edges.', check: 'Reflections on satin parts are blurred, not mirror-like.', ref: { shot: '은은한 반사가 보이는 새틴 마감 사진' } }),
    material('weave', '직조 패브릭', 'Woven fabric', { mat: 'fabric', does: '가까운 천에서 짜임이 보이고 봉제선 주변이 살짝 눌립니다.', when: '소파, 의자, 쿠션', area: '천으로 된 면', find: '직물 천 소파 린넨 textile', line: 'woven fabric texture', say: 'Fabric: fine weave at real scale, visible only where the camera is close, with slight compression along existing seams.', check: 'Weave is fine and cushions keep their shape.', ref: { shot: '짜임이 보이는 직물 근접 사진' } }),
    material('stone', '무광 석재', 'Honed stone', { mat: 'stone', does: '무늬가 실제 크기로 흐르고 반사는 흐릿합니다.', when: '바닥, 카운터, 벽', area: '석재 면', find: '대리석 테라조 marble', line: 'honed natural stone', say: 'Honed stone: veining at real scale that is continuous within a slab and breaks at joints, with low, blurred reflection.', check: 'Veining breaks at slab joints and does not repeat.', ref: { shot: '무늬 크기와 줄눈이 보이는 석재 사진' } }),
    material('concrete', '미세 질감 콘크리트', 'Fine-textured concrete', { mat: 'concrete', does: '작은 기공과 옅은 얼룩이 있는 실제 콘크리트로 보입니다.', when: '벽, 바닥, 외벽', area: '콘크리트 면', find: '노출콘크리트 시멘트', line: 'fine concrete texture', say: 'Concrete: small pores and slight tonal variation; form joints appear only where the model already shows them. No cracks or stains.', check: 'Concrete has fine variation without added damage.', ref: { shot: '기공과 이음매가 보이는 콘크리트 사진' } }),
    material('powder-coat', '분체도장 금속', 'Powder-coated metal', { mat: 'powder-coated metal', does: '고운 입자감이 있는 단단한 도장 금속으로 보입니다.', when: '창틀, 선반 프레임, 의자 다리', area: '도장된 금속 프레임', find: '철제 프레임 검정 금속 steel', line: 'powder-coated metal', say: 'Powder-coated metal: even colour with a very fine grain, soft highlights and crisp thin edges.', check: 'Metal frames stay thin, straight and evenly coloured.', ref: { shot: '입자감이 보이는 분체도장 금속 사진' } }),
    material('brushed-metal', '브러시드 금속', 'Brushed metal', { mat: 'brushed metal', does: '한 방향의 가는 결을 따라 하이라이트가 길게 늘어납니다.', when: '손잡이, 상판, 조명 기구', area: '도장하지 않은 금속', find: '헤어라인 스테인리스 hairline steel', line: 'brushed metal highlights', say: 'Brushed metal: fine lines in one direction per part, with highlights stretched across the brushing.', check: 'Brush lines run one way on each part.', ref: { shot: '헤어라인 방향이 보이는 금속 사진' } }),
    material('clear-glass', '깨끗한 유리의 투과와 반사', 'Clear glass, transmission and reflection', { mat: 'glass', does: '유리 너머가 보이면서 주변이 옅게 비칩니다.', when: '창, 칸막이, 진열장', area: '유리 면과 유리 가장자리', find: '창 유리 투명 window', line: 'clear glass reflections', say: 'Glass: clear transmission with faint reflections that get stronger at shallow angles; edges are slightly darker. Nothing new appears behind or in it.', check: 'You can see through the glass, and reflections match the room.', ref: { shot: '투과와 반사가 함께 보이는 유리 사진' } }),
    material('paper', '종이의 재단면과 인쇄면', 'Paper edges and printed faces', { mat: 'paper', does: '책의 두께, 종이 단면, 표지 인쇄면이 서로 다르게 보입니다.', when: '책, 포스터, 패키지', area: '책등, 표지, 책배', find: '책 표지 인쇄 종이 book cover page', line: 'paper edges and printed covers', say: 'Paper: trimmed page edges show fine layered lines, covers have a slight sheen, and each copy has its own thickness. Titles that cannot be read in the source stay unreadable; do not invent text.', check: 'Books read as separate volumes, and no invented titles appear.', ref: { shot: '책배와 표지 광택이 보이는 근접 사진' } }),
    material('contact', '접촉 그림자와 조인트', 'Contact shadows and joints', { mat: '', does: '물체가 바닥에 붙어 보이고 판과 판 사이 틈이 실제처럼 읽힙니다.', when: '가구가 떠 보이거나 이음이 뭉개질 때', area: '닿는 자리, 이음매, 모서리', find: '그림자 이음 틈 joint seam AO', on: null, line: 'crisp joints and contact shadows', say: 'Joints and contact: thin dark gaps at existing joints, and small soft contact shadows wherever objects touch. No outline strokes.', check: 'Nothing floats, and existing joints are thin and straight.', ref: { shot: '가구 다리와 바닥이 닿은 자리의 근접 사진' } }),

    /* ── 목적과 편집 범위 ── */
    purpose('review', '설계 검토용 충실한 재현', 'Faithful design review', { does: '꾸밈 없이 설계 그대로를 사진처럼 보여줍니다.', when: '클라이언트 확인, 내부 검토', clash: ['select-focus'], find: '검토 확인 검증', look: 'a faithful design-review photograph', say: 'Purpose: design review. Accuracy comes before mood: neutral exposure, even sharpness and no styling that is not in the model.', check: 'A reviewer could count the same objects as in the source.' }),
    purpose('hero', '상업 공간 대표컷', 'Commercial hero shot', { does: '주요 진열과 동선에 시선이 모이도록 빛의 균형만 조절합니다.', when: '매장 홍보, 오픈 안내', find: '매장 홍보 광고 store retail', fits: ['books', 'interior'], look: 'a polished commercial interior photograph', say: 'Purpose: commercial key image. Guide the eye with exposure and light balance only; do not add, move or restock anything. Empty shelves stay empty.', check: 'Attention goes to the main area, and nothing was added to achieve it.' }),
    purpose('reading-hero', '서점·열람 공간 대표컷', 'Bookstore and reading space hero', { does: '제품 진열이 아니라 들어섰을 때의 공간을 보여줍니다. 천장, 좌석, 창, 서가가 어떻게 이어지는지가 주제입니다.', when: '입구나 통로에서 본 눈높이 시점. 천장이 보이는 컷에 맞습니다', area: '앞쪽 좌석에서 안쪽 서가까지', find: '서점 도서관 열람 북카페 천장 bookstore reading hero', fits: ['books'], look: 'a polished architectural photograph of a bookstore and reading space',
      say: (o) => [`Image type: hero photograph of a bookstore and reading space. The subject is the space a visitor meets on entering${o.parts.length > 1 ? `: how ${o.list(o.parts)} relate to each other` : ''}, not a single display.`],
      compose: (o) => (o.fore ? [`Start the eye at ${o.fore} in the foreground and lead it ${o.middle ? `past ${o.middle} ` : ''}to ${o.shelf ? 'the rear bookshelves' : 'the back of the space'}, using light and exposure only.`] : o.shelf ? ['Lead the eye into the depth of the space toward the bookshelves, using light and exposure only.'] : []),
      finish: (o) => [`Balance the exposure from the ${o.fore ? 'foreground seating' : 'nearest area'} to the rear so both ends read in one photograph.`],
      check: (o) => `The space reads before any single product${o.shelf ? ', and empty compartments are still empty' : ''}.`,
      ref: { role: 'artwork', shot: '앞쪽에 크게 보이는 책자의 표지 원본을 한 장에 하나씩', match: '반듯하고 잘리지 않은 파일', only: '표지 그림, 제목, 코드, 색띠, 로고' }, mood: true }),
    purpose('shelf-layout', '서가 배치 설명컷', 'Shelf layout overview', { does: '서가의 칸, 빈 칸, 통로, 테이블 위치가 한눈에 정확히 읽히게 합니다.', when: '위에서 내려다본 전경이나 배치 검토 자료', area: '서가, 진열대, 통로', find: '서점 도서관 겨냥도 배치 설명 layout', fits: ['books'], clash: ['select-focus', 'ceiling-depth'], look: 'a clear layout-review photograph',
      say: () => ['Image type: design-review image that explains the shelf layout. Shelf positions, compartments and aisles must be countable; mood comes second.'],
      compose: () => ['Give every shelf run and aisle equal clarity from front to back; no single area is singled out.'],
      finish: () => ['Use even exposure and even sharpness so the far shelves are as countable as the near ones.'],
      check: () => 'Shelf runs, compartments and empty slots can be counted and match the source.' }),
    purpose('render-tone', '렌더 엔진 톤 (V-Ray풍)', 'V-Ray style rendering tone', { group: 'tone', does: '물리 기반 렌더처럼 간접광과 반사를 정돈합니다. 사진보다 깔끔한 건축 렌더 느낌입니다.', when: '제안서와 투시도처럼 렌더 톤이 익숙한 자료', find: 'vray v-ray enscape d5 렌더 렌더링 스타일', line: () => '', finish: () => ['Rendering tone: V-Ray style physically based light, with soft indirect bounce and restrained reflections.'] }),
    purpose('portfolio', '건축 포트폴리오', 'Architecture portfolio', { does: '비례와 빛이 절제된 건축 사진처럼 정리됩니다.', when: '포트폴리오, 공모 자료', find: '건축 사진 archviz', fits: ['exterior', 'interior', 'books'], look: 'a restrained architectural photograph', say: 'Purpose: architecture portfolio. Calm contrast, accurate proportions, and restrained colour; the architecture is the subject.', check: 'Proportions read clearly and no effect draws attention to itself.' }),
    purpose('natural', '자연스러운 인테리어 사진', 'Natural interior photo', { does: '과한 보정 없이 사람이 실제로 찍은 사진처럼 보입니다.', when: '블로그, 소개 페이지', find: '자연스러운 생활감 lifestyle', fits: ['interior', 'books'], look: 'a natural interior photograph', say: 'Purpose: natural interior photograph. Ordinary exposure, small tonal variation and no heavy processing. Do not add props, plants or people.', check: 'It looks unprocessed, without halos or extra props.' }),
    purpose('catalog', '가구 카탈로그', 'Furniture catalogue', { does: '색과 형태가 정확하고 노출이 고른 제품 사진이 됩니다.', when: '가구 상세 페이지', find: '상세페이지 쇼핑몰 catalogue', fits: ['furniture'], look: 'a clean catalogue photograph', say: 'Purpose: furniture catalogue. Accurate colour, even exposure, full silhouette visible and one soft contact shadow.', check: 'The whole silhouette is visible and the colour matches the source.' }),
    purpose('product-ad', '제품 광고', 'Product advertising', { does: '하이라이트와 톤 분리로 제품이 또렷하게 떠오릅니다.', when: '광고 배너, 상품 대표 이미지', find: '광고 배너 advertising', fits: ['package', 'product', 'furniture'], look: 'a polished advertising photograph', say: 'Purpose: product advertising. Reach the finish through light, exposure and tonal separation only; shape, proportions and printed content stay as they are.', check: 'The product has the same shape and print as the source.' }),
    purpose('only-material', '재질만 변경', 'Material only', { group: 'scope', scope: 'material', does: '빛과 구도는 그대로 두고 고른 재질만 바뀝니다.', when: '마감안을 비교할 때', area: '지정한 재질 면', find: '마감 비교' }),
    purpose('only-light', '조명만 변경', 'Lighting only', { group: 'scope', scope: 'relight', does: '물건과 재질은 그대로 두고 빛, 그림자, 노출만 바뀝니다.', when: '시간대 안을 비교할 때', area: '빛과 그림자', find: '리라이트 relight' }),
    purpose('only-background', '배경만 변경', 'Background only', { group: 'scope', scope: 'background', does: '대상의 윤곽은 유지하고 뒤쪽만 바뀝니다.', when: '제품 컷, 외관의 하늘', area: '대상 뒤쪽', find: '하늘 배경 교체 sky' }),
    purpose('only-object', '특정 물체만 수정', 'One object only', { group: 'scope', scope: 'local', region: true, does: '지정한 물체 하나만 고치고 나머지는 건드리지 않습니다.', when: '한 군데만 마음에 들지 않을 때', area: '지정한 물체', find: '부분 수정 국소' }),
    purpose('keep-print', '표지와 로고 보존', 'Preserve covers and logos', { group: 'print', keep: ['text'], does: '표지, 로고, 간판의 글자와 배치를 바꾸지 말라고 지시합니다. 글자가 정확하다는 보장은 아닙니다.', when: '책, 패키지, 간판이 보일 때', area: '인쇄면과 간판', find: '글자 텍스트 브랜드 logo text', fits: ['books', 'package', 'product'], say: 'Printed covers, logos and signs keep their wording, layout and colours. Where the source is too small to read, leave it soft instead of inventing letters.', check: 'No letter or logo differs from the source or the supplied artwork.', ref: { role: 'artwork', shot: '표지, 로고의 개별 원본 파일. 없으면 왜곡 없는 정면 사진', match: '한 장에 하나씩, 반듯하고 잘리지 않은 것', only: '글자와 로고의 모양만' } }),
    purpose('repair', '구조가 틀어진 결과의 국소 복구', 'Local structural repair', { group: 'scope', scope: 'local', region: true, needs: 'target', does: '받은 결과에서 달라진 선반, 다리, 창만 원본 모양으로 되돌립니다.', when: '결과에서 구조가 무너졌을 때. 결과 이미지를 ‘편집 대상’으로 넣으세요', area: '틀어진 부분', find: '복구 수정 retry fix', say: 'Repair only the structure that differs from the original design: edges, counts, openings and spacing. Leave correct areas untouched.', check: 'The repaired area matches the original design, and its surroundings did not change.' }),
  ].map((x) => ({ clash: [], find: '', fits: [], ...x }));
  const BY_ID = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

  const LOCKED_BY = { relight: ['material', 'camera'], material: ['lighting', 'camera'], background: ['lighting', 'material', 'camera'], local: ['lighting', 'camera'] };
  const clashes = (a, b) => a.id !== b.id && Boolean((a.group && a.group === b.group) || a.clash.includes(b.id) || b.clash.includes(a.id)
    || (a.scope && LOCKED_BY[a.scope].includes(b.on)) || (b.scope && LOCKED_BY[b.scope].includes(a.on)));

  const flat = (t) => t.toLowerCase().replace(/\s+/g, '');
  const search = (text, cat) => {
    const need = text.toLowerCase().split(/\s+/).filter(Boolean);
    return ITEMS.filter((i) => (!cat || i.cat === cat) && need.every((w) => flat([i.ko, i.en, i.does, i.when, i.area || '', i.find, CATS[i.cat]].join(' ')).includes(flat(w))));
  };

  // 지금 이미지에 맞는 후보를 앞에서부터. 창이 확인되지 않으면 창이 필요한 것은 빼고 보여준다.
  const SUGGEST = {
    books: ['reading-hero', 'shelf-layout', 'morning', 'overcast', 'side', 'lift-rear', 'paper', 'hero', 'keep-print'], interior: ['morning', 'overcast', 'side', 'hold-window', 'natural', 'bounce', 'portfolio'],
    exterior: ['golden', 'overcast', 'blue', 'portfolio', 'clear-glass'], furniture: ['studio', 'catalog', 'wood-grain', 'weave', 'contact'],
    package: ['product-ad', 'keep-print', 'studio', 'paper'], product: ['studio', 'product-ad', 'satin', 'contact'], general: ['morning', 'overcast', 'review', 'contact'],
  };
  const suggest = (subject, has, picked = []) => (SUGGEST[subject] || SUGGEST.general).filter((id) => !picked.includes(id) && (!BY_ID[id].needs || has[BY_ID[id].needs])).slice(0, 4);

  const api = { CATS, ITEMS, BY_ID, clashes, search, suggest };
  root.PhotoLibrary = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
