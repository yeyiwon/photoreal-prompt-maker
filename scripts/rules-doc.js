// rules.js에서 docs/rules.md를 만든다: npm run docs
const fs = require('node:fs');
const path = require('node:path');
const { CHECKED, VIDEOS, DOCS, RULES } = require('../rules.js');
const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const out = [
  '# 프롬프트 규칙과 근거', '',
  `\`rules.js\`에서 자동으로 만든 문서입니다. 직접 고치지 말고 \`npm run docs\`를 실행하세요. 공식 문서 확인일: ${CHECKED}`, '',
  '영상 시각 뒤의 “화면”은 자막뿐 아니라 해당 장면도 직접 본 구간입니다. 나머지는 자막으로만 확인했습니다.', '',
];
for (const r of Object.values(RULES)) {
  const video = r.video.map(([k, a, b, seen]) => `[영상 ${k} ${clock(a)}–${clock(b)}](${VIDEOS[k].url}&t=${a}s)${seen ? ' 화면' : ''}`);
  const docs = r.docs.map((d) => `[${DOCS[d].title}](${DOCS[d].url})`);
  out.push(`## ${r.title}`, '', `- 줄이려는 문제: ${r.solves}`, `- 쓰는 때: ${r.when}`, `- 영상에서 확인: ${video.join(', ') || '없음'}`, `- 공식 문서에서 확인: ${docs.join(', ') || '없음'}`, `- 범위: ${r.scope}`, ...(r.note ? [`- 참고: ${r.note}`] : []), `- 앱에서 확인: ${r.test}`, '');
}
fs.writeFileSync(path.join(__dirname, '../docs/rules.md'), out.join('\n'));
