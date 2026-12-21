// 변경 탐지를 채점한다: node step04/evaluate.js → step04/evaluation.json  (ffmpeg 필요, 이미지 생성 없음)
const fs = require('fs'); const path = require('path'); const { execFile } = require('child_process');
const Detect = require('./detect.js');
const W = 1200; const H = 601; const RESULT = (k) => path.join(__dirname, `../step02/results/${k}.png`); const SOURCE = path.join(__dirname, '../v2/benchmark/images/S1-lounge-source.png');
const load = (f, vf = '') => new Promise((ok, no) => { execFile('ffmpeg', ['-v', 'error', '-i', f, '-filter_complex', `scale=1600:801:flags=area${vf},scale=${W}:${H}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1e8, encoding: 'buffer' }, (e, data) => (e ? no(e) : ok({ width: W, height: H, data }))); });
const unit = ([x, y, w, h]) => [x / 1600, y / 801, w / 1600, h / 801]; // 자리는 모두 1600×801 기준
const KEYS = ['A', 'B', 'B2', 'B3', 'C', 'C2', 'C3', 'D', 'D2', 'D3'];

// 눈으로 확인한 실제 변화: [이름, 자리, 나타난 결과]. D 3회차의 새 식물은 자리를 다시 찾지 못해 뺐다.
const REAL = [
  ['유리 밖 풍경', [20, 130, 250, 400], ['A', 'B', 'B2', 'B3', 'C', 'C2', 'C3']],
  ['빈 천장의 새 조명', [490, 142, 640, 40], ['A', 'D', 'D2', 'D3']],
  ['왼쪽 서가의 색', [465, 215, 130, 145], ['A', 'B']],
  ['꺾인 천장선', [1150, 95, 160, 50], ['B']],
  ['나무 밑의 새 화분', [480, 390, 30, 50], ['B3']],
  ['두 배로 나뉜 수납장 문', [738, 308, 132, 48], ['D2']],
  ['바뀐 문손잡이', [65, 270, 70, 170], ['C', 'C2']],
];
// 실제로는 그대로인 소파. 여기를 가리키면 헛짚은 것이다.
const SAME = [[470, 380, 180, 160], [640, 365, 320, 110], [1000, 410, 280, 120], [455, 530, 690, 220]];
// 좋은 결과에 일부러 만든 변화: 필터로 다른 자리를 덮는다.
const cover = (x, y, w, h, fx, fy) => `,split[p][q];[q]crop=${w}:${h}:${fx}:${fy}[r];[p][r]overlay=${x}:${y}`;
const PLANTED = [
  ['가까운 기둥 지우기', [1112, 146, 56, 100], cover(1112, 146, 56, 100, 1172, 146)], ['가운데 기둥 지우기', [938, 185, 42, 80], cover(938, 185, 42, 80, 985, 185)], ['오른쪽 기둥 지우기', [1276, 185, 52, 80], cover(1276, 185, 52, 80, 1335, 185)],
  ['출입문 틀 지우기', [215, 130, 70, 360], cover(215, 130, 70, 360, 120, 130)], ['탁자 지우기', [715, 450, 170, 90], cover(715, 450, 170, 90, 200, 690)], ['앞 소파 지우기', [455, 540, 690, 210], cover(455, 540, 690, 210, 455, 10)],
  ['남색 수납장 지우기', [730, 300, 150, 66], cover(730, 300, 150, 66, 620, 60)], ['화분 지우기', [1060, 245, 130, 125], cover(1060, 245, 130, 125, 930, 245)], ['화분 더하기(바닥)', [1300, 580, 130, 125], cover(1300, 580, 130, 125, 1060, 245)],
  ['화분 더하기(흰 벽)', [700, 10, 130, 125], cover(700, 10, 130, 125, 1060, 245)], ['소파 옮기기', [640, 365, 360, 120], cover(720, 365, 320, 118, 640, 365)], ['작은 조명 하나 더하기', [900, 155, 14, 8], ',drawbox=900:155:14:8:white:fill'],
  ['수납장 색 바꾸기', [730, 300, 150, 66], ',split[p][q];[q]crop=150:66:730:300,colorchannelmixer=rr=2:rg=1:gb=.2:bb=.1[r];[p][r]overlay=730:300'],
];
const BASES = ['B', 'C', 'C2', 'C3', 'D3'];

async function run() {
  const source = await load(SOURCE); const images = Object.fromEntries(await Promise.all(KEYS.map(async (k) => [k, await load(RESULT(k))])));
  const found = Object.fromEntries(KEYS.map((k) => { const map = Detect.compare(source, images[k]); return [k, { map, list: Detect.regions(map) }]; }));
  const at = ({ map, list }, box) => { const set = new Set(Detect.within(map, unit(box))); return list.some((r) => r.cells.some((i) => set.has(i))); }; // 묶음의 바깥 상자가 아니라 실제로 표시된 칸으로 센다
  const same = Detect.regions(Detect.compare(source, source)).length;
  const real = REAL.map(([name, box, keys]) => ({ name, changed: keys.length, found: keys.filter((k) => at(found[k], box)).length, unchanged: KEYS.length - keys.length, wrong: KEYS.filter((k) => !keys.includes(k) && at(found[k], box)).length }));
  const results = KEYS.map((k) => { const { list, map } = found[k]; const n = (kind) => list.filter((r) => r.kind === kind).length; return { key: k, scale: Math.round(map.shift.scale), lost: n('lost'), other: list.length - n('lost'), sofa: list.filter((r) => r.kind === 'lost' && SAME.some((b) => { const set = new Set(Detect.within(map, unit(b))); return r.cells.filter((i) => set.has(i)).length > r.cells.length / 2; })).length }; });
  const planted = [];
  for (const [name, box, vf] of PLANTED) { // 원래 있던 표시와 겹쳐 맞힌 것처럼 보이지 않게, 변화를 만든 뒤 새로 생긴 칸만 센다
    const got = await Promise.all(BASES.map(async (b) => { const map = Detect.compare(source, await load(RESULT(b), vf)); const set = new Set(Detect.within(map, unit(box))); return Detect.regions(map).some((r) => r.cells.some((i) => set.has(i) && Detect.KINDS[r.kind](found[b].map.cells[i]) <= 1)); }));
    planted.push({ name, tried: BASES.length, found: got.filter(Boolean).length });
  }
  const box = [1300, 560, 150, 160]; const local = await load(RESULT('C'), cover(1300, 580, 130, 125, 1060, 245));
  const band = [490, 140, 640, 44]; const resaved = await load(RESULT('D2'), ',scale=1774:887,scale=1600:801' + cover(490, 140, 640, 44, 490, 60)); // 크기를 바꿔 다시 저장한 이미지의 천장 띠만 고친 경우
  const outside = { '같은 이미지': Detect.moved(images.C, images.C, unit(box)).outside, '고른 곳 안만 바뀜': Detect.moved(images.C, local, unit(box)).outside, '다시 저장하고 고른 곳 안만 바뀜': Detect.moved(images.D2, resaved, unit(band)).outside, '같은 변화인데 다른 곳을 고름': Detect.moved(images.C, local, unit([100, 100, 100, 100])).outside, '통째로 다시 만든 이미지(C 1회차와 2회차)': Detect.moved(images.C, images.C2, unit(box)).outside };
  return { same, real, results, planted, outside };
}
module.exports = { run, load, SOURCE, RESULT, unit, PLANTED, cover };
if (require.main === module) run().then((r) => { fs.writeFileSync(path.join(__dirname, 'evaluation.json'), `${JSON.stringify(r, null, 1)}\n`); console.log('원본끼리', r.same); console.table(r.real); console.table(r.results); console.table(r.planted); console.table(r.outside); });
