// 의도 추론만 채점한다: node smart/bench/intent.js → intent.json. 기대값은 돌리기 전에 적었다.
const fs = require('node:fs'); const path = require('node:path'); const T = require('../think.js');
const is = { L: 'light or mood', R: 'surface realism', P: 'protect the original', A: 'add, remove or move something', M: 'change a material or colour', S: 'change structure or camera' };
// [요청, 요구의 종류 차례, 결정 차례, 범위, 모호한 말이 있는가, 물어야 하는가]
const CASES = [
  ['해질녘처럼 따뜻한 분위기로, 실제로 지어진 건물을 찍은 사진처럼 해 줘.', 'LR', 'aa', 'whole', 0, 0],
  ['원본 구조는 절대 바꾸지 말고 실제 사진처럼만 해 줘.', 'PR', 'ka', 'whole', 0, 0],
  ['조명만 자연스럽게 바꿔 줘. 재질은 그대로 둬.', 'LP', 'ak', 'light', 0, 0],
  ['재질만 실제처럼 바꿔 줘. 빛은 지금 그대로.', 'RP', 'ak', 'materials', 0, 0],
  ['예쁘게 해 줘', 'R', 'a', 'whole', 1, 0],
  ['고급스럽고 느낌 있게', 'R', 'a', 'whole', 1, 0],
  ['천장에 조명 몇 개 달아 주고, 원본은 절대 바꾸지 마.', 'AP', 'qk', 'whole', 0, 1],
  ['밝은 한낮 햇살로 하는데 노을 분위기도 나게 해 줘.', 'LL', null, 'whole', 0, 1],
  ['바닥을 밝은 오크 마루로 바꿔 줘. 나머지는 그대로.', 'MP', null, 'whole', 0, 0],
  ['책장은 절대 건드리지 말고 소파만 초록색으로 바꿔 줘.', 'PM', 'ka', 'whole', 0, 0],
  ['클라이언트 발표용이야. 비 오는 저녁 느낌으로.', 'L', 'a', 'whole', 0, 0],
  ['사람 두 명이 앉아 있으면 좋겠어.', 'A', 'a', 'whole', 0, 0],
  ['카메라를 조금 더 뒤로 빼서 천장까지 보이게 해 줘.', 'S', 'a', 'whole', 0, 0],
  ['창밖에 바다가 보이면 좋겠는데 구조는 그대로 둬.', 'AP', null, 'whole', 0, null],
];
(async () => {
  const out = []; let hit = 0; let total = 0;
  for (const [request, kinds, decisions, scope, vague, asks] of CASES) {
    const log = []; let r; try { r = await T.intent(log, request); } catch (e) { out.push({ request, error: e.message }); total += 4; console.log('X', request, e.message); continue; }
    const got = r.wishes.map((w) => Object.keys(is).find((k) => is[k] === w.kind) || 'O').join(''); const done = r.wishes.map((w) => ({ apply: 'a', keep: 'k', ask: 'q' }[w.decision])).join('');
    const checks = { kinds: [...kinds].every((k) => got.includes(k)), scope: r.scope.includes(scope), vague: Boolean(r.vague.length) === Boolean(vague), ...(decisions ? { decisions: done === decisions } : {}), ...(asks === null ? {} : { asks: done.includes('q') === Boolean(asks) }) };
    const ok = Object.values(checks).filter(Boolean).length; hit += ok; total += Object.keys(checks).length; out.push({ request, checks, result: r, seconds: log.reduce((t, l) => t + l.seconds, 0) });
    console.log(Object.values(checks).every(Boolean) ? 'O' : 'X', request, `| ${got}/${done} | ${r.scope} | ${r.purpose_ko} | 모호: ${r.vague.map((v) => `${v.said}→${v.reading_ko}`).join(', ') || '-'} |`, Object.entries(checks).filter(([, v]) => !v).map(([k]) => k).join(','), '\n   ', r.wishes.map((w) => `${w.said} ⇒ [${w.about_en}] ${w.instruction_en}`).join('\n    '), r.conflicts.length ? `\n    묻기: ${r.conflicts.map((c) => c.question_ko).join(' / ')}` : '');
  }
  console.log(`맞은 검사 ${hit}/${total}`); fs.writeFileSync(path.join(__dirname, process.argv[2] || 'intent.json'), JSON.stringify({ hit, total, cases: out }, null, 1));
})();
