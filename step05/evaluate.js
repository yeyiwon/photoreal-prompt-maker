// 비교 엔진을 채점한다: node step05/evaluate.js → step05/evaluation.json (ffmpeg 필요, 이미지 생성 없음)
const fs = require('fs'); const path = require('path'); const { execFile } = require('child_process');
const Detect = require('../step04/detect.js'); const Judge = require('./judge.js'); const Old = require('../step04/evaluate.js'); const truth = require('./truth.json');
const W = 1600; const KEYS = ['A', 'B', 'C', 'D', 'B2', 'B3', 'C2', 'C3', 'D2', 'D3', 'G1', 'G2', 'G3', 'F1', 'F2', 'F3'];
const SAME = [[470, 380, 180, 160], [640, 365, 320, 110], [1000, 410, 280, 120], [455, 530, 690, 220]]; // 실제로는 그대로인 소파
const file = (k) => path.join(__dirname, /^[GF]/.test(k) ? `../step04/runs/${k}.png` : `../step02/results/${k}.png`); const scene = (k) => path.join(__dirname, `../v2/benchmark/images/${k}-source.png`);
const load = (f, vf = '', H = 801) => new Promise((ok, no) => { const h = Math.round(H * 0.75); execFile('ffmpeg', ['-v', 'error', '-i', f, '-filter_complex', `scale=${W}:${H}:flags=area${vf},scale=1200:${h}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8, encoding: 'buffer' }, (e, data) => (e ? no(e) : ok({ width: 1200, height: h, data }))); });
const unit = ([x, y, w, h], H = 801) => [x / W, y / H, w / W, h / H]; const LEVEL = ['high', 'mid', 'low'];
// 그 자리에 실제로 표시된 칸이 있는 항목 가운데 가장 높은 단계
const best = ({ map, items }, box, H) => { const set = new Set(Detect.within(map, unit(box, H))); return LEVEL.find((l) => items.some((t) => t.level === l && t.cells.some((i) => set.has(i)))) || 'none'; };
const tally = (list) => { const t = { high: 0, mid: 0, low: 0, none: 0 }; list.forEach((l) => { t[l]++; }); return t; };

async function run() {
  const source = await load(scene('S1-lounge')); const found = {}; for (const k of KEYS) found[k] = Judge.judge(source, await load(file(k)));
  const split = { tune: truth.tune, test: KEYS.filter((k) => !truth.tune.includes(k)) }; const out = { same: Judge.judge(source, source).items.length };
  for (const [part, keys] of Object.entries(split)) {
    out[part] = { real: truth.changes.map(([name, box, yes, skip]) => ({ name, changed: tally(keys.filter((k) => yes.includes(k)).map((k) => best(found[k], box))), unchanged: tally(keys.filter((k) => !yes.includes(k) && !skip.includes(k)).map((k) => best(found[k], box))) })), sofa: tally(keys.flatMap((k) => SAME.map((b) => best(found[k], b)))), items: Object.fromEntries(keys.map((k) => [k, tally(found[k].items.map((t) => t.level))])) };
  }
  const { PLANTED } = Old; out.planted = [];
  for (const [name, box, vf] of PLANTED) { // 변화를 만든 뒤 단계가 올라갔을 때만 찾은 것으로 센다
    const got = {}; for (const k of ['B', 'C', 'C2', 'C3', 'D3']) { const now = best(Judge.judge(source, await load(file(k), vf)), box); const was = best(found[k], box); got[k] = now !== 'none' && now !== 'low' ? (LEVEL.indexOf(now) < (LEVEL.indexOf(was) + 4) % 4 ? now : 'was') : now; }
    out.planted.push({ name, ...got });
  }
  // 서점 장면은 실사화 결과가 없어 원본을 흐리고 색과 잡티를 바꾼 흉내 이미지로만 본다
  const look = ',gblur=1.2,eq=contrast=0.85:brightness=0.03:saturation=0.9,noise=alls=6'; const c = Old.cover;
  const SHOP = { 'S2-aerial': [['기둥 지우기', [826, 272, 22, 66], c(826, 272, 22, 66, 850, 600)], ['소파 지우기', [836, 622, 70, 46], c(836, 622, 70, 46, 700, 625)], ['화분 더하기', [690, 700, 40, 40], c(690, 700, 40, 40, 805, 615)]], 'S3-ceiling': [['기둥 지우기', [950, 296, 40, 160], c(950, 296, 40, 160, 1010, 296)], ['화분 지우기', [870, 450, 95, 205], c(870, 450, 95, 205, 770, 660)], ['화분 더하기', [1350, 660, 95, 205], c(1350, 660, 95, 205, 870, 450)]] };
  out.shop = {}; for (const [k, list] of Object.entries(SHOP)) { const a = await load(scene(k), '', 900); const r = { '그대로': tally(Judge.judge(a, await load(scene(k), look, 900)).items.map((t) => t.level)) }; for (const [name, box, vf] of list) r[name] = best(Judge.judge(a, await load(scene(k), vf + look, 900)), box, 900); out.shop[k] = r; }
  return { out, found };
}
module.exports = { run, load, file, scene, KEYS };
if (require.main === module) run().then(({ out }) => {
  fs.writeFileSync(path.join(__dirname, 'evaluation.json'), `${JSON.stringify(out, null, 1)}\n`); const s = (t) => `높음${t.high} 보통${t.mid} 낮음${t.low} 없음${t.none}`;
  console.log('원본끼리', out.same); for (const p of ['tune', 'test']) { console.log(p, '소파', s(out[p].sofa)); console.table(out[p].real.map((r) => ({ 변화: r.name, 바뀜: s(r.changed), 그대로: s(r.unchanged) }))); console.log(JSON.stringify(out[p].items)); } console.table(out.planted); console.log(JSON.stringify(out.shop, null, 1));
});
