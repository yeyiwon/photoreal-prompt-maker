// .skp를 이 브라우저 안에서 스튜디오 모델 자료로 바꾼다. 서버가 없는 웹에서 쓴다.
// 기존 studio/skp.py를 Pyodide(브라우저 안의 Python)로 그대로 돌린다. 파일은 밖으로 보내지 않고,
// 처음 열 때 Pyodide와 numpy, shapely(약 10MB)를 jsDelivr에서 받는다. 코드 묶음은 scripts/skp-web.sh가 만든다.
import { loadPyodide } from 'https://cdn.jsdelivr.net/pyodide/v314.0.8/full/pyodide.mjs';
const RUN = `
import sys, traceback
sys.argv = ['skp.py', '/work/in.skp', '/work/out.bin']; sys.dont_write_bytecode = True
why = ''
try:
    exec(compile(open('/app/studio/skp.py').read(), '/app/studio/skp.py', 'exec'), {'__name__': '__main__', '__file__': '/app/studio/skp.py'})
except SystemExit as e:
    why = '' if e.code in (None, 0) else str(e.code)
except BaseException:
    why = traceback.format_exc()[-1500:]
why`;
onmessage = async ({ data: file }) => {
  try {
    postMessage({ step: 'load' }); const py = await loadPyodide(); await py.loadPackage(['numpy', 'shapely'], { messageCallback: () => {} });
    py.unpackArchive(await (await fetch('skp-web.zip')).arrayBuffer(), 'zip', { extractDir: '/app' }); py.FS.mkdirTree('/work');
    postMessage({ step: 'read' }); py.FS.writeFile('/work/in.skp', new Uint8Array(await file.arrayBuffer()));
    const why = py.runPython(RUN); py.FS.unlink('/work/in.skp');
    if (why) { let code = 'damaged'; try { ({ code } = JSON.parse(why)); } catch { console.error(why); } postMessage({ code }); return; }
    const out = py.FS.readFile('/work/out.bin'); postMessage({ done: out.buffer }, [out.buffer]);
  } catch (e) { console.error(e); postMessage({ code: navigator.onLine ? 'failed' : 'offline' }); }
};
