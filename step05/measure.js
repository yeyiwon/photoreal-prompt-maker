// 분석기와 비교 엔진의 정확도, 시간, 메모리를 잰다. 다른 작업을 멈추고: node step05/server.js 를 켠 뒤 node step05/measure.js
const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
const truth = require('./truth.json'); const Judge = require('./judge.js'); const Ev = require('./evaluate.js');
const median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1]; const MB = (kb) => Math.round(kb / 1024);
// 모델은 이 프로그램 밖의 시스템 프로세스에서 돈다. 보이는 상주 메모리만 더하며 Neural Engine이 쓰는 양은 잡히지 않는다
const model = () => execFileSync('ps', ['-axo', 'rss=,comm=']).toString().split('\n').filter((l) => /TGOnDeviceInference|modelmanagerd/.test(l)).reduce((n, l) => n + parseInt(l, 10), 0);

(async () => {
  const look = { scenes: {}, score: {} }; const tally = {};
  for (const k of ['S1-lounge', 'S2-aerial', 'S3-ceiling']) {
    const before = model(); let peak = before; const timer = setInterval(() => { peak = Math.max(peak, model()); }, 1000); const t = performance.now();
    const r = await (await fetch(`http://localhost:${process.env.PORT ?? 4175}/look`, { method: 'POST', body: JSON.stringify({ image: fs.readFileSync(Ev.scene(k)).toString('base64') }) })).json(); clearInterval(timer);
    if (!r.seen) throw Error(JSON.stringify(r));
    look.scenes[k] = { seconds: +((performance.now() - t) / 1000).toFixed(1), analyserMB: Math.round(r.megabytes), modelMB: [MB(before), MB(peak)], failed: r.seen.filter((s) => s === '!').length, seen: r.seen };
    truth[k].flat().forEach((right, i) => { for (const c of Object.keys(truth.classes)) {
      if (right.includes(c.toLowerCase())) continue; const s = (tally[c] ??= { both: [0, 0], one: [0, 0], total: 0 }); const yes = right.includes(c); const n = r.seen[i].includes(c) + r.seen[i + 32].includes(c);
      s.total += yes; if (n === 2) s.both[yes ? 0 : 1]++; else if (n === 1) s.one[yes ? 0 : 1]++;
    } });
  }
  look.note = 'both: 좁게·넓게 두 번 다 보인 칸 [맞음, 틀림], one: 한 번만 보인 칸, total: 정답 칸 수';
  for (const [c, s] of Object.entries(tally)) look.score[truth.classes[c]] = s;
  const a = await Ev.load(Ev.scene('S1-lounge')); const b = await Promise.all(Ev.KEYS.map((k) => Ev.load(Ev.file(k)))); const idle = MB(process.memoryUsage().rss / 1024);
  Judge.judge(a, b[0]); const ms = b.flatMap((r) => [0, 1, 2].map(() => { const t = performance.now(); Judge.judge(a, r); return performance.now() - t; }));
  const compare = { size: `${a.width}x${a.height}`, runs: ms.length, medianMs: Math.round(median(ms)), maxMs: Math.round(Math.max(...ms)), idleMB: idle, peakMB: MB(process.resourceUsage().maxRSS) };
  fs.writeFileSync(path.join(__dirname, 'measure.json'), `${JSON.stringify({ look, compare }, null, 1)}\n`);
  console.table(Object.fromEntries(Object.entries(look.scenes).map(([k, { seen, modelMB, ...v }]) => [k, { ...v, modelMB: modelMB.join(' → ') }]))); console.table(Object.fromEntries(Object.entries(look.score).map(([k, s]) => [k, { '두 번 다': `${s.both[0]}/${s.both[0] + s.both[1]}`, '한 번만': `${s.one[0]}/${s.one[0] + s.one[1]}`, '찾은 비율': `${s.both[0]}/${s.total}`, '한 번이라도': `${s.both[0] + s.one[0]}/${s.total}` }]))); console.log(compare);
})();
