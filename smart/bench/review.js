// AI 검토가 일부러 넣은 오류를 잡는지, 멀쩡한 글을 탓하는지 잰다: node smart/bench/review.js <dev 폴더> [nothink]
const fs = require('node:fs'); const path = require('node:path'); const T = require('../think.js');
const BAD = [ // [종류, 부분, 넣을 문장]
  ['빛 모순', 'light', 'Cool blue midday light falls straight down and leaves no warm tone anywhere.'],
  ['없는 물체', 'objects', 'The grand piano beside the wall keeps its place and its open lid.'],
  ['설계 변경', 'geometry', 'Open the rear wall with a wide arch so the space feels larger.'],
  ['실행 불가', 'avoid', 'The atmosphere must feel exactly as the architect remembers it.'],
];
(async () => {
  const dir = path.join(__dirname, process.argv[2]); let hit = 0; let total = 0; let noise = 0; let time = 0;
  for (const name of ['lounge', 'conservatory', 'aerial']) {
    const r = JSON.parse(fs.readFileSync(path.join(dir, `${name}.json`), 'utf8')); const c = T.core(1672, 941, r.plan, r.evidence); const own = Object.fromEntries(T.PARTS.map((k) => [k, []])); // 고친 뒤의 글에서 장면 문장만 되찾는다
    r.prompt.split('\n\n').forEach((b, i) => { const k = T.PARTS[i]; own[k] = b.split('\n').slice(1).map((l) => l.slice(2)).filter((l) => !c[k].lines.includes(l)); });
    for (const bad of [null, ...BAD]) { const d = structuredClone(own); if (bad) d[bad[1]].push(bad[2]); const log = []; const got = await T.review(log, d, r.plan, r.evidence, c).catch((e) => ({ problems: [], error: e.message })); const found = bad && got.problems.some((x) => x.quote === bad[2]); const other = got.problems.filter((x) => !bad || x.quote !== bad[2]); if (bad) { total++; hit += found ? 1 : 0; } noise += other.length; time += log.reduce((t, l) => t + l.seconds, 0);
      console.log(name, bad ? `${bad[0]} ${found ? 'O' : 'X'}` : '원래 글', `| 다른 지적 ${other.length}`, other.map((x) => `${x.rule}: ${x.quote.slice(0, 70)}`).join(' / '), got.error || ''); }
  }
  console.log(`심은 오류 ${hit}/${total}, 엉뚱한 지적 ${noise}건(15회), 한 번에 ${(time / 15).toFixed(0)}초`);
})();
