// 검증된 고정 문장의 한국어 풀이. 사람이 옮긴 글이라 모델이 다시 번역하며 뜻을 바꿀 일이 없다.
const TITLES = { 'TASK DEFINITION': '할 일', 'GEOMETRY PRESERVATION': '구조 보존', 'CAMERA & PERSPECTIVE': '카메라와 원근', 'OBJECT INVENTORY': '물건', 'MATERIAL & SURFACE': '재질과 표면', 'PHYSICAL LIGHTING': '빛', 'ARCHITECTURAL PHOTOGRAPHY': '건축 사진', 'NEGATIVE CONSTRAINTS': '하지 말 것', 'FINAL VERIFICATION': '마지막 확인' };
const LINES = {
  'Edit Image 1. Turn this 3D modelling view into a photorealistic photograph of the same place, already built exactly as designed.': '이미지 1을 편집한다. 이 3D 모델링 화면을, 설계 그대로 다 지어진 같은 장소를 찍은 사실적인 사진으로 바꾼다.',
  'Change only surface texture, light, shadow, reflection and exposure. Image 1 is a finished design, not a suggestion, and it decides everything this text leaves out.': '표면의 질감, 빛, 그림자, 반사, 노출만 바꾼다. 이미지 1은 제안이 아니라 끝난 설계이며, 이 글에 없는 것은 모두 이미지 1을 따른다.',
  'Edit Image 1. Keep the picture as it is and change only its light.': '이미지 1을 편집한다. 그림은 그대로 두고 빛만 바꾼다.',
  'Change only light, shadow, reflection and exposure. Materials, textures and colours stay as they are in Image 1. Image 1 is a finished design, not a suggestion, and it decides everything this text leaves out.': '빛, 그림자, 반사, 노출만 바꾼다. 재질, 질감, 색은 이미지 1 그대로 둔다. 이미지 1은 제안이 아니라 끝난 설계이며, 이 글에 없는 것은 모두 이미지 1을 따른다.',
  'Edit Image 1. Keep the picture as it is and make only its surfaces look like real materials.': '이미지 1을 편집한다. 그림은 그대로 두고 표면만 실제 재료처럼 보이게 한다.',
  'Change only surface texture and the way surfaces answer the light. The direction, brightness and mood of the light stay as they are in Image 1. Image 1 is a finished design, not a suggestion, and it decides everything this text leaves out.': '표면의 질감과 표면이 빛을 받는 모습만 바꾼다. 빛의 방향, 밝기, 분위기는 이미지 1 그대로 둔다. 이미지 1은 제안이 아니라 끝난 설계이며, 이 글에 없는 것은 모두 이미지 1을 따른다.',
  'Light direction, brightness and shadows stay as they are in Image 1.': '빛의 방향, 밝기, 그림자는 이미지 1 그대로 둔다.',
  'Priority when anything conflicts: 02 and 03, then 04, then 05, then 06, then 07. A more attractive picture is never a reason to break 02, 03 or 04.': '서로 부딪치면 02와 03, 04, 05, 06, 07의 차례로 따른다. 더 예쁜 그림을 위해 02, 03, 04를 어기지 않는다.',
  'Priority when anything conflicts: the permitted change, then 02 and 03, then 04, then 05, then 06, then 07. A more attractive picture is never a reason to break 02, 03 or 04.': '서로 부딪치면 허락한 변경, 02와 03, 04, 05, 06, 07의 차례로 따른다. 더 예쁜 그림을 위해 02, 03, 04를 어기지 않는다.',
  'Follow the structural edges of Image 1 line for line. Every plane, opening, level change and division keeps its position, size, angle and count.': '이미지 1의 구조선을 한 줄 한 줄 그대로 따른다. 모든 면, 개구부, 단차, 나뉜 칸은 위치, 크기, 각도, 개수를 지킨다.',
  'Drawing strokes that trace an outline disappear. Thin lines that divide a surface or repeat as a grid are real joints, frames or profiles and stay at the same spacing.': '윤곽을 따라 그은 모델링 선은 없앤다. 면을 나누거나 격자로 되풀이되는 가는 선은 실제 줄눈, 틀, 몰딩이므로 같은 간격으로 남긴다.',
  'Where Image 1 shows only empty viewport background, nothing has been designed. Keep that area plain, softly bright and featureless, and put nothing in it.': '이미지 1에서 빈 배경만 보이는 곳은 설계되지 않은 곳이다. 무늬 없이 은은하게 밝은 채로 두고 아무것도 넣지 않는다.',
  'Use the camera described in the permitted change. Parts hidden in Image 1 stay plain and consistent with what is visible.': '허락한 변경에 적힌 카메라를 쓴다. 이미지 1에서 가려져 있던 곳은 보이는 부분과 어울리게 단순하게 둔다.',
  'Every object keeps its count, position, orientation, spacing and overlap order. Empty floor, empty shelves and clear tabletops stay empty.': '모든 물건은 개수, 위치, 방향, 간격, 겹친 순서를 지킨다. 빈 바닥, 빈 선반, 빈 탁자 위는 비워 둔다.',
  'Each part keeps the base colour it has in Image 1; light may only shift it slightly.': '각 부분은 이미지 1의 바탕색을 지키며, 빛 때문에 조금만 달라질 수 있다.',
  'Where the material is not evident, keep that colour in a plain matte finish normal for that kind of object. Do not exchange it for a richer material.': '재질을 알 수 없으면 그 색 그대로, 그런 물건에 흔한 무광 마감으로 둔다. 더 고급스러운 재료로 바꾸지 않는다.',
  'Realism comes from surface response: fine texture at true scale, slight roughness variation, thin highlights on edges, and different reflections for matte, satin and transparent surfaces.': '사실감은 표면에서 나온다. 실제 크기에 맞는 고운 질감, 조금씩 다른 거칠기, 모서리의 가는 빛, 무광과 반광과 투명한 면의 서로 다른 반사를 살린다.',
  'Existing printed images and lettering stay in place. Lettering too small to read stays soft.': '이미 있는 인쇄 그림과 글자는 제자리에 둔다. 너무 작아 읽을 수 없는 글자는 흐릿한 채로 둔다.',
  'Light: soft neutral daylight with no visible source, falling off gradually with distance.': '빛: 광원이 보이지 않는 부드럽고 치우치지 않은 낮빛이며, 멀어질수록 서서히 약해진다.',
  'If the light needs another explanation, leave its source outside the frame.': '빛의 이유가 더 필요하면 광원은 화면 밖에 둔다.',
  'Small dark contact shadows where objects touch, softer with distance; indirect light in recesses and under tops; one consistent direction.': '물건이 닿는 곳에는 작고 진한 그림자를 두고 멀수록 부드럽게 한다. 움푹한 곳과 상판 아래에는 반사광이 돌고, 빛의 방향은 하나로 맞춘다.',
  'A calm professional photograph taken on a tripod: balanced exposure, neutral white balance, tone kept in white and dark surfaces, sharp from front to back. This affects exposure and tone only, never 02 to 04.': '삼각대로 찍은 차분한 전문가 사진이다. 노출과 화이트밸런스는 치우치지 않고, 흰 면과 어두운 면의 계조가 살아 있으며, 앞부터 뒤까지 또렷하다. 노출과 색조에만 해당하며 02부터 04에는 영향을 주지 않는다.',
  'A calm professional photograph taken on a tripod: tone kept in white and dark surfaces, sharp from front to back. This affects exposure and tone only, never 02 to 04.': '삼각대로 찍은 차분한 전문가 사진이다. 흰 면과 어두운 면의 계조가 살아 있고 앞부터 뒤까지 또렷하다. 노출과 색조에만 해당하며 02부터 04에는 영향을 주지 않는다.',
  'Nothing is added that Image 1 does not show, and nothing it shows is removed, merged, resized or restyled. When unsure what a shape is, keep its shape and colour and leave it plain.': '이미지 1에 없는 것은 더하지 않고, 있는 것은 없애거나 합치거나 크기와 모양을 바꾸지 않는다. 무엇인지 모를 형태는 모양과 색을 지키고 단순하게 둔다.',
  'Nothing is added that Image 1 does not show, and nothing it shows is removed, merged, resized or restyled. The permitted change is the only exception. When unsure what a shape is, keep its shape and colour and leave it plain.': '이미지 1에 없는 것은 더하지 않고, 있는 것은 없애거나 합치거나 크기와 모양을 바꾸지 않는다. 허락한 변경만 예외다. 무엇인지 모를 형태는 모양과 색을 지키고 단순하게 둔다.',
  'No captions, watermark, borders or comparison layout.': '설명 글, 워터마크, 테두리, 비교 화면은 넣지 않는다.',
  'Compare the result with Image 1 and correct any difference before returning it:': '돌려주기 전에 결과를 이미지 1과 견줘 다른 곳을 바로잡는다.',
  '(a) frame edges and vanishing points; (b) structural lines and their count; (c) objects and their count; (d) undesigned areas still plain; (e) base colours.': '(가) 화면 가장자리와 소실점, (나) 구조선과 그 개수, (다) 물건과 그 개수, (라) 설계되지 않은 곳이 비어 있는지, (마) 바탕색.',
};
const EXCEPT = ' The permitted change in 01 is the only exception.';
// wishes로 만든 줄은 사용자가 쓴 한국어를 그대로 보여 준다
function fixed(line, plan = {}) {
  const wishes = plan.wishes || []; const said = (f) => wishes.filter(f).map((w) => w.said).join(', '); const on = (w) => w.decision === 'apply'; let m;
  if (TITLES[line]) return TITLES[line]; if (LINES[line]) return LINES[line];
  if (line.endsWith(EXCEPT) && LINES[line.slice(0, -EXCEPT.length)]) return `${LINES[line.slice(0, -EXCEPT.length)]} 01에서 허락한 변경만 예외다.`;
  if ((m = /^Keep the camera of Image 1:.* the (.+) shape stay/.exec(line))) return `이미지 1의 카메라를 그대로 둔다. 위치, 높이, 방향, 화각, 소실점, 기울기가 모두 같다. 화면 가장자리와 ${m[1]} 비율도 같고, 화면이 자른 것은 같은 자리에서 잘린다.`;
  if ((m = /^Return one image in the (.+) shape\.$/.exec(line))) return `${m[1]} 비율의 이미지 한 장을 돌려준다.`;
  if (line.startsWith('Light: ')) return `빛: ${said((w) => on(w) && /light|mood/.test(w.kind))}`;
  if (line.startsWith('Permitted change,')) return `허락한 변경(이 부분만): ${said((w) => on(w) && /^(?:add|change)/.test(w.kind))}`;
  if (line.startsWith('Also requested:')) return `함께 요청한 것: ${said((w) => on(w) && w.kind === 'other')}`;
  // 2.1: 보호 문장은 사용자의 말을 붙이지 않고 영어 문장을 그대로 옮긴다. ‘기존 조명을 유지하면서.’처럼 끊기고, 영어에 없는 ‘빛만 달라질 수 있다’가 붙었다(bench/final-6c r3)
  return null;
}
module.exports = { fixed, TITLES, LINES };
