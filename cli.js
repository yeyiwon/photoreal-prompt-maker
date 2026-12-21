#!/usr/bin/env node
// 실사화 프롬프트 제작기 명령. macOS·리눅스는 ./cli.sh 명령, Windows는 cli.bat 명령으로 부른다.
// setup, start는 OS별 스크립트(setup.sh·start.sh, setup.ps1·start.bat)에 맡기고, 나머지는 여기서 한다.
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path'); const { spawnSync } = require('node:child_process');

const ROOT = __dirname; const WIN = process.platform === 'win32'; const MAC = process.platform === 'darwin';
const { version } = require('./package.json'); const RUN = path.join(ROOT, '.run', 'server.json');
const PORT = Number(process.env.PORT || 4173); const OLLAMA = process.env.OLLAMA_URL || 'http://127.0.0.1:11434';
const THINK = process.env.THINK_MODEL || 'qwen3:8b'; const EYE = process.env.VISION_MODEL || 'qwen3-vl:8b-instruct';
const RELEASES = 'https://github.com/yeyiwon/photoreal-prompt-maker/releases';
const GB = (n) => `${(n / 1e9).toFixed(1)}GB`;
const line = (mark, text) => console.log(`  [${mark}] ${text}`);
const get = async (url, ms = 3000) => { try { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); return r.ok ? r.json() : null; } catch { return null; } };
const running = () => { try { return JSON.parse(fs.readFileSync(RUN, 'utf8')); } catch { return null; } };
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const script = (name, args = []) => {
  const r = WIN ? spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ROOT, 'setup.ps1'), ...args], { stdio: 'inherit' }) : spawnSync('bash', [path.join(ROOT, name), ...args], { stdio: 'inherit' });
  return r.status ?? 1;
};

