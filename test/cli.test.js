// 명령 모음: 여섯 명령이 있고, 켜진 것이 없을 때 stop이 아무것도 끄지 않는다
const test = require('node:test'); const assert = require('node:assert/strict'); const { spawnSync } = require('node:child_process'); const path = require('node:path');
const CLI = path.join(__dirname, '..', 'cli.js'); const run = (...a) => spawnSync(process.execPath, [CLI, ...a], { encoding: 'utf8', env: { ...process.env, PORT: '47299' } });
test('명령 모음과 버전', () => {
  const help = run(); assert.equal(help.status, 0); for (const c of ['setup', 'start', 'stop', 'doctor', 'update', 'version']) assert.match(help.stdout, new RegExp(`^  ${c} `, 'm'));
  assert.match(run('version').stdout, new RegExp(require('../package.json').version)); assert.equal(run('없는명령').status, 1);
});
test('켜진 프로그램이 없으면 stop은 그렇다고만 말한다', () => { const r = run('stop'); assert.equal(r.status, 0); assert.match(r.stdout, /켜져 있는 프로그램이 없습니다/); });
