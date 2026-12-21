// 탭마다 다른 키를 쓰고 읽기와 삭제를 한 트랜잭션으로 처리한다.
const Handoff = (() => {
  function run(action) {
    return new Promise((resolve, reject) => {
      const open = indexedDB.open('handoff', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('x');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('x', 'readwrite');
        tx.onabort = () => reject(tx.error);
        const request = action(tx.objectStore('x'));
        tx.oncomplete = () => resolve(request.result);
        db.close();
      };
    });
  }
  return {
    async put(data) {
      const key = crypto.randomUUID();
      await run(store => {
        const cursor = store.openCursor();
        cursor.onsuccess = () => {
          const c = cursor.result;
          if (!c) return;
          if (c.value.savedAt < Date.now() - 86400000) c.delete();
          c.continue();
        };
        return store.put({ ...data, savedAt: Date.now() }, key);
      });
      return key;
    },
    take: key => run(store => {
      const r = store.get(key || 'capture');
      r.onsuccess = () => { if (r.result) store.delete(key || 'capture'); };
      return r;
    }),
  };
})();
