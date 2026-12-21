// 비교용 프롬프트 파일과 채점 화면의 자료를 만든다: node v2/make.js
// A 일반 요청, B 기존 제작기의 실제 출력, C 같은 정보로 문장 구조만 바꾼 것, D C에 사람이 확인한 개수와 구조를 더한 것
const fs = require('fs'); const path = require('path');
const V1 = require('../engine.js'); const V2 = require('./prompt.js'); const SCENES = require('./scenes.js');
const dir = path.join(__dirname, 'benchmark');
const A = 'Turn this 3D model view into a photorealistic photo.';

const scenes = Object.entries(SCENES).map(([id, s]) => {
  const seen = JSON.parse(fs.readFileSync(path.join(dir, 'seen', `${s.file}.json`), 'utf8'));
  const state = { request: '', images: [{ id: 'a', name: 'capture.png', role: 'source', w: s.w, h: s.h, seen }] };
  return { id, s, prompts: { A, B: V1.build(state).prompt, C: V2.build(state).prompt, D: V2.build(state, s.scene).prompt } };
});

if (require.main === module) {
  fs.mkdirSync(path.join(dir, 'prompts'), { recursive: true });
  // 파일로 바로 연 화면에서는 이미지 화소를 읽을 수 없어, 윤곽 비교에 쓸 작은 사본을 글자로 넣는다.
  const { execFileSync } = require('child_process');
  const small = (f) => `data:image/png;base64,${execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', 'scale=320:-1:flags=area', '-f', 'image2pipe', '-c:v', 'png', '-'], { maxBuffer: 1e7 }).toString('base64')}`;
  const data = scenes.map(({ id, s, prompts }) => {
    Object.entries(prompts).forEach(([k, p]) => fs.writeFileSync(path.join(dir, 'prompts', `${s.file}-${k}.txt`), `${p}\n`));
    const image = `images/${s.file}-source.png`;
    return { id, ko: s.ko, from: s.from, image, w: s.w, h: s.h, small: small(path.join(dir, image)), check: s.check, prompts };
  });
  fs.writeFileSync(path.join(dir, 'data.js'), `globalThis.BENCH = ${JSON.stringify(data)};\n`);
  scenes.forEach(({ id, prompts }) => Object.entries(prompts).forEach(([k, p]) => { const l = V2.lint(p); console.log(id, k, `${l.words}단어, 개수 확인 ${l.counts}줄, 금지로 언급한 물체 ${l.denied.length}종`); }));
}
module.exports = scenes;
