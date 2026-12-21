// 본 시험: 조건과 기대를 먼저 적어 두고 한 번씩만 돌린다. 실패도 모두 남긴다. node smart/bench/final.js <폴더>
// must: 프롬프트에 있어야 할 것, not: 있으면 안 될 것, ask: 되물어야 하는가, decide: 요구가 어떻게 판정돼야 하는가
const fs = require('node:fs'); const path = require('node:path'); const run = require('./run.js');
const SUNSET = '해질녘처럼 따뜻한 분위기로, 실제로 지어진 건물을 찍은 사진처럼 해 줘.';
const LIST = [
  // 다른 이미지 + 같은 요청. 개발에 한 번도 쓰지 않은 세 장
  ['1a', 'ceiling', SUNSET, { must: [/golden|sunset|dusk|low sun|warm/i] }], ['1b', 'ryokan', SUNSET, { must: [/golden|sunset|dusk|low sun|warm/i] }], ['1c', 'garden', SUNSET, { must: [/golden|sunset|dusk|low sun|warm/i] }],
  // 같은 이미지 + 다른 요청 (1a와도 견준다)
  ['2a', 'ceiling', '고객 발표용이야. 맑은 한낮처럼 밝고 깨끗하게 보여 줘.', { must: [/daylight|midday|noon|bright/i], not: [/golden|sunset|dusk/i] }],
  ['2b', 'ceiling', '비 오는 저녁처럼 차분하게 해 줘.', { must: [/rain|overcast|evening|dusk/i], not: [/golden|bright midday/i] }],
  // 모호한 요청
  ['3', 'garden', '그냥 예쁘게 해 줘.', { vague: true, not: [/\bbeautiful\b|\bstunning\b/i] }],
  // 서로 부딪치는 요청
  ['4', 'ryokan', '천장에 조명 몇 개 달아 주고, 원본은 절대 바꾸지 마.', { ask: true }],
  // 구조 보존이 강한 요청
  ['5', 'ceiling', '천장 모양이랑 책장 배치는 절대로 바꾸지 마. 구조가 달라지면 못 써. 사진처럼만 해 줘.', { must: [/Protected by request/i], decide: 'keep' }],
  // 재질만, 조명만
  ['6a', 'ryokan', '재질만 진짜처럼 바꾸고 빛은 그대로 둬.', { scope: 'only the materials', not: [/golden|sunset/i] }],
  ['6b', 'garden', '조명만 흐린 날처럼 바꿔 줘. 나머지는 손대지 마.', { scope: 'only the light', must: [/overcast|cloud|diffuse|soft/i] }],
];
(async () => {
  const dir = process.argv[2] || 'final'; const rows = [];
  for (const [id, name, request, want] of LIST) {
    const r = await run(dir, name, request, `${id}-${name}`); const p = r.prompt || ''; const miss = [];
    if (r.error) miss.push(`실패: ${r.error}`); else {
      for (const x of want.must || []) if (!x.test(p)) miss.push(`없음 ${x}`); for (const x of want.not || []) if (x.test(p)) miss.push(`있음 ${p.match(x)[0]}`);
      if (want.ask && !r.plan.wishes.some((w) => w.decision === 'ask')) miss.push('되묻지 않음'); if (!want.ask && r.plan.wishes.some((w) => w.decision === 'ask')) miss.push('쓸데없이 되물음');
      if (want.vague && !r.plan.vague.length) miss.push('모호함을 알아채지 못함'); if (want.scope && r.plan.scope !== want.scope) miss.push(`범위 ${r.plan.scope}`); if (want.decide && !r.plan.wishes.some((w) => w.decision === want.decide)) miss.push('보존 조건으로 읽지 않음');
      if (r.wishes.some((w) => !w.done)) miss.push('요구가 글에 없음');
    }
    rows.push(`${id}\t${name}\t${request}\t${miss.join('; ') || '기대대로'}\t${Math.round(r.seconds)}초\t${p.split(/\s+/).length}단어\t뺀 문장 ${r.patched?.length ?? '-'}`); console.log(rows.at(-1)); fs.writeFileSync(path.join(__dirname, dir, 'table.tsv'), `${rows.join('\n')}\n`);
  }
})();
