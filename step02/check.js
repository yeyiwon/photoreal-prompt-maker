// 결과 이미지를 원본과 비교한다: node step02/check.js 파일…  (파일을 적지 않으면 step02/results의 이미지를 모두 본다)
const fs = require('fs'); const os = require('os'); const path = require('path'); const { execFileSync } = require('child_process');
const M = require('./measure.js'); const SCENE = require('./scene.js'); const { drift } = require('../v2/edges.js');
const SOURCE = path.join(__dirname, '../v2/benchmark/images/S1-lounge-source.png'); const W = 1600; const H = 801;
const ff = (...args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 1e8 });
const load = (f, more = '', w = W, h = H) => ({ width: w, height: h, data: ff('-i', f, '-vf', `scale=${W}:${H}:flags=area${more}${w === W ? '' : `,scale=${w}:${h}:flags=area`}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-') });

// 이 Mac에 Apple 모델이 없으면 개수 세기는 건너뛴다.
function counts(files, tmp) {
  const bin = path.join(tmp, 'count'); const args = [];
  try { execFileSync('xcrun', ['swiftc', '-O', '-parse-as-library', path.join(__dirname, 'count.swift'), '-o', bin], { stdio: 'ignore' }); } catch { return null; }
  files.forEach((f, n) => SCENE.count.forEach(([, x, y, w, h, ask], i) => { const to = path.join(tmp, `${n}-${i}.png`); ff('-i', f, '-vf', `scale=${W}:${H},crop=${w}:${h}:${x}:${y},scale=1400:-1`, to); args.push(to, ask); }));
  try { const all = JSON.parse(execFileSync(bin, args)); return files.map((_, n) => all.slice(n * SCENE.count.length, (n + 1) * SCENE.count.length)); } catch { return null; }
}

if (require.main === module) {
  const dir = path.join(__dirname, 'results');
  const files = process.argv.slice(2).length ? process.argv.slice(2) : fs.readdirSync(dir).filter((f) => /\.(png|jpe?g|webp)$/i.test(f)).sort().map((f) => path.join(dir, f));
  if (!files.length) { console.log('step02/results에 결과 이미지가 없습니다.'); process.exit(0); }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'check-')); const source = load(SOURCE); const small = load(SOURCE, '', 320, 160);
  try {
    const seen = counts(files, tmp);
    files.forEach((f, n) => {
      const r = M.compare(source, load(f), SCENE); const bad = M.flags(r); const d = drift(small, load(f, '', 320, 160));
      console.log(`\n${path.basename(f)}`);
      console.log(`  구도 차이: 가로 ${d.x.toFixed(1)}%, 세로 ${d.y.toFixed(1)}%, 크기 ${d.scale.toFixed(0)}%, 겹침 ${d.score.toFixed(2)}`);
      console.log(`  건축 선: ${r.lines.length - bad.lines.length}/${r.lines.length} 확인${bad.lines.length ? `, 못 찾음: ${bad.lines.join(', ')}` : ''}`);
      r.empty.forEach((e) => console.log(`  ${e.name}: 새 얼룩이나 점 ${e.found}개 (원본 ${e.source}개)`));
      r.colours.forEach((c) => console.log(`  색 ${c.name}: 밝기 ${c.light.toFixed(0)}, 색조 ${c.tint.toFixed(0)}${bad.colours.includes(c.name) ? ' ← 확인' : ''}`));
      if (seen) SCENE.count.forEach(([name, , , , , , want], i) => console.log(`  로컬 모델이 센 ${name}: ${seen[n][i].join(', ') || '실패'} (원본 실제 ${want})`)); else console.log('  로컬 모델 개수 세기: 이 컴퓨터에서 쓸 수 없음');
    });
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
module.exports = { load, SOURCE, W, H };
