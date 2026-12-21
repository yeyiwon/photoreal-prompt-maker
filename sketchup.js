// SketchUp Desktop에 열린 화면을 로컬 브리지(su_mcp, TCP 127.0.0.1)에서 PNG로 받는다.
// 브리지는 모델 편집과 Ruby 실행도 받지만, 여기서는 아래 세 명령만 보낸다.
const net = require('node:net');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const ALLOWED = ['ping', 'model_info', 'export_png'];
const LONG_SIDE = 2400; // 비율은 SketchUp 화면 그대로, 긴 변만 맞춘다
const SUPPORT = path.join(os.homedir(), 'Library/Application Support');

const stop = (state, problem) => Object.assign(new Error(problem), { state });
const NOT_OURS = '9876번 포트에서 SketchUp 브리지가 아닌 프로그램이 응답합니다. 같은 포트를 쓰는 다른 확장을 끄고 다시 시도해 주세요.';

function send(port, request, wait) {
  if (!ALLOWED.includes(request.cmd)) throw new Error(`not allowed: ${request.cmd}`);
  return new Promise((ok, no) => {
    const sock = net.createConnection({ host: '127.0.0.1', port }); const parts = [];
    const end = (fn, value) => { clearTimeout(timer); sock.destroy(); fn(value); };
    const timer = setTimeout(() => end(no, stop('failed', 'SketchUp이 응답하지 않습니다. 열려 있는 대화상자를 닫거나 작업이 끝난 뒤 다시 시도해 주세요.')), wait);
    const read = () => { try { end(ok, JSON.parse(Buffer.concat(parts).toString('utf8').split('\n')[0])); } catch { end(no, stop('off', NOT_OURS)); } };
    sock.on('connect', () => sock.write(`${JSON.stringify({ id: 1, ...request, expires: Date.now() + wait })}\n`));
    sock.on('data', (d) => { parts.push(d); if (d.includes(10)) read(); });
    sock.on('end', read);
    sock.on('error', () => end(no, stop('off', 'SketchUp에서 모델을 열고, 확장 메뉴의 SU MCP Bridge가 켜져 있는지 확인해 주세요.')));
  });
}

// 브리지가 켜질 때마다 새로 쓰는 접속 토큰. 화면이나 기록에 남기지 않는다.
async function tokens(port, support) {
  const found = [];
  for (const dir of (await fs.readdir(support).catch(() => [])).filter((d) => /^SketchUp \d{4}$/.test(d))) {
    const file = path.join(support, dir, 'SketchUp/Plugins/su_mcp', `token_${port}.txt`);
    try { found.push({ token: (await fs.readFile(file, 'utf8')).trim(), at: (await fs.stat(file)).mtimeMs }); } catch { /* 이 버전에는 브리지가 없다 */ }
  }
  return found.sort((a, b) => b.at - a.at).map((x) => x.token);
}

// 브리지가 켜져 있는지만 본다.
const ready = ({ port = 9876 } = {}) => send(port, { cmd: 'ping', params: {} }, 1500).then((r) => Boolean(r?.result?.bridge) || /nil/.test(r?.error), () => false);

async function capture({ port = 9876, support = SUPPORT, wait = 30000 } = {}) {
  const ping = await send(port, { cmd: 'ping', params: {} }, Math.min(wait, 5000));
  // 열린 모델이 없으면 브리지가 모델 이름을 읽다가 nil 오류를 낸다.
  if (ping?.ok === false && /nil/.test(ping.error)) throw stop('no-model', 'SketchUp은 켜져 있지만 열린 모델이 없습니다. 모델을 열고 다시 시도해 주세요.');
  if (!ping?.ok || !ping.result?.bridge) throw stop('off', NOT_OURS);

  let token;
  const ask = async (cmd, params) => {
    let got = await send(port, { cmd, params, token }, wait);
    if (got.code === 'BAD_TOKEN') for (token of await tokens(port, support)) { got = await send(port, { cmd, params, token }, wait); if (got.code !== 'BAD_TOKEN') break; }
    if (got.code === 'BAD_TOKEN') throw stop('off', '브리지 접속 토큰을 읽지 못했습니다. SketchUp을 완전히 종료했다가 다시 열어 주세요.');
    if (!got.ok) { console.error(`SketchUp ${cmd}: ${got.error}`); throw stop('failed', 'SketchUp이 화면을 내보내지 못했습니다. SketchUp 창을 앞으로 가져온 뒤 다시 시도해 주세요.'); }
    return got.result;
  };
  const info = await ask('model_info', {});
  if (!info.path && !info.top_level?.total) throw stop('no-model', 'SketchUp에 빈 문서만 열려 있습니다. 모델을 열고 다시 시도해 주세요.');

  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'skp-view-')); const file = path.join(dir, 'view.png');
  const clean = () => fs.rm(dir, { recursive: true, force: true }).catch(() => {});
  try {
    await ask('export_png', { path: file, max_size: LONG_SIDE }); // view를 보내지 않으므로 카메라는 그대로다
    const png = await fs.readFile(file).catch(() => null);
    if (!png || png.readUInt32BE(0) !== 0x89504e47) throw stop('failed', 'SketchUp이 이미지를 만들지 못했습니다. 다시 시도해 주세요.');
    // 이 브리지는 장면 목록만 주고 지금 고른 장면은 알려 주지 않는다. 나중에 scene을 주면 그대로 쓴다.
    return { png, model: info.title || '', scene: typeof info.scene === 'string' ? info.scene : '' };
  } finally {
    await clean(); setTimeout(clean, wait + 30000).unref(); // 응답이 늦은 브리지가 뒤늦게 쓴 파일까지 지운다
  }
}
module.exports = { capture, ready };