const COMMANDS = {
  setup: () => script('setup.sh', process.argv.slice(3)),
  start: () => script('start.sh', WIN ? ['-Start'] : []),
  async stop() {
    const r = running(); if (!r || !alive(r.pid)) { if (r) fs.rmSync(RUN, { force: true }); console.log('켜져 있는 프로그램이 없습니다.'); return 0; }
    try { process.kill(r.pid, 'SIGTERM'); } catch { console.log('프로그램을 끄지 못했습니다. 켜 둔 창을 직접 닫아 주세요.'); return 1; }
    for (let i = 0; i < 50 && alive(r.pid); i++) await new Promise((ok) => { setTimeout(ok, 100); });
    if (alive(r.pid)) { console.log('프로그램이 아직 끝나지 않았습니다. 켜 둔 창을 직접 닫아 주세요.'); return 1; }
    fs.rmSync(RUN, { force: true }); console.log(`프로그램을 껐습니다(포트 ${r.port}). 하던 작업은 브라우저에 남아 다음에 이어집니다.`); return 0;
  },
  async doctor() {
    let ai = true; const need = (ok, good, bad, mark = '필요') => { line(ok ? '확인' : mark, ok ? good : bad); return ok; };
    console.log(`실사화 프롬프트 제작기 ${version} 진단\n`);
    const major = Number(process.versions.node.split('.')[0]); need(major >= 22, `Node.js ${process.version}`, `Node.js ${process.version}는 오래됐습니다. 22 이상이 필요합니다.`);
    line('정보', `${os.type()} ${os.release()} (${process.arch}), CPU ${os.cpus().length}개`);
    const mem = os.totalmem(); need(mem >= 16e9, `메모리 ${GB(mem)} (지금 여유 ${GB(os.freemem())})`, `메모리 ${GB(mem)}: AI 자동 생성에는 16GB 이상을 권합니다. 기본 기능은 쓸 수 있습니다.`, '주의');
    try { const s = fs.statfsSync(ROOT); const free = s.bavail * s.bsize; need(free >= 12e9, `저장공간 여유 ${GB(free)}`, `저장공간 여유 ${GB(free)}: AI 모델을 모두 받으려면 약 12GB가 필요합니다.`, '주의'); } catch { line('정보', '저장공간을 재지 못했습니다.'); }
    const missing = ['smart/server.js', 'smart/index.html', 'studio/index.html', 'studio/vendor', 'studio/skp-web.zip'].filter((f) => !fs.existsSync(path.join(ROOT, f)));
    need(!missing.length, '프로그램 파일', `프로그램 파일이 빠졌습니다: ${missing.join(', ')}. 새로 내려받아 주세요.`);
    const r = running(); const mine = r && alive(r.pid) ? await get(`http://127.0.0.1:${r.port}/ready`) : null;
    if (mine) line('확인', `실행 중입니다: http://localhost:${r.port}/smart/`);
    else { const other = await get(`http://127.0.0.1:${PORT}/ready`, 1500); const busy = other !== null || await new Promise((ok) => { const s = require('node:net').createServer().once('error', () => ok(true)).once('listening', () => s.close(() => ok(false))).listen(PORT, '127.0.0.1'); });
      need(!busy, `포트 ${PORT} 사용 가능 (꺼져 있음)`, `포트 ${PORT}를 다른 프로그램이 쓰고 있습니다. 그 프로그램을 끄거나 PORT=4180처럼 다른 번호로 실행해 주세요.`); }
    console.log('\nAI 자동 생성');
    const tags = await get(`${OLLAMA}/api/tags`); const v = tags && await get(`${OLLAMA}/api/version`);
    ai = need(Boolean(tags), `Ollama ${v?.version || ''} 켜짐 (${OLLAMA})`, 'Ollama가 꺼져 있거나 없습니다. https://ollama.com/download 에서 설치하고 켠 뒤 다시 확인하세요.') && ai;
    let apple = false; if (MAC && process.env.VISION !== 'ollama') apple = ['vision', 'smart-see'].every((b) => fs.existsSync(path.join(ROOT, '.build', b)));
    if (MAC) line(apple ? '확인' : '정보', apple ? '이미지는 이 Mac의 Apple 모델로 봅니다.' : 'Apple 이미지 분석기가 아직 준비되지 않았습니다. ./setup.sh를 한 번 실행하면 준비합니다. 안 되면 Ollama 비전 모델을 씁니다.');
    const names = (tags?.models || []).map((m) => m.name); const has = (m) => names.includes(m) || names.includes(`${m}:latest`);
    for (const [m, why, size] of [[THINK, '글 쓰는 모델', '5.2GB'], ...(apple ? [] : [[EYE, '이미지 보는 모델', '6.2GB']])]) if (tags) ai = need(has(m), `${m} (${why})`, `${m} (${why}, ${size})이 없습니다. setup을 다시 실행하거나 ‘ollama pull ${m}’을 실행하세요.`) && ai;
    console.log('\nSketchUp 파일');
    const py = require('./server.js').findPython(); line('확인', py ? 'Blender로 이 컴퓨터에서 읽습니다.' : '브라우저 안에서 읽습니다(처음 한 번 인터넷에서 약 10MB).');
    console.log(`\n${ai ? 'AI 자동 생성과 기본 기능을 모두 쓸 수 있습니다.' : 'AI 없이 기본 기능(3D 구도, 캡처, 직접 설정 프롬프트, 복사)은 쓸 수 있습니다. AI 자동 생성을 쓰려면 위 [필요] 항목을 해결하세요.'}`);
    return 0;
  },
  update() {
    console.log(`지금 버전: ${version}`);
    if (fs.existsSync(path.join(ROOT, '.git'))) { const r = spawnSync('git', ['pull', '--ff-only'], { cwd: ROOT, stdio: 'inherit' }); if (r.status === 0) console.log(`업데이트를 마쳤습니다. 지금 버전: ${JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'))).version}`); else console.log('업데이트하지 못했습니다. 이 폴더에서 직접 고친 파일이 있으면 그대로 두고 멈춥니다.'); return r.status ?? 1; }
    console.log(`새 버전은 ${RELEASES} 에서 받습니다.\n1. 프로그램을 끕니다(cli stop 또는 창 닫기).\n2. 새 ZIP을 받아 새 폴더에 풉니다.\n3. 새 폴더의 start 파일로 실행합니다. AI 모델과 브라우저의 작업 내용은 그대로 남습니다.\n이전 폴더는 지워도 됩니다.`); return 0;
  },
  version() { console.log(`실사화 프롬프트 제작기 ${version}`); return 0; },
};
const HELP = `실사화 프롬프트 제작기 ${version}
쓰는 법: ${WIN ? 'cli.bat' : './cli.sh'} 명령
  setup    실행 환경을 확인하고, 빠진 것은 물어본 뒤 설치합니다
  start    서버를 켜고 브라우저를 엽니다
  stop     켜 둔 서버를 끕니다
  doctor   모델, 포트, 메모리, 설치 상태를 진단합니다
  update   새 버전으로 바꿉니다
  version  지금 버전을 보여 줍니다`;

if (require.main === module) {
  const run = COMMANDS[process.argv[2]];
  if (!run) { console.log(HELP); process.exit(process.argv[2] ? 1 : 0); }
  Promise.resolve(run()).then((code) => process.exit(code), (e) => { console.error(e.message); process.exit(1); });
}
module.exports = { COMMANDS, HELP };
