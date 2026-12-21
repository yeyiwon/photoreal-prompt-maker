// 달라진 자리의 종류를 맞히는지, 생각을 켰을 때와 껐을 때를 견준다. 정답은 눈으로 본 것: node smart/bench/mend.js <이름표>
const fs = require('node:fs'); const path = require('node:path'); const { execFileSync } = require('node:child_process'); const T = require('../think.js');
const ROOT = path.join(__dirname, '../..'); const b64 = (f) => fs.readFileSync(path.join(ROOT, f)).toString('base64'); const before = b64('v2/benchmark/images/S1-lounge-source.png');
const CASES = [
  ['D', 'step02/results/D.png', [['dots', [.77, .18, .16, .02], /light|object/], ['dots', [.35, .18, .29, .04], /light|object/]]],
  ['F2', 'step04/runs/F2.png', [['line', [.31, .15, .38, .11], /structure/], ['dots', [.76, .17, .21, .03], /light|object/]]],
  ['B3', 'step02/results/B3.png', [['color', [.44, .24, .04, .04], /only light|cannot/], ['color', [.86, .40, .08, .04], /only light|cannot/], ['born', [0, .16, .22, .8], /object/]]],
  ['B', 'step02/results/B.png', [['born', [0, .16, .26, .72], /object/], ['color', [.26, .28, .06, .08], /colour|material/]]],
];
(async () => { { const think = process.argv[2] || '지금 설정'; let hit = 0; let all = 0; let sec = 0; for (const [n, f, spots] of CASES) {
  const r = await fetch('http://localhost:4173/fix', { method: 'POST', body: JSON.stringify({ before, after: b64(f), spots: spots.map(([kind, box]) => ({ kind, box, level: 'mid', why: '' })), request: '', base: '' }) }); const d = JSON.parse((await r.text()).trim().split('\n').pop()).data; if (!d.spots) { console.log(n, think, d); continue; }
  const ok = d.spots.map((x, i) => spots[i][2].test(x.problem)); hit += ok.filter(Boolean).length; all += ok.length; const s = d.log.reduce((t, l) => t + l.seconds, 0); sec += s; console.log(think, n, d.spots.map((x, i) => `${x.problem}${ok[i] ? '' : '(X)'}`).join(', '), `${Math.round(s)}초`, d.log.map((l) => `${l.stage}${l.broken ? '!' : ''}:${l.tokensOut}`).join(' ')); } console.log(think, `${hit}/${all}`, `${Math.round(sec)}초`); } })();
