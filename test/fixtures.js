// 저장소에 올리지 않는 시험 자료(HANDOFF.md 1절)가 없으면 그 시험만 이유를 적고 건너뛴다. 자료가 있으면 그대로 돈다.
// 자료가 있는지만 본다. 자료는 있는데 읽지 못하거나 값이 다르면 시험이 실패해야 한다.
const fs = require('node:fs'); const path = require('node:path');
const ROOT = path.join(__dirname, '..');
// 쓰는 법: test('이름', { skip: missing('test/seen/lounge.json') }, () => { … })
const missing = (...files) => { const none = files.filter((f) => !fs.existsSync(path.join(ROOT, f))); return none.length ? `시험 자료 없음: ${none.join(', ')}` : false; };
module.exports = { missing };
