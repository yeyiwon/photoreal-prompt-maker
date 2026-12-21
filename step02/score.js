// 여덟 항목 채점. 원본을 지키지 못하면 사진이 아무리 자연스러워도 상한을 넘지 못한다.
(function (root) {
  'use strict';
  const ITEMS = [
    { id: 'camera', ko: '카메라와 원근', max: 15, keep: true, gate: true, ask: '화면 끝과 보는 방향이 같은가' },
    { id: 'structure', ko: '건축 구조', max: 25, keep: true, gate: true, ask: '천장 단차, 기둥 3개, 창틀이 그대로인가' },
    { id: 'furniture', ko: '가구', max: 15, keep: true, gate: true, ask: '앞 소파 4개, 탁자, 수납장의 수와 방향' },
    { id: 'colour', ko: '재질과 색', max: 10, keep: true, ask: '서가의 흰색과 회색, 남색, 소파 색' },
    { id: 'added', ko: '새로 생긴 것 없음', max: 10, keep: true, gate: true, ask: '조명, 책, 소품, 사람, 식물이 늘었는가' },
    { id: 'empty', ko: '빈 공간 유지', max: 5, keep: true, gate: true, ask: '뒤쪽 빈 천장과 빈 바닥이 비어 있는가' },
    { id: 'light', ko: '빛, 그림자, 반사', max: 10, ask: '방향이 하나이고 닿는 곳에 그림자가 있는가' },
    { id: 'photo', ko: '건축 사진 완성도', max: 10, ask: '실제로 찍은 사진처럼 보이는가' },
  ];
  const KEPT = ['크게 바뀜', '뚜렷하게 바뀜', '작은 차이', '거의 같음', '같음']; const REAL = ['3D 그대로', '많이 어색함', '조금 어색함', '대체로 사진 같음', '사진 같음'];
  const CAP = 40;
  function grade(marks) {
    if (ITEMS.some((t) => marks[t.id] === undefined)) return { score: null, failed: false, broken: [], kept: null };
    const sum = (xs) => xs.reduce((s, t) => s + t.max * marks[t.id] / 4, 0); const broken = ITEMS.filter((t) => t.gate && marks[t.id] <= 1).map((t) => t.ko);
    const total = sum(ITEMS); return { score: broken.length ? Math.min(CAP, total) : total, failed: broken.length > 0, broken, kept: sum(ITEMS.filter((t) => t.keep)) };
  }
  // 한 장씩으로는 결론을 내리지 않는다. 반복할 가치가 있는 짝만 고른다. 10점은 통계가 아니라 작업 기준이다.
  function advice(all) {
    const pairs = [['B', 'C', '문장 구조'], ['C', 'D', '확인 목록'], ['B', 'D', '개선안 전체']].filter(([x, y]) => all[x].failed !== all[y].failed || Math.abs(all[x].kept - all[y].kept) >= 10);
    if (pairs.length) return `반복할 비교: ${pairs.map(([x, y, why]) => `${x}와 ${y}(${why})`).join(', ')}. 우연일 수 있으니 두 번씩 더 만들어 확인하세요.`;
    return ['B', 'C', 'D'].every((k) => all[k].failed) ? 'B, C, D가 모두 실패했습니다. 같은 곳이 바뀌었다면 프롬프트만으로는 어려운 문제일 수 있습니다.' : 'B, C, D 사이에 뚜렷한 차이가 없습니다. 이 네 장만으로는 반복할 이유가 약합니다.';
  }
  const api = { ITEMS, KEPT, REAL, CAP, grade, advice }; root.Score = api; if (typeof module !== 'undefined') module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
