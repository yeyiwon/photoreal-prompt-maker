'use strict';

const os = require('node:os');
function memoryProfile(bytes = os.totalmem(), mode = process.env.PHOTOREAL_MEMORY) {
  if (mode === 'low' || mode === 'normal') return mode;
  return bytes > 0 && bytes <= 18 * 2 ** 30 ? 'low' : 'normal';
}
const lowMemory = memoryProfile() === 'low';

// AI가 없는 직접 설정은 브라우저에서 실행한다. 로컬 모델의 HTTP 경계는 여기 한 곳이다.
function localModel(model, endpoint = process.env.OLLAMA_URL || 'http://127.0.0.1:11434') {
  function address(path) {
    let url;
    try { url = new URL(endpoint); } catch { throw Error('Ollama 주소를 확인해 주세요.'); }
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname) ||
        !['http:', 'https:'].includes(url.protocol) || url.username || url.password ||
        url.pathname !== '/' || url.search || url.hash) throw Error('이 버전은 로컬 Ollama 주소만 지원합니다.');
    if (/cloud/i.test(model)) throw Error('클라우드 모델 대신 설치된 로컬 모델을 선택하세요.');
    return new URL(path, url);
  }
  let digest;
  async function ready(missing) {
    try {
      const response = await fetch(address('/api/tags'), { redirect: 'error', signal: AbortSignal.timeout(3000) });
      if (!response.ok) return 'Ollama 모델 목록을 불러오지 못했습니다. 다시 확인해 주세요.';
      const { models } = await response.json();
      const found = models.find(m => m.name === model || m.name === model + ':latest');
      if (found?.remote_host || found?.remote_model) return '로컬 모델만 사용할 수 있습니다.';
      digest = found?.digest;
      return found ? '' : missing;
    } catch (e) {
      return /[가-힣]/.test(e.message) ? e.message : 'Ollama 연결 실패. 앱을 켠 뒤 다시 확인하거나 직접 설정으로 진행하세요.';
    }
  }
  // 직렬 작업이 실제로 호출한 모델만 해제한다. 해제 요청과 실제 상주 종료는 별개다.
  let active = false;
  async function release() {
    if (!active) return;
    const signal = AbortSignal.timeout(20000);
    try {
      const res = await fetch(address('/api/generate'), {
        method: 'POST', redirect: 'error', signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, keep_alive: 0, stream: false }),
      });
      await res.text();
      if (!res.ok) throw Error();
      for (;;) {
        const status = await fetch(address('/api/ps'), { redirect: 'error', signal });
        if (!status.ok) throw Error();
        const { models } = await status.json();
        if (!models.some(m => [model, model + ':latest'].includes(m.name || m.model))) {
          active = false;
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 250));
      }
    } catch {
      throw Error('이전 AI 모델의 메모리 해제를 확인하지 못했습니다. 잠시 후 다시 시도하세요.');
    }
  }
  async function generate(body, signal) {
    signal?.throwIfAborted();
    if (lowMemory) {
      // 원래 모델의 문맥, 입력과 출력 한도, 스레드, 샘플링은 그대로 둔다.
      body = { ...body, keep_alive: '15s' };
      active = true;
    }
    const timeout = AbortSignal.timeout(180000);
    try {
      const response = await fetch(address('/api/chat'), {
        method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json' },
        signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
        body: JSON.stringify({ ...body, model }),
      });
      if (!response.ok) {
        const info = await response.json().catch(() => ({}));
        // 공급자 오류 본문에는 로컬 경로 등이 들어갈 수 있어 알려진 원인만 분류한다.
        if (/model crashed|runner.*(crashed|terminated)/i.test(info?.error))
          throw Error('로컬 모델이 중단됐습니다 (model crashed). 메모리를 확인하고 다시 시도하세요.');
        throw Error('Ollama 요청 실패 (' + response.status + '). 모델과 메모리를 확인하세요.');
      }
      return response;
    } catch (e) {
      if (signal?.aborted) throw e;
      if (timeout.aborted) throw Error('모델 응답 시간이 초과됐습니다. 다른 작업을 닫거나 직접 설정으로 진행하세요.');
      throw /[가-힣]/.test(e.message) ? e : Error('Ollama 연결이 끊겼습니다. 앱을 켜고 다시 시도하세요.');
    }
  }
  return { ready, generate, release, digest: () => digest };
}

function visionAdapter({ native, local, run }) {
  return native ? {
    ready: async () => '',
    async observe(image, cuts, signal) {
      const [look, see] = await Promise.all([
        run('look', image, signal),
        run('see', JSON.stringify({ image: image.toString('base64') }), signal),
      ]);
      return { look, see };
    },
    regions: (image, boxes, cuts, signal) => run('see', JSON.stringify({ image, boxes }), signal),
  } : {
    ready: local.ready,
    observe: (image, cuts, signal) => local.both(cuts, signal),
    regions: (image, boxes, cuts, signal) => local.areas(cuts, signal),
  };
}
module.exports = { localModel, visionAdapter, lowMemory, memoryProfile };
