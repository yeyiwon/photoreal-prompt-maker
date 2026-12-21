// A(기존 제작기 1.1의 직접 설정), B(2.0, final4), C(2.1) 견주기: node smart/bench/compare.js <C 폴더> → compare.tsv
// A는 말을 알아듣지 못하므로, 1.1 사용자가 그 요청에 맞춰 눌렀을 버튼을 돌리기 전에 정해 두었다
const fs = require('node:fs'); const path = require('node:path'); const compose = require('../../simple/compose.js');
const SIZE = { ceiling: [1920, 1080], ryokan: [1200, 900], garden: [1920, 1080] };
const PICK = { '1a': { light: 'dusk' }, '1b': { light: 'dusk' }, '1c': { light: 'dusk' }, '2a': { exposure: 'brighter' }, '2b': { light: 'overcast' }, 3: {}, 4: {}, 5: {}, '6a': {}, '6b': { light: 'overcast' } };
// final.js와 같은 기대. A는 되묻기, 범위, 보호 문장을 만들 수 없으므로 그 항목은 그대로 실패로 센다
const WANT = { '1a': { must: [/golden|sunset|dusk|low sun|warm|evening/i] }, '1b': { must: [/golden|sunset|dusk|low sun|warm|evening/i] }, '1c': { must: [/golden|sunset|dusk|low sun|warm|evening/i] }, '2a': { must: [/daylight|midday|noon|bright/i], not: [/golden|sunset|dusk/i] }, '2b': { must: [/rain|overcast|evening|dusk/i], not: [/golden|bright midday/i] }, 3: { not: [/\bbeautiful\b|\bstunning\b/i] }, 4: { ask: true }, 5: { must: [/Protected by request/i] }, '6a': { must: [/light[^.]*stay as they are in Image 1/i] }, '6b': { must: [/overcast|cloud|diffuse|soft/i], only: true } };
const [dirC = 'v21c'] = process.argv.slice(2); const words = (p) => p.split(/\s+/).length;
const rows = [['조건', '판', '요구 반영', '빠진 것', '시간(초)', '단어', '장면 문장', '규칙 위반 남음']];
for (const f of fs.readdirSync(path.join(__dirname, 'final4')).filter((x) => x.endsWith('.json')).sort()) {
  const id = f.split('-')[0]; const name = f.replace(/^\w+-|\.json$/g, ''); const want = WANT[id]; const [w, h] = SIZE[name];
  const a = compose({ images: [{ id: 'a', name, role: 'source', w, h }] }, PICK[id]);
  const check = (p, d) => { const miss = []; for (const x of want.must || []) if (!x.test(p)) miss.push('요구한 말 없음'); for (const x of want.not || []) if (x.test(p)) miss.push(`쓰면 안 될 말 ${p.match(x)[0]}`); if (want.ask && !d?.plan?.wishes.some((x) => x.decision === 'ask')) miss.push('되묻지 않음'); if (want.only && !/change only its light/i.test(p)) miss.push('빛만 바꾸라는 범위 없음'); return miss; };
  const scene = (d) => d.prompt.split('\n').filter((l) => l.startsWith('- ') && !/^- (?:Light:|Protected|Also|Permitted)/.test(l) && !new Set(Object.values(require('../think.js').core(w, h, d.plan, d.evidence)).flatMap((x) => x.lines)).has(l.slice(2))).length;
  const mA = check(a); rows.push([id, `A ${name}`, mA.length ? 'X' : 'O', mA.join(', '), 0, words(a), 0, 0]);
  for (const [label, dir] of [['B', 'final4'], ['C', dirC]]) { const d = JSON.parse(fs.readFileSync(path.join(__dirname, dir, f), 'utf8')); const m = check(d.prompt, d); rows.push([id, `${label} ${name}`, m.length ? 'X' : 'O', m.join(', '), Math.round(d.seconds), words(d.prompt), scene(d), d.left.length]); }
  fs.writeFileSync(path.join(__dirname, 'compare-A', `${id}-${name}.txt`), `${a}\n`);
}
fs.writeFileSync(path.join(__dirname, 'compare.tsv'), `${rows.map((r) => r.join('\t')).join('\n')}\n`); console.log(rows.map((r) => r.join('\t')).join('\n'));
