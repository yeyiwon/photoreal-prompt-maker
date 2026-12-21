// 3D 화면에서 캡처한 이미지를 프롬프트 화면으로 넘긴다. 이 브라우저의 IndexedDB에만 두고, 꺼내면 바로 지운다.
const Handoff = (() => {
  const db = () => new Promise((ok, no) => { const r = indexedDB.open('handoff', 1); r.onupgradeneeded = () => r.result.createObjectStore('x'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const run = async (mode, go) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction('x', mode); const q = go(t.objectStore('x')); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }); } finally { d.close(); } };
  return {
    put: (file) => run('readwrite', (s) => s.put(file, 'capture')),
    take: async () => { const file = await run('readonly', (s) => s.get('capture')); if (file) await run('readwrite', (s) => s.delete('capture')); return file || null; },
  };
})();
