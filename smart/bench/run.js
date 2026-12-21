// 프롬프트를 실제 모델로 만들어 모두 남긴다: node smart/bench/run.js <폴더> <이미지> '<요청>' [이름]
const fs = require('node:fs'); const path = require('node:path'); const T = require('../think.js');
const SIZE = { lounge: [2880, 1442], conservatory: [1200, 900], aerial: [1920, 1080], ceiling: [1920, 1080], ryokan: [1200, 900], garden: [1920, 1080], inside: [1920, 1080] };
module.exports = async function run(dir, name, request, id = name) {
  const read = (kind) => JSON.parse(fs.readFileSync(path.join(__dirname, `${kind}-${name}.json`), 'utf8')); const [w, h] = SIZE[name]; const out = path.join(__dirname, dir); fs.mkdirSync(out, { recursive: true });
  const r = await T.make({ look: read('look'), see: read('see'), request, w, h }).catch((e) => ({ error: e.message, log: [] }));
  const seconds = r.log.reduce((t, l) => t + l.seconds, 0); fs.writeFileSync(path.join(out, `${id}.json`), JSON.stringify({ name, request, seconds, ...r }, null, 1)); fs.writeFileSync(path.join(out, `${id}.txt`), `${r.prompt || `실패: ${r.error}`}\n`);
  return { id, name, request, seconds, ...r };
};
if (require.main === module) module.exports(...process.argv.slice(2)).then((r) => {
  if (r.error) return console.log(r.id, '실패', r.error); const fixed = new Set(Object.values(T.core(1672, 941, r.plan, r.evidence)).flatMap((x) => x.lines));
  console.log(`=== ${r.id} | ${r.request} | ${Math.round(r.seconds)}초, ${r.prompt.split(/\s+/).length}단어, 라운드 ${r.rounds.map((x) => x.map((p) => `${p.by}:${p.rule}`).join(',') || '없음').join(' → ')} | 손봄 ${r.patched.length}`);
  console.log(`장면: ${r.plan.scene_ko}\n전략: ${r.plan.strategy_ko}\n요구: ${r.wishes.map((x) => `${x.said}=${x.done ? 'O' : 'X'}`).join(', ')}`);
  console.log(r.prompt.split('\n').filter((l) => /^0\d /.test(l) || (l.startsWith('- ') && !fixed.has(l.slice(2)))).join('\n')); if (r.patched.length) console.log(r.patched.join('\n'));
});
